import { expect, it } from "vitest";
import { calculateSlaReport } from "../../src/modules/reports/slaReport.calculations.ts";
import type {
  SlaReportAuditRow,
  SlaReportRequestRow,
  SlaReportStageCatalogRow,
  SlaReportStatusRow,
} from "../../src/modules/reports/slaReport.repository.ts";

const stages: SlaReportStageCatalogRow[] = [
  { stageId: 1, stageKey: "assignment" },
  { stageId: 2, stageKey: "triage" },
  { stageId: 3, stageKey: "mapping" },
  { stageId: 4, stageKey: "development" },
  { stageId: 5, stageKey: "homologation" },
];

const statuses: SlaReportStatusRow[] = [
  {
    statusId: 1,
    statusName: "Solicitação enviada",
    stageId: 1,
    nextStageId: 2,
    slaMode: "consume",
    isTerminal: false,
  },
  {
    statusId: 3,
    statusName: "Em triagem",
    stageId: 2,
    nextStageId: null,
    slaMode: "consume",
    isTerminal: false,
  },
  {
    statusId: 4,
    statusName: "Pendente de informações",
    stageId: null,
    nextStageId: null,
    slaMode: "pause",
    isTerminal: false,
  },
  {
    statusId: 6,
    statusName: "Mapeamento agendado",
    stageId: 3,
    nextStageId: null,
    slaMode: "consume",
    isTerminal: false,
  },
];

function request(
  protocol: string,
  createdAt: string,
  currentStatusId: number,
  currentStatusName: string,
): SlaReportRequestRow {
  return {
    protocol,
    createdAt,
    currentStatusId,
    currentStatusName,
    currentIsTerminal: false,
    categoryId: 1,
    priorityId: null,
  };
}

function transition(
  protocol: string,
  auditId: number,
  previousStatusId: number,
  previousValue: string,
  statusId: number,
  newValue: string,
  occurredAt: string,
): SlaReportAuditRow {
  return {
    protocol,
    auditId,
    actionType: "request.status_change",
    previousStatusId,
    previousValue,
    statusId,
    newValue,
    occurredAt,
  };
}

it("separates period statistics from current counts and reports unreconstructable history", () => {
  const calculatedAt = new Date("2026-11-02T20:00:00.000Z");
  const requests = [
    request("CURRENT-PAUSED", "2026-11-02T09:00:00.000Z", 4, "Pendente de informações"),
    request("CURRENT-MAPPING", "2026-11-01T10:00:00.000Z", 6, "Mapeamento agendado"),
    request("BROKEN-HISTORY", "2026-11-02T09:00:00.000Z", 3, "Em triagem"),
  ];
  const auditRows = [
    transition(
      "CURRENT-PAUSED",
      1,
      1,
      "Solicitação enviada",
      3,
      "Em triagem",
      "2026-11-02T10:00:00.000Z",
    ),
    transition(
      "CURRENT-PAUSED",
      2,
      3,
      "Em triagem",
      4,
      "Pendente de informações",
      "2026-11-02T12:00:00.000Z",
    ),
    transition(
      "CURRENT-MAPPING",
      3,
      1,
      "Solicitação enviada",
      3,
      "Em triagem",
      "2026-11-01T11:00:00.000Z",
    ),
    transition(
      "CURRENT-MAPPING",
      4,
      3,
      "Em triagem",
      6,
      "Mapeamento agendado",
      "2026-11-01T15:00:00.000Z",
    ),
  ];

  const report = calculateSlaReport(
    { from: "2026-11-02", to: "2026-11-02" },
    calculatedAt,
    requests,
    auditRows,
    statuses,
    stages,
  );

  expect(report.population).toEqual({ requestCount: 2, unreconstructableCount: 1 });
  expect(report.stages).toContainEqual(
    expect.objectContaining({
      stageId: 1,
      nextStageId: 2,
      timeStats: { completedCount: 1, averageMs: 3_600_000, p90Ms: 3_600_000 },
    }),
  );
  expect(report.stages).toContainEqual(
    expect.objectContaining({
      stageId: 2,
      timeStats: { completedCount: 1, averageMs: 7_200_000, p90Ms: 7_200_000 },
    }),
  );
  expect(report.stages).toContainEqual(
    expect.objectContaining({
      stageId: 3,
      timeStats: { completedCount: 0, averageMs: null, p90Ms: null },
      current: expect.objectContaining({
        count: 1,
        averageAgeMs: 104_400_000,
        oldest: [
          expect.objectContaining({
            protocol: "CURRENT-MAPPING",
            enteredAt: "2026-11-01T15:00:00.000Z",
          }),
        ],
      }),
    }),
  );
  expect(report.nonStageStatuses).toContainEqual(
    expect.objectContaining({
      statusId: 4,
      timeStats: { completedCount: 0, averageMs: null, p90Ms: null },
      current: expect.objectContaining({ count: 1, averageAgeMs: 28_800_000 }),
    }),
  );
  expect(report.sla).toBeNull();
  expect(report.timeBasis).toBe("calendar");
});

it("uses nearest-rank p90 and sums repeated visits to a stage", () => {
  const now = new Date("2026-11-02T20:00:00.000Z");
  const requests = Array.from({ length: 10 }, (_, index) =>
    request(`REQ-${index}`, "2026-11-02T09:00:00.000Z", 4, "Pendente de informações"),
  );
  const auditRows = requests.flatMap((item, index) => {
    const start = new Date("2026-11-02T09:00:00.000Z");
    const firstExit = new Date(start.getTime() + (index + 1) * 60_000);
    const revisit = new Date(firstExit.getTime() + 60_000);
    const secondEntry = new Date(revisit.getTime() + 60_000);
    const finalExit = new Date(secondEntry.getTime() + (index + 1) * 60_000);
    return [
      transition(
        item.protocol,
        index * 4 + 1,
        1,
        "Solicitação enviada",
        3,
        "Em triagem",
        firstExit.toISOString(),
      ),
      transition(
        item.protocol,
        index * 4 + 2,
        3,
        "Em triagem",
        1,
        "Solicitação enviada",
        revisit.toISOString(),
      ),
      transition(
        item.protocol,
        index * 4 + 3,
        1,
        "Solicitação enviada",
        3,
        "Em triagem",
        secondEntry.toISOString(),
      ),
      transition(
        item.protocol,
        index * 4 + 4,
        3,
        "Em triagem",
        4,
        "Pendente de informações",
        finalExit.toISOString(),
      ),
    ];
  });

  const report = calculateSlaReport({}, now, requests, auditRows, statuses, stages);

  const triage = report.stages.find((stage) => stage.stageId === 2);
  expect(triage?.timeStats.completedCount).toBe(10);
  expect(triage?.timeStats.p90Ms).toBe(10 * 60_000);
});

it("caps an open-ended creation period at the calculation time", () => {
  const report = calculateSlaReport(
    { from: "2026-11-02" },
    new Date("2026-11-02T20:00:00.000Z"),
    [request("FUTURE", "2026-11-03T09:00:00.000Z", 1, "Solicitação enviada")],
    [],
    statuses,
    stages,
  );

  expect(report.population).toEqual({ requestCount: 0, unreconstructableCount: 0 });
});
