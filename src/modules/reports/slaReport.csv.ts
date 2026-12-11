import { csvDocument, csvField } from "../../shared/utils/csv.ts";
import type { SlaReportMode, SlaReportResponse } from "../DTOs/reports/SlaReport.dto.ts";

const CSV_HEADERS = [
  "Tipo",
  "Etapa / Status",
  "Modo",
  "Concluídas",
  "Tempo médio (h)",
  "Tempo p90 (h)",
  "Em andamento agora",
  "Idade média atual (h)",
  "Mais antiga (h)",
] as const;

const STAGE_NAMES = {
  assignment: "Distribuição",
  triage: "Triagem",
  mapping: "Mapeamento",
  development: "Desenvolvimento",
  homologation: "Homologação",
} as const;

const SLA_MODE_LABELS: Record<SlaReportMode, string> = {
  pause: "Pausa",
  wait: "Espera",
  close_cycle: "Decisão",
  close_cycle_wait: "Decisão com espera",
};

function hours(milliseconds: number | null): string {
  return milliseconds === null
    ? ""
    : (milliseconds / 3_600_000).toFixed(1).replace(".", ",");
}

function stageLabel(stageKey: keyof typeof STAGE_NAMES, nextStageId: 2 | 3 | null): string {
  if (stageKey === "assignment") {
    const destination = nextStageId === 2 ? "Triagem" : "Mapeamento";
    return `Distribuição → ${destination}`;
  }
  return STAGE_NAMES[stageKey];
}

export function formatSlaReportCsv(report: SlaReportResponse): string {
  const stageLines = report.stages.map((stage) =>
    [
      "Etapa",
      stageLabel(stage.stageKey, stage.nextStageId),
      "",
      stage.timeStats.completedCount,
      hours(stage.timeStats.averageMs),
      hours(stage.timeStats.p90Ms),
      stage.current.count,
      hours(stage.current.averageAgeMs),
      hours(stage.current.oldest[0]?.ageMs ?? null),
    ]
      .map(csvField)
      .join(";"),
  );
  const statusLines = report.nonStageStatuses.map((status) =>
    [
      "Status sem etapa",
      status.statusName,
      SLA_MODE_LABELS[status.slaMode],
      status.timeStats.completedCount,
      hours(status.timeStats.averageMs),
      hours(status.timeStats.p90Ms),
      status.current.count,
      hours(status.current.averageAgeMs),
      hours(status.current.oldest[0]?.ageMs ?? null),
    ]
      .map(csvField)
      .join(";"),
  );
  const header = CSV_HEADERS.map(csvField).join(";");
  return csvDocument([header, ...stageLines, ...statusLines]);
}
