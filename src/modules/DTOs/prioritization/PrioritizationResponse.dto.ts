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

/** Nome dos Sinais de priorização usados no cálculo da Sugestão (vocabulário fechado da v1). */
export type SignalField =
  | "operationalImpact"
  | "perceivedCriticality"
  | "hasManualControls"
  | "desiredDeadline"
  | "executionFrequency"
  | "approximateVolume"
  | "peopleInvolved"
  | "estimatedMonthlyEffort"
  | "averageDuration"
  | "dependsOnOtherAreas"
  | "requestType"
  | "clientImpact"
  | "mainRisks"
  | "otherAreasDetail"
  | "justification"
  | "preliminaryComplexity"
  | "processSteps"
  | "systemsUsed";

/** Nota de critério sugerida: inteiro de 1 a 5. */
export type SuggestionNote = 1 | 2 | 3 | 4 | 5;

/** Sinal usado no cálculo de uma Nota de critério sugerida. */
export interface PrioritizationSuggestionSource {
  field: SignalField;
  weight: number;
  score: SuggestionNote;
  isDefault: boolean;
}

/** Detalhe por Critério da Sugestão de prioridade. */
export interface PrioritizationSuggestedCriterion {
  id: string;
  name: string;
  weight: number;
  note: SuggestionNote;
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
