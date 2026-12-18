import { beforeEach, describe, expect, it, vi } from "vitest";
import { STATUS_IDS } from "../../src/shared/types/status.ts";

const { rawMock } = vi.hoisted(() => ({ rawMock: vi.fn() }));

vi.mock("../../src/database/conection.ts", () => ({
  default: { raw: rawMock },
}));

const { fetchDashboardIndicatorRows } =
  await import("../../src/modules/reports/dashboardIndicators.repository.ts");

beforeEach(() => {
  vi.resetAllMocks();
  rawMock.mockResolvedValue({ rows: [] });
});

describe("dashboard indicator status history query", () => {
  it("uses stable status IDs, includes overrides/reopens, and never falls back to current status", async () => {
    await fetchDashboardIndicatorRows(
      new Date("2026-01-01T00:00:00.000Z"),
      new Date("2026-01-31T23:59:59.999Z"),
    );

    const [sql, bindings] = rawMock.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("'request.status_override'");
    expect(sql).toContain("'request.reopen'");
    expect(sql).toContain("'request.mark_duplicate'");
    expect(sql).toContain("COALESCE(a.status_id, new_status.status_id)");
    expect(sql).toContain("COALESCE(a.previous_status_id, previous_status.status_id)");
    expect(sql).toContain("start_status.status_id = COALESCE(");
    expect(sql).toContain("end_status.status_id = COALESCE(");
    expect(sql).not.toContain("COALESCE(end_status.status_id, current_status.status_id)");
    expect(bindings).toEqual([
      new Date("2026-01-01T00:00:00.000Z"),
      new Date("2026-01-31T23:59:59.999Z"),
      STATUS_IDS.canceled,
      STATUS_IDS.requestSent,
      STATUS_IDS.requestSent,
    ]);
  });
});
