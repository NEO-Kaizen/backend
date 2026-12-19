import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeTestDb, insertAdmin, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const repository = await import("../../src/modules/connectors/connectors.repository.ts");
const { recordAudit } = await import("../../src/shared/audit/auditLogger.ts");

const CONFIG = {
  provider: "smtp",
  host: "smtp.example.com",
  port: 587,
  senderEmail: "maat@example.com",
  senderName: "MAAT",
  credential: { ciphertext: "cipher", iv: "iv", tag: "tag" },
  isActive: true,
  updatedBy: null,
};

const OPERATION = {
  eventType: "status_changed",
  eventKey: "request.status_change:123",
  dedupKey: "email:request.status_change:123:7",
  recipientEmail: "solicitante@example.com",
  recipientUserId: null,
  requestId: "1",
  protocol: "MAAT-8K3P-9X2M",
  payload: {
    type: "status_changed",
    protocol: "MAAT-8K3P-9X2M",
    title: "Título",
    newStatus: "Status",
  },
};

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe("persistência do Conector de e-mail (RF31)", () => {
  it("cria as tabelas de configuração, Operações duráveis e registro de entregas", async () => {
    expect(await testDb.schema.hasTable("connector_configs")).toBe(true);
    expect(await testDb.schema.hasTable("external_operations")).toBe(true);
    expect(await testDb.schema.hasTable("delivery_attempts")).toBe(true);
  });

  it("mantém uma única configuração global atualizável", async () => {
    await repository.upsertConnectorConfig(CONFIG);
    await repository.upsertConnectorConfig({ ...CONFIG, host: "smtp.outlook.com" });

    const rows = await testDb("connector_configs").select("*");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.host).toBe("smtp.outlook.com");
  });

  it("faz rollback da operação quando a transação do ato de domínio falha", async () => {
    await expect(
      testDb.transaction(async (trx) => {
        await repository.insertOperation(trx, OPERATION);
        expect(
          await testDb("external_operations").where({ dedup_key: OPERATION.dedupKey }),
        ).toHaveLength(0); // ainda não visível fora da transação
        throw new Error("rollback-forçado");
      }),
    ).rejects.toThrow("rollback-forçado");

    expect(
      await testDb("external_operations").where({ dedup_key: OPERATION.dedupKey }),
    ).toHaveLength(0);
  });

  it("gravou a operação dentro da transação e não a duplica", async () => {
    await testDb.transaction(async (trx) => {
      const first = await repository.insertOperation(trx, OPERATION);
      expect(first).toBeTruthy();

      const inside = await trx("external_operations").where({ dedup_key: OPERATION.dedupKey });
      expect(inside).toHaveLength(1);
    });

    await testDb.transaction(async (trx) => {
      expect(await repository.insertOperation(trx, OPERATION)).toBeNull();
    });
    expect(
      await testDb("external_operations").where({ dedup_key: OPERATION.dedupKey }),
    ).toHaveLength(1);
  });

  it("aceita a entidade connector na Auditoria e rejeita entidade desconhecida", async () => {
    const admin = await insertAdmin();
    const auditId = await testDb.transaction((trx) =>
      recordAudit(trx, {
        entityType: "connector",
        entityId: "email",
        actionType: "connector.configure",
        userId: admin.user_id,
        note: "Configuração registrada",
        changeOrigin: "admin",
      }),
    );
    expect(auditId).toBeTruthy();

    await expect(
      testDb("audit_history").insert({
        entity_type: "connector_unknown",
        entity_id: "email",
        action_type: "connector.configure",
        user_id: admin.user_id,
        occurred_at: testDb.fn.now(),
      }),
    ).rejects.toThrow(/chk_audit_history_entity_type/);
  });

  it("concede connector:manage ao Administrador e ao Admin Root", async () => {
    const grants = await testDb("profile_permissions")
      .join("profiles", "profiles.profile_id", "profile_permissions.profile_id")
      .where("profile_permissions.permission_key", "connector:manage")
      .whereIn("profiles.name", ["Administrador", "Admin Root"])
      .select("profiles.name", "profile_permissions.custody");

    expect(grants).toEqual([
      expect.objectContaining({ name: "Administrador", custody: "global" }),
      expect.objectContaining({ name: "Admin Root", custody: "global" }),
    ]);
  });
});
