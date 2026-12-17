import { EVALUATION_JUSTIFICATION_MAX_LENGTH } from "../../shared/types/prioritization.ts";

export const PrioritizationCriterion = {
  type: "object",
  required: ["id", "name", "weight"],
  properties: {
    id: { type: "string", maxLength: 50, description: "`criterion_id` (chave de `notes`)." },
    name: { type: "string" },
    weight: { type: "number", minimum: 1, maximum: 10 },
  },
};

export const PrioritizationCriteriaList = {
  type: "object",
  required: ["criteria"],
  properties: {
    criteria: {
      type: "array",
      items: { $ref: "#/components/schemas/PrioritizationCriterion" },
    },
  },
};

export const EvaluatePrioritizationRequest = {
  type: "object",
  required: ["notes"],
  additionalProperties: false,
  properties: {
    notes: {
      type: "object",
      minProperties: 1,
      additionalProperties: { type: "integer", minimum: 1, maximum: 5 },
      description:
        "Nota 1..5 por `criterion_id`. O peso vem de `criteria.weight`, nunca do payload; chaves extras são descartadas.",
      example: { impacto_operacional: 4, urgencia: 5, complexidade_estimada: 2 },
    },
    justification: { type: "string", maxLength: EVALUATION_JUSTIFICATION_MAX_LENGTH },
  },
};

export const EvaluatePrioritizationResponse = {
  type: "object",
  required: ["protocol", "score", "classification", "calculatedAt", "calculatedBy"],
  properties: {
    protocol: { type: "string" },
    score: { type: "number", multipleOf: 0.1, minimum: 10, maximum: 50 },
    classification: {
      type: "string",
      enum: ["Baixa", "Média", "Alta", "Crítica"],
    },
    calculatedAt: { type: "string", format: "date-time" },
    calculatedBy: { type: "integer" },
  },
};

export const SuggestPrioritizationRequest = {
  type: "object",
  additionalProperties: false,
  properties: {
    triageDraft: {
      type: "object",
      additionalProperties: false,
      properties: {
        preliminaryComplexity: {
          type: "string",
          maxLength: 4_000,
          description:
            "Complexidade preliminar do rascunho da Triagem. Aceita no contrato, mas neutra no B1 (#322); passa a influenciar a Nota no B2 (#323).",
        },
      },
    },
  },
};

export const PrioritizationSuggestionSource = {
  type: "object",
  required: ["field", "weight", "score", "isDefault"],
  additionalProperties: false,
  properties: {
    field: { type: "string", description: "Nome do Sinal de priorização; nunca o texto bruto." },
    weight: { type: "number", enum: [10, 5] },
    score: { type: "integer", minimum: 1, maximum: 5 },
    isDefault: {
      type: "boolean",
      description: "`true` quando o Sinal não teve evidência e a Nota 3 padrão foi usada.",
    },
  },
};

export const PrioritizationSuggestedCriterion = {
  type: "object",
  required: ["id", "name", "weight", "note", "isDefault", "sources"],
  additionalProperties: false,
  properties: {
    id: { type: "string", maxLength: 50 },
    name: { type: "string" },
    weight: { type: "number", minimum: 1, maximum: 10 },
    note: { type: "integer", minimum: 1, maximum: 5 },
    isDefault: {
      type: "boolean",
      description: "`true` quando nenhum Sinal do Critério teve evidência.",
    },
    sources: {
      type: "array",
      minItems: 2,
      maxItems: 2,
      items: { $ref: "#/components/schemas/PrioritizationSuggestionSource" },
    },
  },
};

export const PrioritySuggestion = {
  type: "object",
  required: [
    "notes",
    "score",
    "maxScore",
    "classification",
    "justification",
    "rulesVersion",
    "criteria",
  ],
  additionalProperties: false,
  properties: {
    notes: {
      type: "object",
      additionalProperties: { type: "integer", minimum: 1, maximum: 5 },
      description: "Nota 1..5 por `criterion_id`; pré-preenche a Calculadora de Priorização.",
    },
    score: { type: "number", multipleOf: 0.1, minimum: 10, maximum: 50 },
    maxScore: { type: "number", enum: [50] },
    classification: {
      type: "string",
      enum: ["Baixa", "Média", "Alta", "Crítica"],
    },
    justification: {
      type: "string",
      maxLength: EVALUATION_JUSTIFICATION_MAX_LENGTH,
      description: "Justificativa fixa gerada da tabela de regras, somente leitura.",
    },
    rulesVersion: { type: "string", example: "rules-v1" },
    criteria: {
      type: "array",
      minItems: 10,
      maxItems: 10,
      items: { $ref: "#/components/schemas/PrioritizationSuggestedCriterion" },
    },
  },
};

export const SuggestPrioritizationResponse = {
  type: "object",
  required: ["protocol", "suggestion"],
  additionalProperties: false,
  properties: {
    protocol: { type: "string" },
    suggestion: { $ref: "#/components/schemas/PrioritySuggestion" },
  },
};
