import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import { DUPLICATE_STATUS_ID } from "../../src/shared/types/status.ts";
import { restoreDuplicateStatusBaseline } from "../helpers/duplicateStatus.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const STATUS_MIGRATION_URL = new URL(
  "../../migrations/requester_request/20261215120000_create_duplicate_status.js",
  import.meta.url,
).href;
const DUPLICATES_MIGRATION_URL = new URL(
  "../../migrations/requester_request/20261215121000_create_request_duplicates.js",
  import.meta.url,
).href;
const AUDIT_MIGRATION_URL = new URL(
  "../../migrations/requester_request/20261215122000_add_duplicate_marking_audit.js",
  import.meta.url,
).href;
const RESTORATION_MIGRATION_URL = new URL(
  "../../migrations/requester_request/20261218120000_restore_duplicate_triage_exit.js",
  import.meta.url,
).href;

const statusMigration = (await import(STATUS_MIGRATION_URL)) as {
  up: (knex: typeof testDb) => Promise<void>;
  down: (knex: typeof testDb) => Promise<void>;
};
const duplicatesMigration = (await import(DUPLICATES_MIGRATION_URL)) as {
  up: (knex: typeof testDb) => Promise<void>;
  down: (knex: typeof testDb) => Promise<void>;
};
const auditMigration = (await import(AUDIT_MIGRATION_URL)) as {
  up: (knex: typeof testDb) => Promise<void>;
  down: (knex: typeof testDb) => Promise<void>;
};
const restorationMigration = (await import(RESTORATION_MIGRATION_URL)) as {
  up: (knex: typeof testDb) => Promise<void>;
  down: (knex: typeof testDb) => Promise<void>;
};

const RF25_FLAGS = {
  is_active: true,
  is_core: false,
  is_restricted: false,
  is_terminal: true,
  is_public: false,
  is_paused: false,
  triage_mode: "none",
  mapping_mode: "none",
  is_duplicate_corpus_eligible: false,
};

beforeEach(async () => {
  await resetTestDb();
  await restoreDuplicateStatusBaseline();
});
afterAll(closeTestDb);

async function createRequestRow(
  protocol?: string,
): Promise<{ request_id: string; protocol: string }> {
  const payload = makeRequestPayload();
  if (protocol) payload.demand.title = `Demanda ${protocol}`;
  const { protocol: createdProtocol } = await registerRequest(payload, []);
  const row = await testDb("requests")
    .where({ protocol: createdProtocol })
    .first("request_id", "protocol");
  if (!row) throw new Error("Solicitação de teste não criada.");
  return row as { request_id: string; protocol: string };
}

