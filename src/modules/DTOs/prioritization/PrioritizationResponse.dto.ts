import type { Classification } from "../../../shared/types/prioritization.ts";

/** Item de `GET /prioritization/criteria`. */
export interface CriterionResponse {
  id: string;
  name: string;
  weight: number;
}

/** Resposta de `GET /prioritization/criteria`. */
export interface ListCriteriaResponse {
  criteria: CriterionResponse[];
}

/** Resposta de `PUT /prioritization/:protocol/score`. */
export interface EvaluatePrioritizationResponse {
  protocol: string;
  score: number;
  classification: Classification;
  calculatedAt: string;
  calculatedBy: number;
}

/** Sinal usado no cálculo de uma Nota de critério sugerida. */
export interface PrioritizationSuggestionSource {
  field: string;
  weight: number;
  score: number;
  isDefault: boolean;
}

/** Detalhe por Critério da Sugestão de prioridade. */
export interface PrioritizationSuggestedCriterion {
  id: string;
  name: string;
  weight: number;
  note: number;
  isDefault: boolean;
  sources: PrioritizationSuggestionSource[];
}

/** Sugestão de prioridade calculada pela Calculadora de Priorização. */
export interface PrioritySuggestion {
  notes: Record<string, number>;
  score: number;
  maxScore: number;
  classification: Classification;
  justification: string;
  rulesVersion: string;
  criteria: PrioritizationSuggestedCriterion[];
}

/** Resposta de `POST /prioritization/:protocol/suggestion`. */
export interface SuggestPrioritizationResponse {
  protocol: string;
  suggestion: PrioritySuggestion;
}
