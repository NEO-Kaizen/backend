import type { CreateSlaPolicyVersionInput } from "../../src/modules/sla/sla.schema.ts";

const TARGET_STAGES = ["assignment", "triage", "mapping", "homologation"] as const;
const PRIORITIES = [1, 2, 3, 4] as const;

const MINUTES: Record<string, readonly number[]> = {
  triage: [2400, 1440, 960, 480],
  mapping: [4800, 3600, 2400, 1440],
  homologation: [2400, 1440, 960, 480],
};

/** Payload de fábrica da #293 — base para testes de escrita da #294. */
export function factorySlaPolicyPayload(): CreateSlaPolicyVersionInput {
  const targets = TARGET_STAGES.flatMap((stageKey) => {
    const contexts =
      stageKey === "assignment" ? ["assignment_triage", "assignment_mapping"] : [null];

    return contexts.flatMap((context) =>
      PRIORITIES.map((priorityId) => ({
        stageKey,
        context,
        priorityId,
        targetMinutes:
          stageKey === "assignment" ? 240 : (MINUTES[stageKey]?.[priorityId - 1] ?? 240),
      })),
    );
  });

  const intervals = [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, startTime: "09:00", endTime: "12:00" },
    { weekday, startTime: "13:00", endTime: "18:00" },
  ]);

  const consumptionTriggers = [
    "assignment",
    "triage",
    "mapping",
    "development",
    "homologation",
  ].flatMap((stageKey) =>
    [70, 90, 100].map((thresholdPercent) => ({ stageKey, thresholdPercent })),
  );

  return {
    justification: "Ajuste trimestral das metas",
    stages: ["assignment", "triage", "mapping", "development", "homologation"].map((stageKey) => ({
      stageKey,
      slaEnabled: true,
    })),
    targets,
    development: { defaultHours: 40, minHours: 4, maxHours: 160 },
    calendar: { timezone: "America/Sao_Paulo", intervals, holidays: [] },
    consumptionTriggers,
  };
}
