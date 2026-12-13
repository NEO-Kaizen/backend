import { DemandBlock } from "./request.ts";

/**
 * Contrato do Alerta de duplicidade (RF16 — issues #209/#210/#305).
 *
 * O item expõe exatamente seis chaves públicas. Nunca há Protocolo, score,
 * total, contagem, Notas internas, Triagem, Prioridade, Responsável, Anexos ou
 * PII. Abertas publicadas e concluídas dentro da janela usam texto tarjado; o
 * template é apenas o fallback de PII ou texto vazio. A faixa é binária:
 * `high` (até 3 itens) ou `none`. Regras em
 * `docs/rules/duplicate-detection.md`.
 */
export const DuplicateCheckDemand = {
  ...DemandBlock,
  additionalProperties: false,
};

export const DuplicateCheckRequest = {
  type: "object",
  required: ["demand"],
  additionalProperties: false,
  properties: {
    demand: { $ref: "#/components/schemas/DuplicateCheckDemand" },
  },
};

export const DuplicateAlertItem = {
  type: "object",
  required: ["publicId", "title", "summary", "category", "status", "period"],
  additionalProperties: false,
  properties: {
    publicId: {
      type: "string",
      format: "uuid",
      description: "Identificador público aleatório, independente do Protocolo.",
      example: "8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90",
    },
    title: {
      type: "string",
      maxLength: 200,
      description:
        "Título público. Abertas publicadas e concluídas dentro da janela usam o título tarjado; o fallback de PII ou texto vazio usa o template.",
      example: "Automatizar a conferência de notas fiscais de fornecedores",
    },
    summary: {
      type: "string",
      description:
        "Resumo público. Abertas publicadas e concluídas dentro da janela usam descrição + problema tarjados; o fallback de PII ou texto vazio usa o template.",
      example:
        "O time fiscal confere manualmente as notas fiscais recebidas dos fornecedores, comparando o valor, os impostos e o pedido de compra antes do lançamento no SAP.",
    },
    category: { type: "string", maxLength: 80, example: "Automação" },
    status: {
      type: "string",
      maxLength: 100,
      description: "Status público: `Em andamento` ou `Concluída`.",
      example: "Em andamento",
    },
    period: {
      type: "string",
      pattern: "^\\d{4}-Q[1-4]$",
      example: "2026-Q4",
    },
  },
};

export const DuplicateCheckResponse = {
  type: "object",
  required: ["confidence", "items"],
  additionalProperties: false,
  properties: {
    confidence: {
      type: "string",
      enum: ["high", "none"],
      description: "Faixa do Alerta: alta (até 3 itens) ou nenhuma (lista vazia).",
      example: "high",
    },
    items: {
      type: "array",
      maxItems: 3,
      items: { $ref: "#/components/schemas/DuplicateAlertItem" },
    },
  },
};

const duplicateDetectionSettingsProperties = {
  enabled: {
    type: "boolean",
    description: "Flag de detecção de duplicidade.",
  },
  completedWindowMonths: {
    type: "integer",
    description: "Janela de conclusão em meses (1..36). Padrão 3 meses.",
    minimum: 1,
    maximum: 36,
  },
};

export const DuplicateDetectionSettings = {
  type: "object",
  required: ["enabled", "completedWindowMonths"],
  additionalProperties: false,
  properties: duplicateDetectionSettingsProperties,
};

export const DuplicateDetectionPatchBody = {
  type: "object",
  required: ["enabled", "completedWindowMonths"],
  additionalProperties: false,
  properties: duplicateDetectionSettingsProperties,
};
