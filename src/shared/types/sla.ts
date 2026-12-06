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

/** Fuso da medição e do cálculo da vigência (RN-SLA-16). */
export const SLA_TIMEZONE = "America/Sao_Paulo";

/**
 * Ids canônicos das quatro prioridades do seed (`seeds/requester_request/003_priorities.js`).
 * A escrita de versão consulta o catálogo no banco; este valor é o default para
 * validação pura (testes unitários) e para a migration de fábrica.
 */
export const SLA_PRIORITY_IDS = [1, 2, 3, 4] as const;
