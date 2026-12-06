export type ConversationAuthorKind = "responsible" | "requester" | "system";

/** Autor exibido ao Solicitante: identidade mínima, sem e-mail ou Perfil. */
export interface ConversationAuthorDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  kind: ConversationAuthorKind;
}

export type ConversationReferenceType = "field" | "attachment" | "pendency";

/**
 * Referência `#` de uma Mensagem. A Conversa guarda apenas a identidade do
 * alvo; `name` e `value` são resolvidos na leitura com o valor atual. Alvo
 * removido devolve `available: false` e o nome “Indisponível”.
 */
export interface ConversationReferenceDTO {
  type: ConversationReferenceType;
  targetId: string;
  name: string;
  value: string | null;
  available: boolean;
  downloadUrl: string | null;
}

/** Identidade de uma Referência aceita no envio/edição da Mensagem. */
export interface ConversationReferenceInput {
  type: ConversationReferenceType;
  targetId: string;
}

/** Anexo ativo de uma Mensagem, com URL relativa da rota autorizada. */
export interface ConversationAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  origin: "conversation";
  canDownload: true;
  downloadUrl: string;
}

/** Mensagem atual da Conversa (sem conteúdo removido ou versão anterior). */
export interface ConversationMessageDTO {
  id: string;
  content: string | null;
  author: ConversationAuthorDTO;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  deletedBy: ConversationAuthorDTO | null;
  attachments: ConversationAttachmentDTO[];
  references: ConversationReferenceDTO[];
}

/** Não lidas do destinatário atual; zerado para outros leitores internos. */
export interface ConversationUnreadDTO {
  count: number;
  hasUnread: boolean;
  lastUnreadAt: string | null;
}

/** Recibo de entrega/leitura de uma Mensagem do ator para o lado oposto. */
export interface ConversationReceiptDTO {
  messageId: string;
  deliveredAt: string | null;
  readAt: string | null;
}

/** Estado canônico da resposta e da solicitação. */
export interface ConversationStateDTO {
  responseLocked: boolean;
  awaitingResponsible: boolean;
  isTerminal: boolean;
}

/** Página do histórico; `items` vem em ordem cronológica ascendente. */
export interface ConversationResponseDTO {
  protocol: string;
  state: ConversationStateDTO;
  items: ConversationMessageDTO[];
  referenceCatalog: ConversationReferenceDTO[];
  unread: ConversationUnreadDTO;
  receipts: ConversationReceiptDTO[];
  nextCursor: string | null;
  /** Cursor da Mensagem mais nova; use em `GET ...?after=` no polling. */
  pollCursor: string | null;
}

/** Confirmação da leitura: não lidas restantes após o checkpoint. */
export interface ConversationReadResponseDTO {
  unread: ConversationUnreadDTO;
}

/** Confirmação da liberação/bloqueio com o estado vigente. */
export interface ConversationStateResponseDTO {
  protocol: string;
  state: ConversationStateDTO;
}
