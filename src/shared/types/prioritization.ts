/**
 * Limite da justificativa da avaliação salva (`PUT /prioritization/:protocol/score`).
 * É o teto que a justificativa fixa da Sugestão de prioridade (RF30) precisa caber.
 */
export const EVALUATION_JUSTIFICATION_MAX_LENGTH = 1_000;

/** Linha da tabela `criteria`. */
export interface CriterionRow {
  criterion_id: string;
  name: string;
  weight: number;
  active: boolean;
  display_order: number;
}

import type { RequestPriority } from "./requests.ts";

/**
 * Classificação RN-008 — mesmo vocabulário do produto que trafega em
 * `requests.priority` (enum nativo `request_priority`). Reutiliza
 * `RequestPriority` para evitar drift entre os tipos (M5).
 */
export type Classification = RequestPriority;

/** Faixa de prioridade lida da tabela `priorities`. */
export interface PriorityRangeRow {
  priority_id: number;
  level: Classification;
  min_score: number;
  max_score: number;
}

/**
 * Sinais de priorização lidos da Solicitação para calcular a Sugestão de
 * prioridade (RF30 / issue #322). São os mesmos campos lidos do banco no
 * repository e consumidos pelas regras puras de `prioritization.rules.ts`.
 */
export interface PrioritySuggestionSignals {
  operationalImpact: string | null;
  perceivedCriticality: string | null;
  hasManualControls: boolean | null;
  desiredDeadline: Date | string | null;
  executionFrequency: string | null;
  approximateVolume: string | null;
  peopleInvolved: number | null;
  estimatedMonthlyEffort: number | null;
  averageDuration: string | null;
  dependsOnOtherAreas: boolean | null;
  requestType: string | null;
  /** Sinais de texto (avaliados no B2 / issue #323). */
  mainRisks: string | null;
  clientImpact: string | null;
  justification: string | null;
  otherAreasDetail: string | null;
  processSteps: string | null;
  systemsUsed: string | null;
  /** Rascunho da Triagem enviado no corpo da requisição (não vem do banco). */
  preliminaryComplexity: string | null;
}

/** Linha de `prioritization_evaluations` — estado atual da priorização. */
export interface EvaluationRow {
  protocol: string;
  notes: Record<string, number>;
  score: number;
  classification: Classification;
  calculated_by: number;
  calculated_at: Date;
}
