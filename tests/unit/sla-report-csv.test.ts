import { expect, it } from "vitest";
import { formatSlaReportCsv } from "../../src/modules/reports/slaReport.csv.ts";
import type { SlaReportResponse } from "../../src/modules/DTOs/reports/SlaReport.dto.ts";

const report: SlaReportResponse = {
  calculatedAt: "2026-12-09T14:00:00.000Z",
  timeBasis: "calendar",
  filters: { from: null, to: null, categoryId: null, priorityId: null },
  filterOptions: { categories: [], priorities: [] },
  population: { requestCount: 1, unreconstructableCount: 0 },
  stages: [
    {
      stageId: 1,
      stageKey: "assignment",
      nextStageId: 3,
      timeStats: { completedCount: 1, averageMs: 5_400_000, p90Ms: 3_600_000 },
      current: {
        count: 2,
        averageAgeMs: 3_600_000,
        oldest: [
          {
            protocol: "SOL-0001",
            statusId: 5,
            statusName: "Aguardando mapeamento",
            enteredAt: "2026-12-09T12:00:00.000Z",
            ageMs: 7_200_000,
          },
        ],
      },
      sla: null,
    },
  ],
  nonStageStatuses: [
    {
      statusId: 99,
      statusName: "=Danger",
      slaMode: "pause",
      timeStats: { completedCount: 1, averageMs: null, p90Ms: 60_000 },
      current: {
        count: 1,
        averageAgeMs: null,
        oldest: [
          {
            protocol: "SOL-0002",
            statusId: 99,
            statusName: "=Danger",
            enteredAt: "2026-12-09T13:30:00.000Z",
            ageMs: 1_800_000,
          },
        ],
      },
    },
  ],
  sla: null,
};

it("formats stages and non-stage statuses as safe UTF-8 semicolon CSV", () => {
  const csv = formatSlaReportCsv(report);
  const lines = csv.slice(1).trimEnd().split("\r\n");

  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(lines[0]).toBe(
    '"Tipo";"Etapa / Status";"Modo";"Concluídas";"Tempo médio (h)";"Tempo p90 (h)";"Em andamento agora";"Idade média atual (h)";"Mais antiga (h)"',
  );
  expect(lines[1]).toBe('"Etapa";"Distribuição → Mapeamento";"";"1";"1,5";"1,0";"2";"1,0";"2,0"');
  expect(lines[2]).toBe('"Status sem etapa";"\'=Danger";"Pausa";"1";"";"0,0";"1";"";"0,5"');
});

it("uses pt-BR mode labels and decimal commas in hour columns", () => {
  const csv = formatSlaReportCsv({
    ...report,
    stages: [],
    nonStageStatuses: [
      {
        statusId: 4,
        statusName: "Pausa",
        slaMode: "pause",
        timeStats: { completedCount: 1, averageMs: 10_800_000, p90Ms: 10_800_000 },
        current: { count: 0, averageAgeMs: null, oldest: [] },
      },
      {
        statusId: 9,
        statusName: "Espera",
        slaMode: "wait",
        timeStats: { completedCount: 1, averageMs: 0, p90Ms: 0 },
        current: { count: 0, averageAgeMs: null, oldest: [] },
      },
      {
        statusId: 10,
        statusName: "Decisão",
        slaMode: "close_cycle",
        timeStats: { completedCount: 1, averageMs: 45_000_000, p90Ms: 45_000_000 },
        current: { count: 0, averageAgeMs: null, oldest: [] },
      },
      {
        statusId: 12,
        statusName: "Decisão com espera",
        slaMode: "close_cycle_wait",
        timeStats: { completedCount: 1, averageMs: null, p90Ms: null },
        current: { count: 0, averageAgeMs: null, oldest: [] },
      },
    ],
  });
  const lines = csv.slice(1).trimEnd().split("\r\n");

  expect(lines[1]).toContain('"Pausa";"Pausa";"1";"3,0";"3,0"');
  expect(lines[2]).toContain('"Espera";"Espera";"1";"0,0";"0,0"');
  expect(lines[3]).toContain('"Decisão";"Decisão";"1";"12,5";"12,5"');
  expect(lines[4]).toContain('"Decisão com espera";"Decisão com espera";"1";"";""');
});

it("neutralizes formula prefixes and preserves quotes, separators, line breaks and UTF-8", () => {
  const names = [
    "+Danger",
    "-Danger",
    "@Danger",
    "\t+Danger",
    "\r@Danger",
    '"Danger"',
    "a;b",
    "a\nb",
    "Ação",
  ];
  const csv = formatSlaReportCsv({
    ...report,
    stages: [],
    nonStageStatuses: names.map((statusName, index) => ({
      statusId: index + 4,
      statusName,
      slaMode: "pause",
      timeStats: { completedCount: 0, averageMs: null, p90Ms: null },
      current: { count: 0, averageAgeMs: null, oldest: [] },
    })),
  });

  expect(csv.startsWith("\uFEFF")).toBe(true);
  expect(csv).toContain("\"'+Danger\"");
  expect(csv).toContain("\"'-Danger\"");
  expect(csv).toContain("\"'@Danger\"");
  expect(csv).toContain("\"'\t+Danger\"");
  expect(csv).toContain("\"'\r@Danger\"");
  expect(csv).toContain('"""Danger"""');
  expect(csv).toContain('"a;b"');
  expect(csv).toContain('"a\nb"');
  expect(csv).toContain('"Ação"');
});