describe("DB — migration do Status 19 (Duplicada)", () => {
  it("garante as flags RF25 e é idempotente sem renomear o Status existente", async () => {
    await statusMigration.up(testDb);
    const baseline = await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first();
    expect(baseline).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      name: "Duplicada",
      description: "Solicitação duplicada de outra demanda",
      tone: "neutral",
      ...RF25_FLAGS,
    });

    await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update({
      name: "Duplicada customizada",
      description: "Descrição preservada",
      tone: "success",
      is_active: false,
      is_terminal: false,
      triage_mode: "conclusion_only",
      mapping_mode: "free",
      is_duplicate_corpus_eligible: true,
    });

    await statusMigration.up(testDb);
    await statusMigration.up(testDb);

    const restored = await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first();
    expect(restored).toMatchObject({
      name: "Duplicada customizada",
      description: "Descrição preservada",
      tone: "success",
      ...RF25_FLAGS,
    });
  });

  it("cria o Status 19 quando ausente e ajusta a sequence", async () => {
    const originalOrders = await testDb("statuses").select("status_id", "order_number");
    const hadDuplicateBefore = originalOrders.some((row) => row.status_id === DUPLICATE_STATUS_ID);
    try {
      const conflictingOrder = await testDb("statuses")
        .where({ order_number: DUPLICATE_STATUS_ID })
        .whereNot({ status_id: DUPLICATE_STATUS_ID })
        .first("status_id");
      if (conflictingOrder) {
        const [bounds] = await testDb("statuses").max({ order_number: "order_number" });
        await testDb("statuses")
          .where({ status_id: conflictingOrder.status_id })
          .update({ order_number: Number(bounds?.order_number ?? 0) + 1 });
      }

      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).del();
      await expect(
        testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
      ).resolves.toBeUndefined();

      await statusMigration.up(testDb);

      const created = await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first();
      expect(created).toMatchObject({
        status_id: DUPLICATE_STATUS_ID,
        order_number: DUPLICATE_STATUS_ID,
        name: "Duplicada",
        description: "Solicitação duplicada de outra demanda",
        tone: "neutral",
        stage_id: null,
        next_stage_id: null,
        sla_mode: "none",
        ...RF25_FLAGS,
      });

      const sequence = await testDb.raw(
        "SELECT last_value::int AS last_value FROM statuses_status_id_seq",
      );
      expect(Number(sequence.rows[0]?.last_value)).toBeGreaterThanOrEqual(DUPLICATE_STATUS_ID);
    } finally {
      await statusMigration.up(testDb);
      if (!hadDuplicateBefore) {
        await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).del();
      }
      await testDb.transaction(async (trx) => {
        await trx.raw('SET CONSTRAINTS "uk_statuses_order" DEFERRED');
        for (const row of originalOrders) {
          await trx("statuses")
            .where({ status_id: row.status_id })
            .update({ order_number: row.order_number });
        }
      });
    }
  });

  it("down falha fechado com referências e remove o Status 19 quando livre", async () => {
    const request = await createRequestRow();

    try {
      await testDb("requests")
        .where({ request_id: request.request_id })
        .update({ last_public_status_id: DUPLICATE_STATUS_ID });

      await expect(statusMigration.down(testDb)).rejects.toThrow(/referências/);
      await expect(
        testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
      ).resolves.toBeTruthy();

      await testDb("requests")
        .where({ request_id: request.request_id })
        .update({ last_public_status_id: 1 });

      await testDb("audit_history").insert({
        entity_type: "request",
        entity_id: request.protocol,
        action_type: "request.mark_duplicate",
        status_id: DUPLICATE_STATUS_ID,
        change_origin: "system",
      });

      await expect(statusMigration.down(testDb)).rejects.toThrow(/referências/);
      await expect(
        testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
      ).resolves.toBeTruthy();
    } finally {
      await testDb.transaction(async (trx) => {
        await trx.raw("SET LOCAL session_replication_role = replica");
        await trx("audit_history").where({ entity_id: request.protocol }).del();
      });
      await statusMigration.up(testDb);
    }

    await statusMigration.down(testDb);
    await expect(
      testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
    ).resolves.toBeUndefined();
    await statusMigration.up(testDb);
  });
});

