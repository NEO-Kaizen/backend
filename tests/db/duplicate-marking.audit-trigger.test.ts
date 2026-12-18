import { afterAll, beforeEach, expect, it, vi } from "vitest";
import type { Knex } from "knex";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import { recordAudit } from "../../src/shared/audit/auditLogger.ts";
import { DUPLICATE_STATUS_ID } from "../../src/shared/types/status.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");
const DUPLICATE_STATUS_NAME = "Duplicada";

beforeEach(async () => {
  await resetTestDb();
  await testDb("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update({
    name: DUPLICATE_STATUS_NAME,
    is_terminal: true,
    triage_mode: "conclusion_only",
  });
});
afterAll(closeTestDb);

async function createRequest(title: string): Promise<{ request_id: string; protocol: string }> {
  const payload = makeRequestPayload();
  payload.demand.title = title;
  const { protocol } = await registerRequest(payload, []);
  const row = await testDb("requests").where({ protocol }).first("request_id", "protocol");
  if (!row) throw new Error("Solicitação de teste não criada.");
  return row as { request_id: string; protocol: string };
}

async function recordMarkDuplicateAudit(
  trx: Knex.Transaction,
  duplicate: { protocol: string },
  primary: { request_id: string },
): Promise<void> {
  await recordAudit(trx, {
    entityType: "request",
    entityId: duplicate.protocol,
    actionType: "request.mark_duplicate",
    userId: null,
    previousValue: "Solicitação enviada",
    newValue: JSON.stringify({
      status: DUPLICATE_STATUS_NAME,
      primaryProtocol: primary.request_id,
    }),
    changeOrigin: "system",
  });
}

async function linkAndMoveToDuplicate(
  primary: { request_id: string },
  duplicate: { request_id: string; protocol: string },
  audit: { kind: "none" } | { kind: "wrong" } | { kind: "mark" },
): Promise<string> {
  let transactionId = "";
  await testDb.transaction(async (trx) => {
    await trx("request_duplicates").insert({
      duplicate_request_id: duplicate.request_id,
      primary_request_id: primary.request_id,
    });

    if (audit.kind === "wrong") {
      await recordAudit(trx, {
        entityType: "request",
        entityId: duplicate.protocol,
        actionType: "request.status_change",
        userId: null,
        previousValue: "Solicitação enviada",
        newValue: "Duplicada",
        changeOrigin: "system",
      });
    }

    if (audit.kind === "mark") {
      await recordMarkDuplicateAudit(trx, duplicate, primary);
    }

    await trx("requests")
      .where({ request_id: duplicate.request_id })
      .update({ status_id: DUPLICATE_STATUS_ID });

    const xid = await trx.raw("SELECT pg_current_xact_id()::text AS transaction_id");
    transactionId = String(xid.rows[0]?.transaction_id ?? "");
  });
  return transactionId;
}

it("recusa entrar no Status 19 sem evento mark_duplicate e faz rollback completo", async () => {
  const primary = await createRequest("Principal");
  const duplicate = await createRequest("Duplicada");

  await expect(linkAndMoveToDuplicate(primary, duplicate, { kind: "none" })).rejects.toThrow(
    /exactly one matching status audit/,
  );
  await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
  await expect(
    testDb("requests").where({ request_id: duplicate.request_id }).first("status_id"),
  ).resolves.toEqual({ status_id: 1 });

  await expect(linkAndMoveToDuplicate(primary, duplicate, { kind: "wrong" })).rejects.toThrow(
    /exactly one matching status audit/,
  );
  await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
  await expect(
    testDb("requests").where({ request_id: duplicate.request_id }).first("status_id"),
  ).resolves.toEqual({ status_id: 1 });
});

it("aceita request.mark_duplicate na mesma transação do vínculo e do Status 19", async () => {
  const primary = await createRequest("Principal");
  const duplicate = await createRequest("Duplicada");

  const transactionId = await linkAndMoveToDuplicate(primary, duplicate, { kind: "mark" });
  expect(transactionId).not.toBe("");

  await expect(testDb("request_duplicates")).resolves.toMatchObject([
    {
      duplicate_request_id: duplicate.request_id,
      primary_request_id: primary.request_id,
    },
  ]);
  await expect(
    testDb("requests").where({ request_id: duplicate.request_id }).first("status_id"),
  ).resolves.toEqual({ status_id: DUPLICATE_STATUS_ID });
  const audit = await testDb("audit_history")
    .where({
      entity_type: "request",
      entity_id: duplicate.protocol,
      action_type: "request.mark_duplicate",
    })
    .first("status_id", "previous_status_id", "transaction_id");
  expect(audit).toEqual({
    status_id: DUPLICATE_STATUS_ID,
    previous_status_id: 1,
    transaction_id: transactionId,
  });
});

it("recusa evento mark_duplicate gravado em outra transação e faz rollback", async () => {
  const primary = await createRequest("Principal");
  const duplicate = await createRequest("Duplicada");

  await testDb.transaction(async (trx) => {
    await recordMarkDuplicateAudit(trx, duplicate, primary);
  });

  await expect(
    testDb.transaction(async (trx) => {
      await trx("request_duplicates").insert({
        duplicate_request_id: duplicate.request_id,
        primary_request_id: primary.request_id,
      });
      await trx("requests")
        .where({ request_id: duplicate.request_id })
        .update({ status_id: DUPLICATE_STATUS_ID });
    }),
  ).rejects.toThrow(/exactly one matching status audit/);

  await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
  await expect(
    testDb("requests").where({ request_id: duplicate.request_id }).first("status_id"),
  ).resolves.toEqual({ status_id: 1 });
});

it("aceita request.triage na mesma transação ao entrar no Status 19 sem vínculo de Marcação", async () => {
  const duplicate = await createRequest("Duplicada por triagem");

  await testDb.transaction(async (trx) => {
    await recordAudit(trx, {
      entityType: "request",
      entityId: duplicate.protocol,
      actionType: "request.triage",
      userId: null,
      previousValue: JSON.stringify({ status: "Solicitação enviada", category: "Geral" }),
      newValue: JSON.stringify({
        triageId: "00000000-0000-4000-8000-000000000000",
        exitStatus: DUPLICATE_STATUS_ID,
        status: DUPLICATE_STATUS_NAME,
      }),
      changeOrigin: "system",
    });
    await trx("requests")
      .where({ request_id: duplicate.request_id })
      .update({ status_id: DUPLICATE_STATUS_ID });
  });

  await expect(testDb("request_duplicates")).resolves.toHaveLength(0);
  await expect(
    testDb("requests").where({ request_id: duplicate.request_id }).first("status_id"),
  ).resolves.toEqual({ status_id: DUPLICATE_STATUS_ID });
  const audit = await testDb("audit_history")
    .where({
      entity_type: "request",
      entity_id: duplicate.protocol,
      action_type: "request.triage",
    })
    .first("status_id", "previous_status_id");
  expect(audit).toEqual({
    status_id: DUPLICATE_STATUS_ID,
    previous_status_id: 1,
  });
});
