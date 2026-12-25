import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const MIGRATIONS = [
  { name: "20261220000100_strengthen_connector_operation_constraints.js" },
  { name: "20261220000000_add_operation_alert_delivery.js" },
  { name: "20261219000500_add_operation_lease.js" },
  { name: "20261219000400_require_operation_request_id.js" },
] as const;

beforeEach(resetTestDb);
afterAll(closeTestDb);

describe("backfill de `connector:manage`", () => {
  it("escolhe o Administrador base inativo e não concessiona o homônimo ativo", async () => {
    const name = "20261219000200_backfill_connector_permission.js";
    let applied = true;
    let customProfileId: number | undefined;
    try {
      await testDb.migrate.down({ name });
      applied = false;

      const base = await testDb("profiles")
        .where("is_root", false)
        .whereRaw("lower(name) = ?", ["administrador"])
        .orderBy("profile_id", "asc")
        .first<{ profile_id: number }>("profile_id");
      expect(base).toBeTruthy();
      // O índice de nome é parcial por `is_active`: só é possível criar o
      // homônimo depois de desativar o perfil base.
      await testDb("profiles").where({ profile_id: base.profile_id }).update({ is_active: false });
      const [custom] = await testDb("profiles")
        .insert({ name: "Administrador", is_root: false, is_active: true })
        .returning<{ profile_id: number }[]>("profile_id");
      if (!custom) throw new Error("Perfil customizado não foi criado");
      customProfileId = custom.profile_id;
      await testDb("profile_permissions")
        .where({ permission_key: "connector:manage" })
        .whereIn("profile_id", [base.profile_id, customProfileId])
        .del();

      await testDb.migrate.up({ name });
      applied = true;

      const grants = await testDb("profile_permissions")
        .where({ permission_key: "connector:manage" })
        .whereIn("profile_id", [base.profile_id, customProfileId]);
      expect(grants).toHaveLength(0);

      await testDb("profile_permissions").insert({
        profile_id: customProfileId,
        permission_key: "connector:manage",
        custody: "global",
      });
      await testDb.migrate.down({ name });
      applied = false;
      expect(
        await testDb("profile_permissions")
          .where({ profile_id: customProfileId, permission_key: "connector:manage" })
          .first(),
      ).toBeTruthy();
    } finally {
      if (customProfileId !== undefined) {
        await testDb("profile_permissions").where({ profile_id: customProfileId }).del();
        await testDb("profiles").where({ profile_id: customProfileId }).del();
      }
      if (!applied) await testDb.migrate.up({ name });
    }
  });
});

describe("migration que torna `request_id` obrigatório", () => {
  it("falha com diagnóstico e preserva operações órfãs, sem apagar tentativas", async () => {
    const rolledBack: string[] = [];

    try {
      for (const migration of MIGRATIONS) {
        await testDb.migrate.down({ name: migration.name });
        rolledBack.push(migration.name);
      }

      const [operation] = await testDb("external_operations")
        .insert({
          connector_kind: "email",
          event_type: "status_changed",
          event_key: "legacy:orphan",
          dedup_key: "email:legacy:orphan",
          recipient_email: "solicitante@example.invalid",
          request_id: null,
          payload: { type: "status_changed" },
        })
        .returning("operation_id");
      await testDb("delivery_attempts").insert({
        operation_id: operation.operation_id,
        attempt_number: 1,
        status: "permanent_failure",
      });

      await expect(testDb.migrate.up({ name: MIGRATIONS[3].name })).rejects.toThrow(
        /Faça backfill preservando tentativas e payloads/,
      );

      await expect(
        testDb("external_operations").where({ operation_id: operation.operation_id }).first(),
      ).resolves.toMatchObject({ request_id: null });
      await expect(
        testDb("delivery_attempts").where({ operation_id: operation.operation_id }),
      ).resolves.toHaveLength(1);

      await testDb("external_operations").where({ operation_id: operation.operation_id }).del();
      rolledBack.pop(); // a migration falhou e continua down
    } finally {
      // Reaplica o stack na ordem inversa do rollback, inclusive se a asserção falhar.
      for (const name of [...rolledBack].reverse()) {
        await testDb.migrate.up({ name });
      }
    }

    // O escopo finalmente volta ao schema vigente completo.
    for (const migration of [...MIGRATIONS].reverse()) {
      const applied = await testDb("knex_migrations").where({ name: migration.name }).first();
      if (!applied) await testDb.migrate.up({ name: migration.name });
    }
  });
});
