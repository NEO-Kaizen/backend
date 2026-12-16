import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/modules/reports/reports.repository.ts", () => ({
  fetchDashboardSummary: vi.fn(),
  fetchDashboardByStatus: vi.fn(),
  fetchDashboardByPriority: vi.fn(),
  fetchDashboardByCategory: vi.fn(),
  fetchDashboardOpenedOverTime: vi.fn(),
  fetchDashboardFilterOptions: vi.fn(),
}));

vi.mock("../../src/modules/reports/dashboardIndicators.service.ts", () => ({
  getDashboardIndicators: vi.fn(),
}));

vi.mock("../../src/modules/reports/slaReport.repository.ts", () => ({
  fetchSlaReportAuditRows: vi.fn(),
  fetchSlaReportRequests: vi.fn(),
  fetchSlaReportStages: vi.fn(),
  fetchSlaReportStatuses: vi.fn(),
}));

const repository = await import("../../src/modules/reports/reports.repository.ts");
const indicators = await import("../../src/modules/reports/dashboardIndicators.service.ts");
const slaRepository = await import("../../src/modules/reports/slaReport.repository.ts");
const { getDashboard } = await import("../../src/modules/reports/reports.service.ts");
const { getSlaReport } = await import("../../src/modules/reports/slaReport.service.ts");

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repository.fetchDashboardSummary).mockResolvedValue({
    total: 25,
    open: 20,
    closed: 5,
    overdue: null,
    unassigned: 3,
  });
  vi.mocked(repository.fetchDashboardByStatus).mockResolvedValue([]);
  vi.mocked(repository.fetchDashboardByPriority).mockResolvedValue([]);
  vi.mocked(repository.fetchDashboardByCategory).mockResolvedValue([]);
  vi.mocked(repository.fetchDashboardOpenedOverTime).mockResolvedValue([]);
  vi.mocked(repository.fetchDashboardFilterOptions).mockResolvedValue({
    statuses: [],
    categories: [],
    priorities: [],
  });
  vi.mocked(slaRepository.fetchSlaReportRequests).mockResolvedValue([]);
  vi.mocked(slaRepository.fetchSlaReportStatuses).mockResolvedValue([]);
  vi.mocked(slaRepository.fetchSlaReportStages).mockResolvedValue([]);
  vi.mocked(slaRepository.fetchSlaReportAuditRows).mockResolvedValue([]);
  vi.mocked(indicators.getDashboardIndicators).mockResolvedValue({
    period: {
      startAt: "2026-01-01T00:00:00.000Z",
      endAt: "2026-01-31T23:59:59.999Z",
      granularity: "month",
    },
    settings: { slaAlertWindowMs: null, inactivityThresholdMs: 86400000 },
    overview: { created: 0, completed: 0, overdue: null },
    sla: null,
    serviceTimes: {
      averageHandlingMs: null,
      averageFirstResponseMs: null,
      averageResolutionMs: null,
    },
    operational: {
      backlog: 0,
      backlogAtStart: 0,
      resolutionRate: null,
      unassigned: 0,
      stale: 0,
      unreconstructableStatusAtStart: 0,
      unreconstructableStatusAtEnd: 0,
    },
    strategic: {
      inflowVsCompletion: [],
      statusAtPeriodEnd: [],
      priorityCreated: [],
      categoryPareto: [],
    },
  });
});

describe("reports dashboard service", () => {
  it("keeps the legacy summary independent of all filters", async () => {
    const first = await getDashboard({
      from: "2026-01-01",
      to: "2026-01-31",
      situation: "open",
      statusId: 3,
      categoryId: 2,
      priorityId: "unassigned",
    });
    const second = await getDashboard({ situation: "overdue", statusId: 16 });

    expect(first.summary).toEqual({
      total: 25,
      open: 20,
      closed: 5,
      overdue: null,
      unassigned: 3,
    });
    expect(second.summary).toEqual(first.summary);
    expect(repository.fetchDashboardSummary).toHaveBeenCalledTimes(2);
    expect(repository.fetchDashboardSummary).toHaveBeenNthCalledWith(1);
    expect(repository.fetchDashboardSummary).toHaveBeenNthCalledWith(2);
    expect(repository.fetchDashboardByStatus).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: 2, priorityId: "unassigned" }),
    );
    expect(indicators.getDashboardIndicators).toHaveBeenCalledWith(
      expect.objectContaining({ situation: "open", statusId: 3 }),
    );
  });

  it("uses the dashboard category and priority options in the SLA report", async () => {
    vi.mocked(repository.fetchDashboardFilterOptions).mockResolvedValue({
      statuses: [{ id: 1, name: "Solicitação enviada" }],
      categories: [
        { id: 1, name: "Categoria A" },
        { id: 2, name: "Categoria B" },
      ],
      priorities: [
        { id: 1, label: "Baixa" },
        { id: 2, label: "Alta" },
      ],
    });

    const dashboard = await getDashboard({});
    const slaReport = await getSlaReport({});

    expect(slaReport.filterOptions).toEqual({
      categories: dashboard.filterOptions.categories,
      priorities: dashboard.filterOptions.priorities,
    });
  });
});
