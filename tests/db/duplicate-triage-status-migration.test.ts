import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb, updateRequestStatusForTest } from "../helpers/testDb.ts";
import { DUPLICATE_STATUS_ID } from "../../src/shared/types/status.ts";
import {
  DUPLICATE_STATUS_DESCRIPTION,
  DUPLICATE_STATUS_NAME,
  restoreDuplicateStatusBaseline,
} from "../helpers/duplicateStatus.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requests = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION_NAME = "20261218120000_restore_duplicate_triage_exit.js";
const MIGRATION_URL = new URL(
  `../../migrations/requester_request/${MIGRATION_NAME}`,
  import.meta.url,
).href;
const BASE_STATUS_IDS = Array.from({ length: 17 }, (_, index) => index + 1);

type Migration = {
  up: (knex: typeof testDb) => Promise<void>;
  down: (knex: typeof testDb) => Promise<void>;
};

async function loadMigration(): Promise<Migration> {
  return (await import(MIGRATION_URL)) as Migration;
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

  await updateRequestStatusForTest(protocol, DUPLICATE_STATUS_ID, {
    actionType: "request.triage",
  });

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

beforeEach(async () => {
  await resetTestDb();
  await restoreDuplicateStatusBaseline();
});
afterAll(closeTestDb);

describe("Status 19 Duplicada no catálogo canônico", () => {
  it("expõe o Status 19 como saída de Triagem sem tocar nos status 1–17 nem no id 18 legado", async () => {
    const before = await statusRowsExcludingDuplicate();
    expect(before.find((row) => row.status_id === 18)).toBeDefined();
    const migration = await loadMigration();

    await migration.up(testDb);

    expect(await statusRowsExcludingDuplicate()).toEqual(before);
    const rows = await testDb("statuses").orderBy("status_id", "asc");
    expect(rows.filter((row) => BASE_STATUS_IDS.includes(row.status_id))).toHaveLength(17);
    expect(rows.find((row) => row.status_id === DUPLICATE_STATUS_ID)).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      order_number: DUPLICATE_STATUS_ID,
      name: DUPLICATE_STATUS_NAME,
      description: DUPLICATE_STATUS_DESCRIPTION,
      tone: "neutral",
      is_active: true,
      is_core: false,
      is_restricted: false,
      is_terminal: true,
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
    expect(await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID })).toHaveLength(1);
  });

  it("preserva um id 19 customizado e aplica apenas as flags da restauração", async () => {
    const migration = await loadMigration();
    const before = await statusRowsExcludingDuplicate();

    await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update({
      order_number: 42,
      name: "Duplicada da casa",
      description: "Configuração própria da operação",
      tone: "success",
      is_active: false,
      is_core: true,
      is_restricted: true,
      is_terminal: false,
      triage_mode: "none",
      mapping_mode: "conclusion_only",
      is_public: true,
      is_paused: true,
      is_duplicate_corpus_eligible: true,
    });

    await migration.up(testDb);
    await migration.up(testDb);

    const row = await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first();
    expect(row).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      order_number: 42,
      name: "Duplicada da casa",
      description: "Configuração própria da operação",
      tone: "success",
      is_active: true,
      is_core: false,
      is_restricted: false,
      is_terminal: true,
      triage_mode: "conclusion_only",
      mapping_mode: "none",
      is_public: false,
      is_paused: false,
      is_duplicate_corpus_eligible: false,
    });
    expect(await statusRowsExcludingDuplicate()).toEqual(before);
    expect(await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID })).toHaveLength(1);

    await migration.down(testDb);
    expect(
      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
    ).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      order_number: 42,
      name: "Duplicada da casa",
      description: "Configuração própria da operação",
      tone: "success",
      is_active: true,
      is_core: false,
      is_restricted: false,
      is_terminal: true,
      triage_mode: "none",
      mapping_mode: "none",
      is_public: false,
      is_paused: false,
      is_duplicate_corpus_eligible: false,
    });
  });

  it("cria o Status 19 quando ausente e ajusta a sequence", async () => {
    const migration = await loadMigration();
    await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).del();

    await migration.up(testDb);

    const created = await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first();
    expect(created).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      order_number: DUPLICATE_STATUS_ID,
      name: DUPLICATE_STATUS_NAME,
      description: DUPLICATE_STATUS_DESCRIPTION,
      tone: "neutral",
      is_active: true,
      is_core: false,
      is_restricted: false,
      is_terminal: true,
      triage_mode: "conclusion_only",
      mapping_mode: "none",
      is_public: false,
      is_paused: false,
      is_duplicate_corpus_eligible: false,
    });
    const sequence = await testDb.raw(
      "SELECT last_value::int AS last_value FROM statuses_status_id_seq",
    );
    expect(Number(sequence.rows[0]?.last_value)).toBeGreaterThanOrEqual(DUPLICATE_STATUS_ID);
  });

  it("reverte as flags RF25 no down sem apagar o Status 19 nem referências", async () => {
    const migration = await loadMigration();
    const { requestId, triageId } = await insertRequestAndTriageReferencing19();

    await migration.down(testDb);

    expect(
      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first(),
    ).toMatchObject({
      status_id: DUPLICATE_STATUS_ID,
      is_active: true,
      is_terminal: true,
      is_restricted: false,
      triage_mode: "none",
      mapping_mode: "none",
      is_duplicate_corpus_eligible: false,
    });
    expect(await testDb("requests").where({ request_id: requestId }).first("status_id")).toEqual({
      status_id: DUPLICATE_STATUS_ID,
    });
    expect(await testDb("triages").where({ triage_id: triageId }).first("exit_status")).toEqual({
      exit_status: DUPLICATE_STATUS_ID,
    });

    await migration.up(testDb);
    expect(
      await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).first("triage_mode"),
    ).toEqual({ triage_mode: "conclusion_only" });
  });
});
