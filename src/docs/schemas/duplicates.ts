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

/**
 * Sinalização de duplicidade (RF33, issue #360).
 *
 * Persiste na Solicitação mais nova de um par suspeito, com até três
 * candidatas anteriores. Não cria vínculo nem altera Status. Os dados das
 * candidatas são limitados a Protocolo, título tarjado e Status público —
 * nunca Similaridade, texto bruto ou dados do Solicitante.
 */
export const DuplicateSignalingCandidate = {
  type: "object",
  required: ["protocol", "title", "status"],
  additionalProperties: false,
  properties: {
    protocol: {
      type: "string",
      example: "MAAT-8K3P-9X2M",
      description: "Protocolo da Solicitação candidata anterior.",
    },
    title: {
      type: "string",
      maxLength: 200,
      description: "Título público da candidata (tarjado conforme o corpus do RF16).",
      example: "Automatizar a conferência de notas fiscais de fornecedores",
    },
    status: {
      type: "string",
      maxLength: 100,
      description: "Status público atual da candidata.",
      example: "Em andamento",
    },
  },
};

export const DuplicateSignaling = {
  type: "object",
  required: ["status", "candidates"],
  additionalProperties: false,
  properties: {
    status: {
      type: "string",
      enum: ["pending", "resolved"],
      description:
        "`pending` enquanto a revisão está aberta; `resolved` quando encerrada (rejeição de todas as candidatas ou descarte).",
      example: "pending",
    },
    candidates: {
      type: "array",
      maxItems: 3,
      items: { $ref: "#/components/schemas/DuplicateSignalingCandidate" },
      description: "Até três Solicitações candidatas anteriores.",
    },
  },
};

/**
 * Sinalização de duplicidade — rejeição de candidata e descarte (RF33.2, issue #361).
 *
 * Rejeitar individualmente afasta permanentemente uma candidata do par
 * fonte–candidata. Descartar encerra permanentemente a Sinalização da fonte,
 * rejeitando candidatas atuais e futuras. Nenhuma das duas cria vínculo nem
 * altera Status; ambas exigem `request:status_change`, Custódia e justificativa
 * obrigatória, e gravam Auditoria na mesma transação.
 */
export const DuplicateSignalingJustificationBody = {
  type: "object",
  required: ["justification"],
  additionalProperties: false,
  properties: {
    justification: {
      type: "string",
      description: "Justificativa do Responsável para a rejeição ou descarte.",
      example: "A candidata atende a uma necessidade diferente da Solicitação-fonte.",
    },
  },
};

export const RejectDuplicateSignalingCandidateResponse = {
  type: "object",
  required: ["protocol", "candidateProtocol", "status", "remainingCandidates"],
  additionalProperties: false,
  properties: {
    protocol: {
      type: "string",
      example: "MAAT-9Z2P-8X4M",
      description: "Protocolo da Solicitação-fonte da Sinalização.",
    },
    candidateProtocol: {
      type: "string",
      example: "MAAT-8K3P-9X2M",
      description: "Protocolo da candidata rejeitada.",
    },
    status: {
      type: ["string", "null"],
      enum: ["pending", null],
      description:
        "`pending` quando ainda há candidatas não rejeitadas; `null` quando a última candidata foi rejeitada e a Sinalização foi removida (não descarta a fonte, permite nova Sinalização depois).",
      example: "pending",
    },
    remainingCandidates: {
      type: "integer",
      minimum: 0,
      maximum: 3,
      description: "Candidatas ainda não rejeitadas nesta Sinalização.",
      example: 2,
    },
  },
};

export const DiscardDuplicateSignalingResponse = {
  type: "object",
  required: ["protocol", "status"],
  additionalProperties: false,
  properties: {
    protocol: {
      type: "string",
      example: "MAAT-9Z2P-8X4M",
      description: "Protocolo da Solicitação-fonte cuja Sinalização foi descartada.",
    },
    status: {
      type: "string",
      enum: ["discarded"],
      description: "`discarded` indica que a Sinalização foi encerrada permanentemente.",
      example: "discarded",
    },
  },
};
