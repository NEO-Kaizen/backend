export const ConversationAuthor = {
  type: "object",
  required: ["id", "name", "avatarUrl", "kind"],
  properties: {
    id: { type: "string", example: "2" },
    name: { type: "string", example: "Ana Analista" },
    avatarUrl: { type: "string", nullable: true, example: null },
    kind: {
      type: "string",
      enum: ["responsible", "requester"],
      description: "Lado do participante que escreveu a Mensagem.",
      example: "responsible",
    },
  },
};

export const ConversationMessage = {
  type: "object",
  required: ["id", "content", "author", "createdAt"],
  properties: {
    id: { type: "string", example: "12" },
    content: {
      type: "string",
      description: "Texto simples, com quebras de linha; sem Markdown.",
      example: "Bom dia! Podemos agendar o mapeamento?",
    },
    author: { $ref: "#/components/schemas/ConversationAuthor" },
    createdAt: { type: "string", format: "date-time", example: "2026-12-03T14:00:00.000Z" },
  },
};

export const ConversationState = {
  type: "object",
  required: ["responseLocked", "awaitingResponsible", "isTerminal"],
  properties: {
    responseLocked: {
      type: "boolean",
      description: "Resposta do Solicitante bloqueada (estado inicial).",
      example: true,
    },
    awaitingResponsible: {
      type: "boolean",
      description: "Solicitação ainda sem Responsável designado; ninguém envia.",
      example: false,
    },
    isTerminal: {
      type: "boolean",
      description: "Solicitação encerrada; a Conversa fica somente leitura para envio.",
      example: false,
    },
  },
};

export const ConversationResponse = {
  type: "object",
  required: ["protocol", "state", "items", "nextCursor"],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    state: { $ref: "#/components/schemas/ConversationState" },
    items: {
      type: "array",
      description: "Página em ordem cronológica ascendente.",
      items: { $ref: "#/components/schemas/ConversationMessage" },
    },
    nextCursor: {
      type: "string",
      nullable: true,
      description: "Cursor opaco para a página anterior; `null` no início do histórico.",
      example: null,
    },
  },
};

export const ConversationStateResponse = {
  type: "object",
  required: ["protocol", "state"],
  properties: {
    protocol: { type: "string", example: "MAAT-8K3P-9X2M" },
    state: { $ref: "#/components/schemas/ConversationState" },
  },
};

export const UpdateConversationResponseRequest = {
  type: "object",
  required: ["unlocked"],
  additionalProperties: false,
  properties: {
    unlocked: {
      type: "boolean",
      description:
        "`true` libera a resposta do Solicitante; `false` bloqueia. " +
        "Cada mudança grava `conversation.unlock` ou `conversation.lock` na Auditoria.",
      example: true,
    },
  },
};

export const CreateConversationMessageRequest = {
  type: "object",
  required: ["content"],
  additionalProperties: false,
  properties: {
    content: {
      type: "string",
      minLength: 1,
      maxLength: 2000,
      description:
        "Texto simples, não vazio, com até 2.000 caracteres. " +
        "Espaços nas bordas são removidos antes da validação (whitespace-only é recusado).",
      example: "Bom dia! Podemos agendar o mapeamento?",
    },
  },
};
