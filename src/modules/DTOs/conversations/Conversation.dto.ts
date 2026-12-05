export type ConversationAuthorKind = "responsible" | "requester" | "system";

/** Autor exibido ao Solicitante: identidade mínima, sem e-mail ou Perfil. */
export interface ConversationAuthorDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  kind: ConversationAuthorKind;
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