describe("DB — migration de request_duplicates", () => {
  it("cria tabela, CHECK, índice e FKs", async () => {
    const primary = await createRequestRow("principal");
    const duplicate = await createRequestRow("duplicada");
    const other = await createRequestRow("outra");

    await testDb("request_duplicates").insert({
      duplicate_request_id: duplicate.request_id,
      primary_request_id: primary.request_id,
    });

    await expect(
      testDb("request_duplicates").insert({
        duplicate_request_id: duplicate.request_id,
        primary_request_id: other.request_id,
      }),
    ).rejects.toThrow(/duplicate key/);

    await expect(
      testDb("request_duplicates").insert({
        duplicate_request_id: other.request_id,
        primary_request_id: other.request_id,
      }),
    ).rejects.toThrow(/chk_request_duplicates_not_self|self/i);

    await expect(
      testDb("request_duplicates").insert({
        duplicate_request_id: other.request_id,
        primary_request_id: "999999999",
      }),
    ).rejects.toThrow(/foreign key/i);

    await expect(
      testDb("request_duplicates").insert({
        duplicate_request_id: other.request_id,
        primary_request_id: primary.request_id,
        created_by: 999999999,
      }),
    ).rejects.toThrow(/foreign key/i);

    const index = await testDb.raw(
      "SELECT 1 FROM pg_indexes WHERE indexname = 'idx_request_duplicates_primary'",
    );
    expect(index.rowCount).toBe(1);
  });

  it("recusa cadeia e autoduplicidade pelo trigger e permite N duplicadas na mesma principal", async () => {
    const primary = await createRequestRow("principal");
    const duplicate = await createRequestRow("duplicada");
    const other = await createRequestRow("outra");
    const secondDuplicate = await createRequestRow("segunda-duplicada");

    await testDb("request_duplicates").insert({
      duplicate_request_id: duplicate.request_id,
      primary_request_id: primary.request_id,
    });
    await testDb("request_duplicates").insert({
      duplicate_request_id: secondDuplicate.request_id,
      primary_request_id: primary.request_id,
    });

    await expect(
      testDb("request_duplicates").insert({
        duplicate_request_id: other.request_id,
        primary_request_id: duplicate.request_id,
      }),
    ).rejects.toThrow(/primary request is already a duplicate/);

    await expect(
      testDb("request_duplicates").insert({
        duplicate_request_id: primary.request_id,
        primary_request_id: other.request_id,
      }),
    ).rejects.toThrow(/duplicate request already has duplicates/);
  });

  it("é append-only: UPDATE e DELETE são recusados", async () => {
    const primary = await createRequestRow("principal");
    const duplicate = await createRequestRow("duplicada");
    await testDb("request_duplicates").insert({
      duplicate_request_id: duplicate.request_id,
      primary_request_id: primary.request_id,
    });

    await expect(
      testDb("request_duplicates")
        .where({ duplicate_request_id: duplicate.request_id })
        .update({ created_by: null }),
    ).rejects.toThrow(/append-only/);
    await expect(
      testDb("request_duplicates").where({ duplicate_request_id: duplicate.request_id }).del(),
    ).rejects.toThrow(/append-only/);
    await expect(testDb("request_duplicates")).resolves.toHaveLength(1);
  });

  it("down remove triggers, funções, índice e tabela; up recria", async () => {
    try {
      await duplicatesMigration.down(testDb);
      expect(await testDb.schema.hasTable("request_duplicates")).toBe(false);
      const triggers = await testDb.raw(
        "SELECT 1 FROM pg_trigger WHERE tgname IN ('trg_request_duplicates_prevent_chain', 'trg_request_duplicates_immutable')",
      );
      expect(triggers.rowCount).toBe(0);
      const functions = await testDb.raw(
        "SELECT 1 FROM pg_proc WHERE proname IN ('prevent_request_duplicate_chain', 'prevent_request_duplicates_mutation')",
      );
      expect(functions.rowCount).toBe(0);
    } finally {
      await duplicatesMigration.up(testDb);
    }

    expect(await testDb.schema.hasTable("request_duplicates")).toBe(true);
  });
});

describe("DB — migration do trigger de Auditoria", () => {
  it("reconhece request.mark_duplicate e restaura a função no down", async () => {
    const readFunction = async (): Promise<string> => {
      const result = await testDb.raw(
        "SELECT pg_get_functiondef('enforce_request_status_audit()'::regprocedure) AS definition",
      );
      return String(result.rows[0]?.definition ?? "");
    };

    expect(await readFunction()).toContain("request.mark_duplicate");
    await auditMigration.down(testDb);
    expect(await readFunction()).not.toContain("request.mark_duplicate");
    await auditMigration.up(testDb);
    expect(await readFunction()).toContain("request.mark_duplicate");
    await restorationMigration.up(testDb);
  });
});
