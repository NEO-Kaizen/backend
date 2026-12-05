export const ConversationAuthor = {
  type: "object",
  required: ["id", "name", "avatarUrl", "kind"],
  properties: {
    id: { type: "string", example: "2" },
    name: { type: "string", example: "Ana Analista" },
    avatarUrl: { type: "string", nullable: true, example: null },
    kind: {
      type: "string",
      enum: ["responsible", "requester", "system"],
      description:
        "Lado do participante que escreveu a Mensagem. `system` identifica um " +
        "marcador da própria Conversa (liberação/bloqueio), com o ator em `id`/`name` " +
        "e o momento em `createdAt`; não é editável, excluível nem moderável.",
      example: "responsible",
    },
  },
};

export const ConversationMessage = {
  type: "object",
  description:
    "Mensagem de um participante ou marcador de sistema da própria Conversa " +
    "(liberação/bloqueio da resposta), exibido na mesma timeline. Mensagem " +
    "removida aparece como tombstone: `content` nulo, `deletedAt`/`deletedBy` " +
    "preenchidos e nenhum conteúdo original devolvido.",
  required: ["id", "content", "author", "createdAt", "editedAt", "deletedAt", "deletedBy"],
  properties: {
    id: { type: "string", example: "12" },
    content: {
      type: "string",
      nullable: true,
      description:
        "Texto simples, com quebras de linha; sem Markdown. `null` quando a " +
        "Mensagem foi removida (o original fica na Auditoria).",
      example: "Bom dia! Podemos agendar o mapeamento?",
    },
    author: { $ref: "#/components/schemas/ConversationAuthor" },
    createdAt: { type: "string", format: "date-time", example: "2026-12-03T14:00:00.000Z" },
    editedAt: {
      type: "string",
      format: "date-time",
      nullable: true,
      description: "Momento da última edição; `null` quando nunca foi editada.",
      example: null,
    },
    deletedAt: {
      type: "string",
      format: "date-time",
      nullable: true,
      description: "Momento da remoção lógica; `null` enquanto a Mensagem está visível.",
      example: null,
    },
    deletedBy: {
      allOf: [{ $ref: "#/components/schemas/ConversationAuthor" }],
      nullable: true,
      description:
        "Quem removeu a Mensagem (autor ou moderador); `null` enquanto a Mensagem está visível.",
    },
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
      description:
        "Página em ordem cronológica ascendente, com Mensagens e marcadores de sistema " +
        "(`author.kind = system`) de liberação/bloqueio.",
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

export const UpdateConversationMessageRequest = {
  type: "object",
  required: ["content"],
  additionalProperties: false,
  properties: {
    content: {
      type: "string",
      minLength: 1,
      maxLength: 2000,
      description:
        "Novo texto simples, não vazio, com até 2.000 caracteres. " +
        "Espaços nas bordas são removidos antes da validação.",
      example: "Bom dia! Podemos reagendar o mapeamento?",
    },
  },
};
