import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DashboardIndicatorRow } from "../../src/modules/reports/dashboardIndicators.repository.ts";

vi.mock("../../src/modules/reports/dashboardIndicators.repository.ts", () => ({
  fetchDashboardOldestRequestDate: vi.fn(),
  fetchDashboardInactivityThreshold: vi.fn(),
  fetchDashboardIndicatorRows: vi.fn(),
}));

const repository = await import("../../src/modules/reports/dashboardIndicators.repository.ts");
const { getDashboardIndicators } =
  await import("../../src/modules/reports/dashboardIndicators.service.ts");

function indicatorRow(overrides: Partial<DashboardIndicatorRow> = {}): DashboardIndicatorRow {
  return {
    requestId: "request",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
    currentStatusId: 3,
    currentStatusName: "Em triagem",
    currentStatusTone: "info",
    currentStatusClosesRequest: false,
    currentStatusOrder: 2,
    categoryId: 1,
    categoryName: "Categoria",
    priorityId: 1,
    priorityLabel: "Alta",
    priorityOrder: 1,
    professionalId: "professional",
    mappingProfessionalId: null,
    assignedAtEnd: true,
    statusAtStartId: 3,
    statusAtStartName: "Em triagem",
    statusAtStartTone: "info",
    statusAtStartClosesRequest: false,
    statusAtStartOrder: 2,
    statusAtEndId: 3,
    statusAtEndName: "Em triagem",
    statusAtEndTone: "info",
    statusAtEndClosesRequest: false,
    statusAtEndOrder: 2,
    statusAtEndEventAt: null,
    firstAssignedAt: new Date("2026-01-01T02:00:00.000Z"),
    firstResponseAt: new Date("2026-01-01T01:00:00.000Z"),
    lastActivityAt: new Date("2026-01-02T00:00:00.000Z"),
    ...overrides,
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-03T12:00:00.000Z"));
  vi.mocked(repository.fetchDashboardOldestRequestDate).mockResolvedValue(
    new Date("2025-12-01T00:00:00.000Z"),
  );
  vi.mocked(repository.fetchDashboardInactivityThreshold).mockResolvedValue(86_400_000);
});

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("dashboard indicators", () => {
  it("counts overrides as conclusions, excludes cancellations, and moves reopened requests to backlog", async () => {
    vi.mocked(repository.fetchDashboardIndicatorRows).mockResolvedValue([
      indicatorRow({
        requestId: "completed",
        currentStatusId: 16,
        currentStatusName: "Concluído",
        currentStatusClosesRequest: true,
        statusAtEndId: 16,
        statusAtEndName: "Concluído",
        statusAtEndClosesRequest: true,
        statusAtEndEventAt: new Date("2026-01-02T00:00:00.000Z"),
      }),
      indicatorRow({
        requestId: "cancelled",
        firstResponseAt: null,
        currentStatusId: 17,
        currentStatusName: "Cancelado",
        currentStatusClosesRequest: true,
        statusAtEndId: 17,
        statusAtEndName: "Cancelado",
        statusAtEndClosesRequest: true,
        statusAtEndEventAt: new Date("2026-01-02T00:00:00.000Z"),
      }),
      indicatorRow({
        requestId: "reopened",
        createdAt: new Date("2025-12-31T00:00:00.000Z"),
        firstResponseAt: null,
        currentStatusId: 3,
        statusAtStartId: 16,
        statusAtStartName: "Concluído",
        statusAtStartClosesRequest: true,
        statusAtEndId: 3,
        statusAtEndName: "Em triagem",
        statusAtEndClosesRequest: false,
        statusAtEndEventAt: null,
      }),
      indicatorRow({
        requestId: "backlog",
        createdAt: new Date("2025-12-31T00:00:00.000Z"),
        firstResponseAt: null,
      }),
      indicatorRow({
        requestId: "unknown-history",
        createdAt: new Date("2025-12-31T00:00:00.000Z"),
        firstResponseAt: null,
        statusAtStartId: null,
        statusAtStartName: null,
        statusAtStartTone: null,
        statusAtStartClosesRequest: null,
        statusAtStartOrder: null,
        statusAtEndId: null,
        statusAtEndName: null,
        statusAtEndTone: null,
        statusAtEndClosesRequest: null,
        statusAtEndOrder: null,
        statusAtEndEventAt: null,
      }),
    ]);

    const result = await getDashboardIndicators({ from: "2026-01-01", to: "2026-01-03" });

    expect(result.overview).toMatchObject({ created: 2, completed: 1, overdue: null });
    expect(result.operational).toMatchObject({
      backlog: 2,
      backlogAtStart: 1,
      unreconstructableStatusAtStart: 1,
      unreconstructableStatusAtEnd: 1,
    });
    expect(result.serviceTimes).toMatchObject({
      averageFirstResponseMs: 3_600_000,
      averageResolutionMs: 86_400_000,
      averageHandlingMs: 79_200_000,
    });
    expect(result.sla).toBeNull();
    expect(result.settings.slaAlertWindowMs).toBeNull();
  });

  it("keeps overdue metrics unavailable and applies situation/status only to legacy distributions", async () => {
    vi.mocked(repository.fetchDashboardIndicatorRows).mockResolvedValue([
      indicatorRow({ requestId: "open", categoryId: 1, categoryName: "A", priorityId: 1 }),
      indicatorRow({
        requestId: "closed",
        categoryId: 2,
        categoryName: "B",
        priorityId: 2,
        currentStatusId: 16,
        currentStatusClosesRequest: true,
        statusAtEndId: 16,
        statusAtEndName: "Concluído",
        statusAtEndTone: "success",
        statusAtEndClosesRequest: true,
        statusAtEndOrder: 9,
      }),
    ]);

    const result = await getDashboardIndicators({
      from: "2026-01-01",
      to: "2026-01-03",
      situation: "overdue",
    });

    expect(result.overview.overdue).toBeNull();
    expect(result.strategic.priorityCreated).toEqual([]);
    expect(result.strategic.categoryPareto).toEqual([]);
    expect(result.overview.created).toBe(2);
  });

  it("applies the approved filter matrix before calculating each dashboard block", async () => {
    vi.mocked(repository.fetchDashboardIndicatorRows).mockResolvedValue([
      indicatorRow({
        requestId: "priority-one",
        categoryId: 1,
        categoryName: "Área A",
        priorityId: 1,
        priorityLabel: "Baixa",
        priorityOrder: 1,
      }),
      indicatorRow({
        requestId: "priority-two",
        categoryId: 1,
        categoryName: "Área A",
        priorityId: 2,
        priorityLabel: "Alta",
        priorityOrder: 2,
      }),
      indicatorRow({
        requestId: "closed-other-category",
        categoryId: 2,
        categoryName: "Área B",
        priorityId: 2,
        currentStatusId: 16,
        currentStatusClosesRequest: true,
        statusAtEndId: 16,
        statusAtEndName: "Concluído",
        statusAtEndTone: "success",
        statusAtEndClosesRequest: true,
        statusAtEndOrder: 9,
      }),
      indicatorRow({
        requestId: "open-other-category",
        categoryId: 2,
        categoryName: "Área B",
        priorityId: 2,
      }),
    ]);

    const result = await getDashboardIndicators({
      from: "2026-01-01",
      to: "2026-01-03",
      situation: "open",
      statusId: 3,
      categoryId: 1,
      priorityId: 2,
    });

    expect(result.overview.created).toBe(1);
    expect(result.strategic.statusAtPeriodEnd).toMatchObject([{ id: 3, count: 1 }]);
    expect(result.strategic.priorityCreated).toMatchObject([
      { id: 1, count: 1 },
      { id: 2, count: 1 },
    ]);
    expect(result.strategic.categoryPareto).toMatchObject([
      { id: 1, name: "Área A", count: 1 },
      { id: 2, name: "Área B", count: 1 },
    ]);
  });

  it("sends the requested period as UTC instants to the repository", async () => {
    vi.mocked(repository.fetchDashboardIndicatorRows).mockResolvedValue([]);

    const result = await getDashboardIndicators({ from: "2026-01-01", to: "2026-01-02" });

    expect(repository.fetchDashboardIndicatorRows).toHaveBeenCalledWith(
      new Date("2026-01-01T00:00:00.000Z"),
      new Date("2026-01-02T23:59:59.999Z"),
    );
    expect(result.period.startAt).toBe("2026-01-01T00:00:00.000Z");
  });
});
