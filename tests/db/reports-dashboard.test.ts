import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { STATUS_IDS, CORE_STATUS_IDS } from "../../src/shared/types/status.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  closeTestDb,
  insertUser,
  resetTestDb,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { getDashboardIndicators } =
  await import("../../src/modules/reports/dashboardIndicators.service.ts");
const { fetchDashboardIndicatorRows } =
  await import("../../src/modules/reports/dashboardIndicators.repository.ts");
const { reopenRequest } = await import("../../src/modules/requests/requests-reopen.service.ts");

beforeEach(resetTestDb);
afterAll(closeTestDb);

async function createRequest(email: string) {
  const requester = await insertUser({ profileName: "solicitante", email });
  const payload = makeRequestPayload();
  payload.requester.corporateEmail = email;
  const { protocol } = await (
    await import("../../src/modules/requests/requests.service.ts")
  ).registerRequest(payload, [], requester.user_id);
  return { protocol, requester };
}

async function setStatus(protocol: string, statusId: number) {
  await updateRequestStatusForTest(protocol, statusId, { actionType: "request.status_override" });
}

it("reconstructs overrides, cancellations, reopens, renamed IDs, and incomplete history in PostgreSQL", async () => {
  const completed = await createRequest("dashboard-completed@example.invalid");
  const cancelled = await createRequest("dashboard-cancelled@example.invalid");
  const reopened = await createRequest("dashboard-reopened@example.invalid");
  await createRequest("dashboard-unknown@example.invalid");
  const olderUnknown = await createRequest("dashboard-old-unknown@example.invalid");

  const utcToday = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(`${utcToday}T00:00:00.000Z`);
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  await testDb("requests")
    .where({ protocol: olderUnknown.protocol })
    .update({ created_at: yesterday });

  await setStatus(completed.protocol, STATUS_IDS.completed);
  await setStatus(cancelled.protocol, STATUS_IDS.canceled);
  await setStatus(reopened.protocol, STATUS_IDS.completed);
  const reopenedRow = await testDb("requests")
    .where({ protocol: reopened.protocol })
    .first<{ closure_ref: string }>("closure_ref");
  const closureRef = reopenedRow?.closure_ref;
  if (typeof closureRef !== "string") throw new Error("Referência de encerramento não encontrada.");
  await reopenRequest({
    protocol: reopened.protocol,
    closureRef,
    justification: "Reabertura de teste.",
    actor: {
      id: reopened.requester.user_id,
      email: reopened.requester.email,
      permissions: [{ key: "request:track", custody: "own" }],
    },
  });

  const currentNonCoreStatus = await testDb("statuses")
    .whereNotIn("status_id", CORE_STATUS_IDS)
    .where({ is_active: true, is_terminal: false })
    .orderBy("status_id")
    .first<{ status_id: number; name: string }>("status_id", "name");
  if (!currentNonCoreStatus) throw new Error("Status não-core ativo não encontrado para o teste.");
  const renamedRequest = await createRequest("dashboard-renamed@example.invalid");
  const originalStatusName = currentNonCoreStatus.name;
  const renamedStatusName = `Dashboard status ${randomUUID()}`;

  try {
    await setStatus(renamedRequest.protocol, currentNonCoreStatus.status_id);
    await testDb("statuses")
      .where({ status_id: currentNonCoreStatus.status_id })
      .update({ name: renamedStatusName });

    const endAt = new Date(Date.now() + 60_000);
    const startAt = new Date(`${utcToday}T00:00:00.000Z`);
    const rows = await fetchDashboardIndicatorRows(startAt, endAt);
    const renamed = rows.find((row) => row.requestId === renamedRequest.protocol);
    expect(renamed).toMatchObject({
      statusAtEndId: currentNonCoreStatus.status_id,
      statusAtEndName: renamedStatusName,
    });

    const dashboard = await getDashboardIndicators({ from: utcToday, to: utcToday });
    expect(dashboard.overview.completed).toBe(1);
    expect(dashboard.operational.backlog).toBe(3);
    expect(dashboard.operational.unreconstructableStatusAtStart).toBe(1);
    expect(dashboard.operational.unreconstructableStatusAtEnd).toBe(1);
    expect(dashboard.strategic.statusAtPeriodEnd).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: currentNonCoreStatus.status_id })]),
    );
    expect(
      await testDb("audit_history")
        .where({
          entity_type: "request",
          entity_id: reopened.protocol,
          action_type: "request.reopen",
        })
        .first(),
    ).toBeDefined();
  } finally {
    if (originalStatusName) {
      await testDb("statuses")
        .where({ status_id: currentNonCoreStatus.status_id })
        .update({ name: originalStatusName });
    }
  }
});
