import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import { recordAudit } from "../../src/shared/audit/auditLogger.ts";
import { DUPLICATE_STATUS_ID } from "../../src/shared/types/status.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

beforeEach(async () => {
  await resetTestDb();
  await testDb("statuses")
    .where({ status_id: DUPLICATE_STATUS_ID })
    .update({ name: "Duplicada", is_terminal: true, triage_mode: "none" });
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

async function linkAndMoveToDuplicate(
  primary: { request_id: string },
  duplicate: { request_id: string; protocol: string },
  audit: { kind: "none" } | { kind: "wrong" } | { kind: "mark" },
): Promise<void> {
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
      await recordAudit(trx, {
        entityType: "request",
        entityId: duplicate.protocol,
        actionType: "request.mark_duplicate",
        userId: null,
        previousValue: "Solicitação enviada",
        newValue: JSON.stringify({
          status: "Duplicada",
          primaryProtocol: primary.request_id,
        }),
        changeOrigin: "system",
      });
    }

    await trx("requests")
      .where({ request_id: duplicate.request_id })
      .update({ status_id: DUPLICATE_STATUS_ID });
  });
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

  await linkAndMoveToDuplicate(primary, duplicate, { kind: "mark" });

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
    .first("status_id", "previous_status_id");
  expect(audit).toEqual({ status_id: DUPLICATE_STATUS_ID, previous_status_id: 1 });
});
