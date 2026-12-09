import { expect, it } from "vitest";
import { formatSlaReportCsv } from "../../src/modules/reports/slaReport.csv.ts";
import type { SlaReportResponse } from "../../src/modules/DTOs/reports/SlaReport.dto.ts";

const report: SlaReportResponse = {
  calculatedAt: "2026-12-09T14:00:00.000Z",
  timeBasis: "calendar",
  filters: { from: null, to: null, categoryId: null, priorityId: null },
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
  expect(lines[1]).toBe('"Etapa";"Distribuição → Mapeamento";"";"1";"1.5";"1.0";"2";"1.0";"2.0"');
  expect(lines[2]).toBe('"Status sem etapa";"\'=Danger";"pause";"1";"";"0.0";"1";"";"0.5"');
});
