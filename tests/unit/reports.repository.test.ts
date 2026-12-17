import { beforeEach, describe, expect, it, vi } from "vitest";

const { fakeDb, whereRaw, raw, chain, builder } = vi.hoisted(() => {
  const builder: Record<string, unknown> = {};
  const chain = vi.fn(() => builder);
  const whereRaw = vi.fn(() => builder);
  const raw = vi.fn((sql: string) => sql);
  for (const method of [
    "join",
    "select",
    "groupBy",
    "groupByRaw",
    "orderBy",
    "orderByRaw",
    "where",
    "whereNull",
  ]) {
    builder[method] = chain;
  }
  builder.whereRaw = whereRaw;
  const fakeDb = Object.assign(
    vi.fn(() => builder),
    { raw },
  );
  return { fakeDb, whereRaw, raw, chain, builder };
});

vi.mock("../../src/database/conection.ts", () => ({ default: fakeDb }));

const reportsRepository = await import("../../src/modules/reports/reports.repository.ts");

beforeEach(() => {
  vi.clearAllMocks();
  chain.mockImplementation(() => builder);
  whereRaw.mockImplementation(() => builder);
  raw.mockImplementation((sql) => sql);
});

describe("reports dashboard query timezone", () => {
  it("uses UTC day boundaries for legacy dashboard filters", async () => {
    await reportsRepository.fetchDashboardByStatus({
      from: "2026-03-01",
      to: "2026-03-31",
    });

    expect(whereRaw.mock.calls).toEqual([
      ["?? >= (?::date::timestamp AT TIME ZONE ?)", ["r.created_at", "2026-03-01", "UTC"]],
      [
        "?? < ((?::date + INTERVAL '1 day')::timestamp AT TIME ZONE ?)",
        ["r.created_at", "2026-03-31", "UTC"],
      ],
    ]);
  });

  it("groups legacy opened-over-time data in UTC", async () => {
    await reportsRepository.fetchDashboardOpenedOverTime({});

    expect(raw).toHaveBeenCalledWith(expect.stringContaining("AT TIME ZONE 'UTC'"));
  });
});
