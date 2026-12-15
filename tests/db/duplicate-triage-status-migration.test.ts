import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb, updateRequestStatusForTest } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requests = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261215120000_restore_duplicate_triage_status.js" };
const MIGRATION_URL = new URL(
  "../../migrations/requester_request/20261215120000_restore_duplicate_triage_status.js",
  import.meta.url,
).href;
const BASE_STATUS_IDS = Array.from({ length: 17 }, (_, index) => index + 1);
const DUPLICATE_STATUS_ID = 19;
const DUPLICATE_STATUS_NAME = "Duplicada";
const DUPLICATE_STATUS_DESCRIPTION = "Solicitação duplicada de outra demanda";

async function loadMigration(): Promise<{
  up: (knex: typeof testDb) => Promise<void>;
}> {
  return (await import(MIGRATION_URL)) as {
    up: (knex: typeof testDb) => Promise<void>;
  };
}

async function statusRowsExcludingDuplicate() {
  return testDb("statuses")
    .whereNot({ status_id: DUPLICATE_STATUS_ID })
    .orderBy("status_id", "asc");
}

async function insertRequestAndTriageReferencing19(): Promise<{
  requestId: number;
  triageId: string;
}> {
  const { protocol } = await requests.registerRequest(makeRequestPayload(), []);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Solicitação de teste não encontrada.");

  await updateRequestStatusForTest(protocol, DUPLICATE_STATUS_ID);

  const triageId = randomUUID();
  await testDb("triages").insert({
    triage_id: triageId,
    request_id: request.request_id,
    adherent_to_scope: "Sim",
    change_category: "Não",
    exit_status: DUPLICATE_STATUS_ID,
    result: DUPLICATE_STATUS_NAME,
    conclusion_justification: "A necessidade já existe em outra solicitação.",
  });

  return { requestId: Number(request.request_id), triageId };
}

beforeEach(resetTestDb);
afterAll(closeTestDb);

describe("Status 19 Duplicada no catálogo canônico", () => {
  it("restaura o Status 19 como saída de Triagem sem tocar nos status 1–17 nem no id 18", async () => {
    const rows = await testDb("statuses").orderBy("status_id", "asc");

    expect(rows.map((row) => row.status_id)).toEqual([...BASE_STATUS_IDS, DUPLICATE_STATUS_ID]);
    expect(rows.find((row) => row.status_id === DUPLICATE_STATUS_ID)).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      order_number: DUPLICATE_STATUS_ID,
      name: DUPLICATE_STATUS_NAME,
      description: DUPLICATE_STATUS_DESCRIPTION,
      tone: "neutral",
      is_active: true,
      is_core: false,
      is_restricted: false,
      is_terminal: false,
      triage_mode: "conclusion_only",
      mapping_mode: "none",
      is_public: false,
      is_paused: false,
      is_duplicate_corpus_eligible: false,
    });
  });

  it("é idempotente ao reaplicar e preserva os status 1–17", async () => {
    const before = await statusRowsExcludingDuplicate();
    const migration = await loadMigration();

    await migration.up(testDb);
    await migration.up(testDb);

    expect(await statusRowsExcludingDuplicate()).toEqual(before);
    expect(await testDb("statuses").where({ status_id: 18 }).first()).toBeUndefined();
    expect(await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID })).toHaveLength(1);
  });

  it("preserva um id 19 customizado e aplica apenas as flags da restauração", async () => {
    const migration = await loadMigration();
    const before = await statusRowsExcludingDuplicate();
    let migrationIsDown = false;

    try {
      await testDb.migrate.down(MIGRATION);
      migrationIsDown = true;

      await testDb("statuses").insert({
        status_id: DUPLICATE_STATUS_ID,
        order_number: 42,
        name: "Duplicada da casa",
        description: "Configuração própria da operação",
        tone: "success",
        is_active: false,
        is_core: true,
        is_restricted: true,
        is_terminal: true,
        triage_mode: "none",
        mapping_mode: "conclusion_only",
        is_public: true,
        is_paused: true,
        is_duplicate_corpus_eligible: true,
      });

      await testDb.migrate.up(MIGRATION);
      migrationIsDown = false;

      const row = await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first();
      expect(row).toMatchObject({
        status_id: DUPLICATE_STATUS_ID,
        order_number: 42,
        name: "Duplicada da casa",
        description: "Configuração própria da operação",
        tone: "neutral",
        is_active: true,
        is_core: false,
        is_restricted: false,
        is_terminal: false,
        triage_mode: "conclusion_only",
        mapping_mode: "none",
        is_public: false,
        is_paused: false,
        is_duplicate_corpus_eligible: false,
      });
      expect(await statusRowsExcludingDuplicate()).toEqual(before);
      expect(await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID })).toHaveLength(1);
      await migration.up(testDb);
      expect(await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first()).toEqual(
        row,
      );
    } finally {
      if (migrationIsDown) await testDb.migrate.up(MIGRATION);
    }
  });

  it("remove o id 19 no down quando ele não está referenciado", async () => {
    let migrationIsDown = false;

    try {
      await testDb.migrate.down(MIGRATION);
      migrationIsDown = true;

      expect(
        await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
      ).toBeUndefined();
      expect(await testDb("statuses").where({ status_id: 18 }).first()).toBeUndefined();
    } finally {
      if (migrationIsDown) await testDb.migrate.up(MIGRATION);
    }
  });

  it("recusa o down (fail-closed) e preserva o 19 quando há Solicitação e Triagem referenciando-o", async () => {
    const { requestId, triageId } = await insertRequestAndTriageReferencing19();

    await expect(testDb.migrate.down(MIGRATION)).rejects.toThrow(/referenciando-o/);

    expect(
      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
    ).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      name: DUPLICATE_STATUS_NAME,
      triage_mode: "conclusion_only",
    });
    expect(await testDb("requests").where({ request_id: requestId }).first("status_id")).toEqual({
      status_id: DUPLICATE_STATUS_ID,
    });
    expect(await testDb("triages").where({ triage_id: triageId }).first("exit_status")).toEqual({
      exit_status: DUPLICATE_STATUS_ID,
    });
  });
});
