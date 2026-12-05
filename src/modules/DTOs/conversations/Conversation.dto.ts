export type ConversationAuthorKind = "responsible" | "requester" | "system";

/** Autor exibido ao Solicitante: identidade mínima, sem e-mail ou Perfil. */
export interface ConversationAuthorDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  kind: ConversationAuthorKind;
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
  nextCursor: string | null;
}

/** Confirmação da liberação/bloqueio com o estado vigente. */
export interface ConversationStateResponseDTO {
  protocol: string;
  state: ConversationStateDTO;
}
