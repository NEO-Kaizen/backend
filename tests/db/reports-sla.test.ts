import { afterAll, beforeEach, expect, it, vi } from "vitest";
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

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");
const { getSlaReport } = await import("../../src/modules/reports/slaReport.service.ts");

beforeEach(resetTestDb);
afterAll(closeTestDb);

async function createRequest(email: string): Promise<string> {
  const requester = await insertUser({ profileName: "solicitante", email });
  const payload = makeRequestPayload();
  payload.requester.corporateEmail = email;
  const { protocol } = await registerRequest(payload, [], requester.user_id);
  return protocol;
}

it("uses the filtered population for time stats and all matching open requests for current", async () => {
  const inPeriodProtocol = await createRequest("sla-period@example.invalid");
  const currentOutsidePeriodProtocol = await createRequest("sla-current@example.invalid");
  await updateRequestStatusForTest(inPeriodProtocol, 3);
  await updateRequestStatusForTest(inPeriodProtocol, 4);
  await updateRequestStatusForTest(currentOutsidePeriodProtocol, 3);

  const databaseTime = await testDb.raw("SELECT now() AS now");
  const today = new Date(databaseTime.rows[0].now).toISOString().slice(0, 10);
  await testDb("requests")
    .where({ protocol: currentOutsidePeriodProtocol })
    .update({ created_at: new Date(Date.parse(`${today}T00:00:00.000Z`) - 86_400_000) });

  const report = await getSlaReport({
    from: today,
    to: today,
    priorityId: "unassigned",
  });

  expect(report.population).toEqual({ requestCount: 1, unreconstructableCount: 0 });
  expect(report.stages.find((stage) => stage.stageId === 2)?.timeStats.completedCount).toBe(1);
  expect(report.stages.find((stage) => stage.stageId === 2)?.current).toMatchObject({
    count: 1,
    oldest: [
      expect.objectContaining({
        protocol: currentOutsidePeriodProtocol,
        statusId: 3,
      }),
    ],
  });
  expect(report.nonStageStatuses.find((status) => status.statusId === 4)?.current).toMatchObject({
    count: 1,
    oldest: [expect.objectContaining({ protocol: inPeriodProtocol, statusId: 4 })],
  });
});
