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

export const ConversationAttachment = {
  type: "object",
  description:
    "Anexo ativo de uma Mensagem. O binário só sai pela rota autorizada da " +
    "Conversa; anexos de Mensagem removida não são devolvidos.",
  required: ["id", "fileName", "mimeType", "sizeBytes", "origin", "canDownload", "downloadUrl"],
  properties: {
    id: { type: "string", format: "uuid", example: "9b2c1d8e-7f6a-4c5b-8a90-123456789abc" },
    fileName: { type: "string", example: "evidencia.pdf" },
    mimeType: { type: "string", example: "application/pdf" },
    sizeBytes: { type: "integer", example: 412000 },
    origin: { type: "string", enum: ["conversation"], example: "conversation" },
    canDownload: { type: "boolean", example: true },
    downloadUrl: {
      type: "string",
      example:
        "/requests/MAAT-8K3P-9X2M/conversation/attachments/9b2c1d8e-7f6a-4c5b-8a90-123456789abc",
    },
  },
};

export const ConversationMessage = {
  type: "object",
  description:
    "Mensagem de um participante ou marcador de sistema da própria Conversa " +
    "(liberação/bloqueio da resposta), exibido na mesma timeline. Mensagem " +
    "removida aparece como tombstone: `content` nulo, `attachments` vazio, " +
    "`deletedAt`/`deletedBy` preenchidos e nenhum conteúdo original devolvido.",
  required: [
    "id",
    "content",
    "author",
    "createdAt",
    "editedAt",
    "deletedAt",
    "deletedBy",
    "attachments",
  ],
  properties: {
    id: { type: "string", example: "12" },
    content: {
      type: "string",
      nullable: true,
      description:
        "Texto simples, com quebras de linha; sem Markdown. `null` quando a " +
        "Mensagem foi removida (o original fica na Auditoria); string vazia em " +
        "Mensagem só de anexo.",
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
    attachments: {
      type: "array",
      maxItems: 5,
      description: "Anexos ativos da Mensagem; vazio no tombstone.",
      items: { $ref: "#/components/schemas/ConversationAttachment" },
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
  additionalProperties: false,
  description:
    "Corpo JSON para Mensagem somente de texto. Para anexos, use " +
    "`multipart/form-data`; a Mensagem pode ser só texto, só anexo ou ambos.",
  properties: {
    content: {
      type: "string",
      minLength: 1,
      maxLength: 2000,
      description:
        "Texto simples, com até 2.000 caracteres. Espaços nas bordas são " +
        "removidos antes da validação (whitespace-only é recusado).",
      example: "Bom dia! Podemos agendar o mapeamento?",
    },
  },
};

export const UpdateConversationMessageRequest = {
  type: "object",
  additionalProperties: false,
  description:
    "Edição JSON aceita texto e/ou remoção de anexos. Para adicionar anexos, " +
    "use `multipart/form-data` com as partes `content`, `attachments` e " +
    '`removeAttachmentIds` (JSON serializado, ex.: `["<uuid>"]`).',
  properties: {
    content: {
      type: "string",
      maxLength: 2000,
      description:
        "Novo texto simples, com até 2.000 caracteres; vazio limpa o texto e " +
        "exige que reste ao menos um anexo. Espaços nas bordas são removidos.",
      example: "Bom dia! Podemos reagendar o mapeamento?",
    },
    removeAttachmentIds: {
      type: "array",
      items: { type: "string", format: "uuid" },
      maxItems: 5,
      description: "Anexos atuais a remover; o binário permanece na Auditoria.",
    },
  },
};
