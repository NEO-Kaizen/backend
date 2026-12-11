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

const SLA_STAGE_RANK = new Map<SlaStageKey, number>(
  SLA_STAGES.map((stageKey, index) => [stageKey, index]),
);

/** Ordem canônica das etapas, usada ao comparar linhas e valores auditados. */
export function slaStageRank(stageKey: SlaStageKey): number {
  return SLA_STAGE_RANK.get(stageKey) ?? Number.MAX_SAFE_INTEGER;
}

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

/**
 * Códigos estáveis da escrita de versões. Fonte única para o contrato OpenAPI
 * e para os testes de contrato: renomear aqui reflete nos dois lados.
 */
export const SLA_VERSION_WRITE_ERROR_CODES = [
  "validation_error",
  "sla_stage_unknown",
  "sla_stage_duplicate",
  "sla_stage_incomplete",
  "sla_target_stage_invalid",
  "sla_target_incomplete",
  "sla_target_context_invalid",
  "sla_enabled_target_conflict",
  "sla_development_bounds_invalid",
  "sla_threshold_invalid",
  "sla_calendar_interval_duplicate",
  "sla_holiday_duplicate",
  "sla_policy_version_conflict",
] as const;

/** Conflitos possíveis na criação de uma versão (`POST /sla-policy/versions`). */
export const SLA_VERSION_CREATE_CONFLICT_CODES = [
  "sla_enabled_target_conflict",
  "sla_policy_version_conflict",
] as const;
