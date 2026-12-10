export const ConversationAuthor = {
  type: "object",
  required: ["id", "name", "avatarUrl", "kind"],
  properties: {
    id: {
      type: "string",
      description: "Id do usuário autor; `anonymous` quando o Solicitante não tem conta.",
      example: "2",
    },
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

export const ConversationReference = {
  type: "object",
  description:
    "Referência `#` de uma Mensagem para um detalhe visível da própria " +
    "solicitação: campo do acompanhamento, anexo ou Pendência. O nome e o valor " +
    "são resolvidos com o estado atual; a Conversa não guarda snapshot. Alvo " +
    "removido devolve `available: false` e o nome `Indisponível`.",
  required: ["type", "targetId", "name", "value", "available", "downloadUrl"],
  properties: {
    type: {
      type: "string",
      enum: ["field", "attachment", "pendency"],
      description: "Tipo do alvo da Referência.",
      example: "field",
    },
    targetId: {
      type: "string",
      description:
        "Identidade do alvo: chave do campo (`request.protocol`, `request.status`, " +
        "`request.meeting` ou uma chave do catálogo de campos), UUID do anexo ou " +
        "UUID da Pendência.",
      example: "demand.category",
    },
    name: {
      type: "string",
      description: "Nome exibido no chip. Para alvo removido, é `Indisponível`.",
      example: "Categoria",
    },
    value: {
      type: "string",
      nullable: true,
      description:
        "Valor atual do alvo para chips curtos. `null` em texto longo, anexo, " +
        "Pendência sem valor curto ou alvo indisponível.",
      example: "Automação",
    },
    available: {
      type: "boolean",
      description: "`false` quando o alvo deixou de existir ou ficou invisível.",
      example: true,
    },
    downloadUrl: {
      type: "string",
      nullable: true,
      description:
        "URL relativa de download quando o alvo é anexo e está disponível; `null` " +
        "para campo, Pendência ou alvo indisponível.",
      example: "/requests/MAAT-8K3P-9X2M/attachments/9b2c1d8e-7f6a-4c5b-8a90-123456789abc",
    },
  },
};

export const ConversationReferenceRequest = {
  type: "object",
  additionalProperties: false,
  description:
    "Identidade de uma Referência no envio/edição da Mensagem. Apenas `field`, " +
    "`attachment` ou `pendency`; o alvo precisa ser visível ao Solicitante na " +
    "própria solicitação.",
  required: ["type", "targetId"],
  properties: {
    type: {
      type: "string",
      enum: ["field", "attachment", "pendency"],
      example: "field",
    },
    targetId: {
      type: "string",
      minLength: 1,
      maxLength: 255,
      description:
        "Chave do campo, UUID do anexo ou UUID da Pendência. Use um item do " +
        "`referenceCatalog` devolvido por `GET /requests/{protocol}/conversation`.",
      example: "demand.category",
    },
  },
};

export const ConversationMessage = {
  type: "object",
  description:
    "Mensagem de um participante ou marcador de sistema da própria Conversa " +
    "(liberação/bloqueio da resposta), exibido na mesma timeline. Mensagem " +
    "removida aparece como tombstone: `content` nulo, `attachments` e " +
    "`references` vazios, `deletedAt`/`deletedBy` preenchidos e nenhum conteúdo " +
    "original devolvido.",
  required: [
    "id",
    "content",
    "author",
    "createdAt",
    "editedAt",
    "deletedAt",
    "deletedBy",
    "attachments",
    "references",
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
    references: {
      type: "array",
      maxItems: 20,
      description: "Referências `#` ativas da Mensagem; vazio no tombstone.",
      items: { $ref: "#/components/schemas/ConversationReference" },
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

export const ConversationUnread = {
  type: "object",
  required: ["count", "hasUnread", "lastUnreadAt"],
  description:
    "Não lidas do destinatário atual (Solicitante ou Responsável corrente). " +
    "Outros leitores internos não têm checkpoint e recebem contador zerado. O " +
    "anônimo não tem estado de leitura.",
  properties: {
    count: { type: "integer", minimum: 0, example: 2 },
    hasUnread: { type: "boolean", example: true },
    lastUnreadAt: {
      type: "string",
      format: "date-time",
      nullable: true,
      example: "2026-12-04T14:30:00.000Z",
    },
  },
};

export const ConversationReceipt = {
  type: "object",
  required: ["messageId", "deliveredAt", "readAt"],
  description:
    "Entrega/leitura de uma Mensagem enviada pelo ator ao destinatário atual. " +
    "O remetente vê `deliveredAt` ao abrir do outro lado e `readAt` após a " +
    "leitura. Outros leitores internos não geram recibo.",
  properties: {
    messageId: { type: "string", example: "12" },
    deliveredAt: {
      type: "string",
      format: "date-time",
      nullable: true,
      example: "2026-12-04T14:31:00.000Z",
    },
    readAt: {
      type: "string",
      format: "date-time",
      nullable: true,
      example: "2026-12-04T14:32:00.000Z",
    },
  },
};

export const ConversationResponse = {
  type: "object",
  required: [
    "protocol",
    "state",
    "items",
    "referenceCatalog",
    "unread",
    "receipts",
    "nextCursor",
    "pollCursor",
  ],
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
    referenceCatalog: {
      type: "array",
      description:
        "Catálogo de Referências válidas para esta Conversa, derivado do recorte do " +
        "acompanhamento: protocolo, Status público, Agendamento, campos, anexos e " +
        "Pendências do ciclo corrente. Dados internos e outras solicitações ficam fora. " +
        "O mesmo conjunto vale para o Solicitante e para o Responsável.",
      items: { $ref: "#/components/schemas/ConversationReference" },
    },
    unread: { $ref: "#/components/schemas/ConversationUnread" },
    receipts: {
      type: "array",
      description:
        "Recibos das Mensagens da página enviadas pelo ator ao destinatário atual. " +
        "Mensagem sem recibo ainda não foi entregue/lida.",
      items: { $ref: "#/components/schemas/ConversationReceipt" },
    },
    nextCursor: {
      type: "string",
      nullable: true,
      description: "Cursor opaco para a página anterior; `null` no início do histórico.",
      example: null,
    },
    pollCursor: {
      type: "string",
      nullable: true,
      description:
        "Cursor opaco da Mensagem mais nova da Conversa. Use em `GET ...?after=` para " +
        "buscar só as Mensagens novas no polling; `null` quando a Conversa está vazia.",
      example: "eyJpZCI6IjEyIn0",
    },
  },
};

export const MarkConversationReadRequest = {
  type: "object",
  required: ["lastMessageId"],
  additionalProperties: false,
  description:
    "Avança o checkpoint do participante autenticado. O valor é o id da última " +
    "Mensagem visível; o checkpoint nunca retrocede.",
  properties: {
    lastMessageId: {
      type: "string",
      pattern: "^[1-9]\\d*$",
      description: "Identificador da Mensagem da Conversa.",
      example: "12",
    },
  },
};

export const ConversationReadResponse = {
  type: "object",
  required: ["unread"],
  properties: {
    unread: { $ref: "#/components/schemas/ConversationUnread" },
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
    references: {
      type: "array",
      maxItems: 20,
      description:
        "Referências `#` válidas no catálogo da própria solicitação. Um alvo de " +
        "outra solicitação, um campo interno ou um alvo inexistente é recusado " +
        "com `conversation_reference_invalid`.",
      items: { $ref: "#/components/schemas/ConversationReferenceRequest" },
    },
  },
};

export const UpdateConversationMessageRequest = {
  type: "object",
  additionalProperties: false,
  description:
    "Edição JSON aceita texto, remoção de anexos e Referências. Para adicionar " +
    "anexos, use `multipart/form-data` com as partes `content`, `attachments`, " +
    "`removeAttachmentIds` e `references` (JSON serializado). Omitir " +
    "`references` preserva o conjunto atual; enviar `[]` limpa.",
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
    references: {
      type: "array",
      maxItems: 20,
      description:
        "Substitui as Referências da Mensagem. Omitir preserva; `[]` limpa. " +
        "Cada alvo precisa existir no catálogo da própria solicitação.",
      items: { $ref: "#/components/schemas/ConversationReferenceRequest" },
    },
  },
};
