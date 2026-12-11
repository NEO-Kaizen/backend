import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

beforeEach(resetTestDb);
afterAll(closeTestDb);

it("classifies the 17 SLA statuses and leaves later statuses without a stage", async () => {
  const stages = await testDb("sla_stages").select("stage_id", "stage_key").orderBy("stage_id");
  expect(stages).toEqual([
    { stage_id: 1, stage_key: "assignment" },
    { stage_id: 2, stage_key: "triage" },
    { stage_id: 3, stage_key: "mapping" },
    { stage_id: 4, stage_key: "development" },
    { stage_id: 5, stage_key: "homologation" },
  ]);

  const mappedStatuses = await testDb("statuses")
    .select("status_id", "stage_id", "next_stage_id", "sla_mode")
    .whereBetween("status_id", [1, 17])
    .orderBy("status_id");
  expect(mappedStatuses).toHaveLength(17);
  expect(mappedStatuses).toEqual(
    expect.arrayContaining([
      { status_id: 1, stage_id: 1, next_stage_id: 2, sla_mode: "consume" },
      { status_id: 4, stage_id: null, next_stage_id: null, sla_mode: "pause" },
      { status_id: 5, stage_id: 1, next_stage_id: 3, sla_mode: "consume" },
      { status_id: 9, stage_id: null, next_stage_id: null, sla_mode: "close_cycle_wait" },
      { status_id: 11, stage_id: null, next_stage_id: null, sla_mode: "wait" },
      { status_id: 16, stage_id: null, next_stage_id: null, sla_mode: "close_terminal" },
    ]),
  );
});

it("leaves legacy statuses 18-22 outside the SLA stages", async () => {
  const legacyStatuses = await testDb("statuses")
    .select("status_id", "stage_id", "next_stage_id", "sla_mode")
    .whereBetween("status_id", [18, 22])
    .orderBy("status_id");

  expect(legacyStatuses).toEqual([
    { status_id: 18, stage_id: null, next_stage_id: null, sla_mode: "none" },
    { status_id: 19, stage_id: null, next_stage_id: null, sla_mode: "none" },
    { status_id: 20, stage_id: null, next_stage_id: null, sla_mode: "none" },
    { status_id: 21, stage_id: null, next_stage_id: null, sla_mode: "none" },
    { status_id: 22, stage_id: null, next_stage_id: null, sla_mode: "none" },
  ]);
});

it("rejects consume statuses without a stage", async () => {
  const [lastStatus] = await testDb("statuses").max({ order_number: "order_number" });
  if (lastStatus?.order_number === undefined) throw new Error("Status de referência ausente.");
  const [customStatus] = await testDb("statuses")
    .insert({
      order_number: Number(lastStatus.order_number) + 1,
      name: "Custom RF15 test status",
    })
    .returning("status_id");

  try {
    const defaults = await testDb("statuses")
      .where({ status_id: customStatus.status_id })
      .first("stage_id", "next_stage_id", "sla_mode");
    expect(defaults).toEqual({ stage_id: null, next_stage_id: null, sla_mode: "none" });
    await expect(
      testDb("statuses")
        .where({ status_id: customStatus.status_id })
        .update({ sla_mode: "consume" }),
    ).rejects.toThrow();
  } finally {
    await testDb("statuses").where({ status_id: customStatus.status_id }).del();
  }
});
