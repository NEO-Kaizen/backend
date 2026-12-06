/**
 * Vocabulário de domínio da Política de SLA (RF10).
 *
 * As etapas são fixas e não configuráveis (`RN-SLA-10`). `development` não tem
 * linha de meta: o prazo é manual por solicitação, com limites na versão.
 */

export const SLA_STAGES = [
  "assignment",
  "triage",
  "mapping",
  "development",
  "homologation",
] as const;

export type SlaStageKey = (typeof SLA_STAGES)[number];

/** Etapas que participam da matriz de metas; `development` fica de fora. */
export const SLA_TARGET_STAGES = ["assignment", "triage", "mapping", "homologation"] as const;

export type SlaTargetStageKey = (typeof SLA_TARGET_STAGES)[number];

/** Os dois contextos de `assignment`, distinguidos pelo destino da distribuição. */
export const SLA_ASSIGNMENT_CONTEXTS = ["assignment_triage", "assignment_mapping"] as const;

export type SlaAssignmentContext = (typeof SLA_ASSIGNMENT_CONTEXTS)[number];

export const SLA_POLICY_STATES = ["draft", "active", "superseded"] as const;

export type SlaPolicyState = (typeof SLA_POLICY_STATES)[number];

export const SLA_HOLIDAY_SCOPES = ["national", "state", "municipal"] as const;

export type SlaHolidayScope = (typeof SLA_HOLIDAY_SCOPES)[number];
