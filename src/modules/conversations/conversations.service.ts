import db from "../../database/conection.ts";
import {
  custodyFor,
  denyRequestAccess,
  hasAnyResponsibleCustody,
  isRequesterOwner,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { normalizeIsoDate } from "../../shared/utils/date.ts";
import { lockRequestForWrite } from "../requests/requests.repository.ts";
import type {
  ConversationMessageDTO,
  ConversationResponseDTO,
  ConversationStateDTO,
  ConversationStateResponseDTO,
} from "../DTOs/conversations/Conversation.dto.ts";
import * as repository from "./conversations.repository.ts";
import { encodeConversationCursor, type ListConversationQuery } from "./conversations.schema.ts";

const AWAITING_RESPONSIBLE_MESSAGE =
  "A Conversa aguarda a designação do Responsável para receber Mensagens.";
const TERMINAL_CONVERSATION_MESSAGE =
  "A Conversa está somente leitura porque a solicitação foi encerrada.";
const RESPONSE_LOCKED_MESSAGE =
  "A resposta da Conversa está bloqueada pelo Responsável da fase ativa.";
const MESSAGE_EDIT_WINDOW_EXPIRED =
  "A Mensagem só pode ser editada ou excluída pelo autor em até 15 minutos após o envio.";
const MESSAGE_DELETED = "A Mensagem da Conversa foi removida.";
const MESSAGE_NOT_FOUND = "Mensagem da Conversa não encontrada.";

/**
 * Identificador do usuário do Responsável da fase ativa.
 *
 * Regras (docs/rules/conversations.md § Estados):
 * - Triagem durante a triagem: `requests.professional_id` → `details_professional.user_id`.
 * - Mapeamento durante o mapeamento/atendimento: `requests.mapping_professional_id` corrente.
 * - Se o mapeamento não tiver responsável próprio, o de triagem continua.
 */
function responsavelFaseAtiva(context: repository.ConversationContextRow): number | null {
  // O designado do mapeamento corrente (se houver) prevalece sobre o da triagem.
  // O `CURRENT_MAPPING_ASSIGNEE_JOIN` já resolve null quando não há mapeamento
  // aberto, caindo de volta no responsável da triagem.
  return context.mapping_assignee_user_id ?? context.responsible_user_id;
}

function hasDesignatedResponsible(context: repository.ConversationContextRow): boolean {
  const id = responsavelFaseAtiva(context);
  return typeof id === "number" && Number.isInteger(id) && id > 0;
}

function isRequester(actor: PermissionActor, context: repository.ConversationContextRow): boolean {
  return isRequesterOwner(actor, {
    requesterUserId: context.requester_user_id,
    requesterEmail: context.requester_email,
  });
}

/**
 * Leitura: `conversation:read` sob a custódia do Responsável da fase ativa ou,
 * para o Solicitante autenticado, a posse de `request:track`.
 *
 * Custódia `all` (Admin/Admin Root/Visualizador) lê qualquer conversa, mesmo
 * sem Responsável designado.
 */
function canRead(context: repository.ConversationContextRow, actor: PermissionActor): boolean {
  if (custodyFor(actor, "conversation:read") === "all") {
    return true;
  }

  const responsavelId = responsavelFaseAtiva(context);
  if (
    responsavelId !== null &&
    hasAnyResponsibleCustody(actor, "conversation:read", [responsavelId])
  ) {
    return true;
  }

  return custodyFor(actor, "request:track") === "own" && isRequester(actor, context);
}

function canWrite(context: repository.ConversationContextRow, actor: PermissionActor): boolean {
  const responsavelId = responsavelFaseAtiva(context);
  if (responsavelId === null) {
    return false;
  }
  return hasAnyResponsibleCustody(actor, "conversation:write", [responsavelId]);
}

/**
 * Moderação é a exceção de escrita no Status terminal: o Responsável corrente
 * remove qualquer Mensagem, inclusive fora da janela do autor. O Administrador
 * com `conversation:write` em `all` mantém o override mesmo sem designação.
 */
function canModerate(context: repository.ConversationContextRow, actor: PermissionActor): boolean {
  if (custodyFor(actor, "conversation:write") === "all") {
    return true;
  }
  return hasDesignatedResponsible(context) && canWrite(context, actor);
}

/**
 * O Solicitante autenticado responde pela posse de `conversation:reply`, que
 * exige `request:track`. A chave não vence o bloqueio: o estado é avaliado na
 * operação.
 */
function canReply(context: repository.ConversationContextRow, actor: PermissionActor): boolean {
  return (
    isRequester(actor, context) &&
    custodyFor(actor, "conversation:reply") === "own" &&
    custodyFor(actor, "request:track") === "own"
  );
}

/**
 * Valida o envio dentro da transação: Status terminal, designação do
 * Responsável, custódia de escrita e o gate da resposta do Solicitante.
 * Lança 404 para ausência de custódia (anti-enumeração) e 409 para os estados.
 */
function assertConversationActive(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
  awaitingForReplier: boolean,
): void {
  if (context.status_is_terminal) {
    throw new AppError(TERMINAL_CONVERSATION_MESSAGE, 409, "conversation_read_only");
  }

  if (!hasDesignatedResponsible(context)) {
    // O Admin (`all`) tem a chave, mas não há Responsável para controlar; o
    // Solicitante dono também recebe o estado, não um 404.
    const awaiting =
      custodyFor(actor, "conversation:write") === "all" ||
      (awaitingForReplier && canReply(context, actor));
    if (awaiting) {
      throw new AppError(AWAITING_RESPONSIBLE_MESSAGE, 409, "conversation_awaiting_responsible");
    }
    throw new AppError("Solicitação não encontrada", 404, "request_not_found");
  }
}

/**
 * Valida o envio: solicitação ativa/designada, custódia de escrita e o gate da
 * resposta do Solicitante. Lança 404 para ausência de custódia (anti-enumeração)
 * e 409 para os estados.
 */
function assertMessageAllowed(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
): void {
  assertConversationActive(context, actor, true);

  // Responsável da fase ativa e Admin/Admin Root com `all` escrevem mesmo com
  // a resposta bloqueada.
  if (canWrite(context, actor)) {
    return;
  }

  if (canReply(context, actor)) {
    if (context.response_locked) {
      throw new AppError(RESPONSE_LOCKED_MESSAGE, 409, "conversation_response_locked");
    }
    return;
  }

  throw new AppError("Solicitação não encontrada", 404, "request_not_found");
}

/**
 * Valida o controle da resposta: solicitação ativa, Responsável designado e
 * custódia de `conversation:write` sobre ele.
 */
function assertCanControlResponse(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
): void {
  assertConversationActive(context, actor, false);

  if (!canWrite(context, actor)) {
    throw new AppError("Solicitação não encontrada", 404, "request_not_found");
  }
}

async function requireReadableConversation(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<repository.ConversationContextRow> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:read sem solicitação");
  }

  if (!canRead(context, actor)) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:read sem custódia", [
      "conversation:read",
    ]);
  }

  return context;
}

function toMessage(row: repository.ConversationMessageRow): ConversationMessageDTO {
  const createdAt = normalizeIsoDate(row.created_at);
  if (!createdAt) {
    throw new AppError("Data da Mensagem da Conversa inválida.", 500);
  }

  const deletedAt = normalizeIsoDate(row.deleted_at);

  return {
    id: String(row.message_id),
    content: deletedAt ? null : row.content,
    author: {
      id: String(row.author_user_id),
      name: row.author_name,
      avatarUrl: row.author_avatar_url,
      kind: row.author_kind,
    },
    createdAt,
    editedAt: normalizeIsoDate(row.edited_at),
    deletedAt,
    deletedBy:
      deletedAt && row.deleted_by_user_id !== null && row.deleted_by_kind !== null
        ? {
            id: String(row.deleted_by_user_id),
            name: row.deleted_by_name ?? "",
            avatarUrl: row.deleted_by_avatar_url,
            kind: row.deleted_by_kind,
          }
        : null,
  };
}

/**
 * Marcadores de sistema pertencem à própria Conversa e não são Mensagens:
 * não podem ser editados, excluídos nem moderados (#248 usa esta guarda).
 */
export function assertConversationMessageMutable(
  message: Pick<repository.ConversationMessageRow, "author_kind">,
): void {
  if (message.author_kind === "system") {
    throw new AppError(
      "Marcador de sistema da Conversa não pode ser editado ou removido.",
      409,
      "conversation_message_system_read_only",
    );
  }
}

export async function getConversation(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
  query: ListConversationQuery,
): Promise<ConversationResponseDTO> {
  const context = await requireReadableConversation(protocol, actor, ipAddress);
  const rows = await repository.listConversationMessages(
    context.conversation_id,
    query.cursor,
    query.limit,
  );

  const hasMore = rows.length > query.limit;
  const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
  const oldest = pageRows[pageRows.length - 1];
  // A consulta vem do mais novo para o mais antigo; a Conversa é exibida em
  // ordem cronológica crescente.
  const items = [...pageRows].reverse().map((row) => toMessage(row));

  return {
    protocol: context.protocol,
    state: {
      responseLocked: context.response_locked,
      awaitingResponsible: !hasDesignatedResponsible(context),
      isTerminal: context.status_is_terminal,
    },
    items,
    nextCursor: hasMore && oldest ? encodeConversationCursor(String(oldest.message_id)) : null,
  };
}

function messageSnapshot(message: repository.ConversationMessageRow): string {
  // `attachments`/`references` são o ponto de extensão dos tickets #249/#250;
  // até lá o snapshot audita o texto e mantém os arrays vazios.
  return JSON.stringify({
    messageId: String(message.message_id),
    author: { id: String(message.author_user_id), kind: message.author_kind },
    text: message.content,
    attachments: [],
    references: [],
  });
}

function messageChangeOrigin(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
): "requester" | "admin" | "internal" {
  if (isRequester(actor, context)) {
    return "requester";
  }
  return hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal";
}

export async function createConversationMessage(
  protocol: string,
  content: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation sem solicitação");
  }

  const writeVinculo = custodyFor(actor, "conversation:write");
  const replier = canReply(context, actor);

  // Sem `conversation:write`, só o Solicitante com `conversation:reply` em
  // `own` pode chegar ao envio. Qualquer outro ator recebe 404 uniforme.
  if (!canWrite(context, actor) && !replier) {
    // O Admin (`all`) tem a chave, mas antes da designação não há Responsável.
    if (writeVinculo === "all" && !hasDesignatedResponsible(context)) {
      throw new AppError(AWAITING_RESPONSIBLE_MESSAGE, 409, "conversation_awaiting_responsible");
    }
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation sem custódia", [
      "conversation:write",
    ]);
  }

  assertMessageAllowed(context, actor);

  const created = await db.transaction(async (trx): Promise<repository.ConversationMessageRow> => {
    const locked = await lockRequestForWrite(trx, context.request_id);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const reloaded = await repository.findConversationContext(protocol, trx);
    if (!reloaded) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    // Revalida dentro da transação: designação, custódia, Status e o gate da
    // resposta podem ter mudado entre a leitura e o lock da linha.
    assertMessageAllowed(reloaded, actor);

    const authorKind = isRequester(actor, reloaded) ? "requester" : "responsible";

    const message = await repository.insertConversationMessage(trx, {
      conversationId: reloaded.conversation_id,
      authorUserId: actor.id,
      authorKind,
      content,
    });

    await recordAudit(trx, {
      entityType: "conversation_message",
      entityId: String(message.message_id),
      actionType: "conversation_message.create",
      userId: actor.id,
      previousValue: null,
      newValue: messageSnapshot(message),
      note: "Mensagem da Conversa criada",
      ipAddress,
      changeOrigin:
        authorKind === "requester"
          ? "requester"
          : hasAdministrativeAuditOrigin(actor.permissions)
            ? "admin"
            : "internal",
    });

    return message;
  });

  return toMessage(created);
}

async function findMessageInConversation(
  context: repository.ConversationContextRow,
  messageId: string,
  source?: Parameters<typeof repository.findConversationMessage>[1],
): Promise<repository.ConversationMessageRow> {
  const message = await repository.findConversationMessage(messageId, source);
  if (!message || message.conversation_id !== context.conversation_id) {
    throw new AppError(MESSAGE_NOT_FOUND, 404, "conversation_message_not_found");
  }
  return message;
}

function isMessageEditWindowOpen(message: repository.ConversationMessageRow): boolean {
  return message.edit_window_open;
}

function assertMessageEditWindow(message: repository.ConversationMessageRow): void {
  if (!isMessageEditWindowOpen(message)) {
    throw new AppError(
      MESSAGE_EDIT_WINDOW_EXPIRED,
      409,
      "conversation_message_edit_window_expired",
    );
  }
}

function messageNotFoundError(): AppError {
  return new AppError(MESSAGE_NOT_FOUND, 404, "conversation_message_not_found");
}

/**
 * Motivo pelo qual o autor não pode editar/excluir agora, ou `null` quando a
 * Conversa está ativa e o autor tem a custódia/posse da operação.
 */
function authorMutationBlock(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
  authorKind: repository.ConversationMessageRow["author_kind"],
): AppError | null {
  if (context.status_is_terminal) {
    return new AppError(TERMINAL_CONVERSATION_MESSAGE, 409, "conversation_read_only");
  }

  if (!hasDesignatedResponsible(context)) {
    if (
      custodyFor(actor, "conversation:write") === "all" ||
      (authorKind === "requester" && canReply(context, actor))
    ) {
      return new AppError(AWAITING_RESPONSIBLE_MESSAGE, 409, "conversation_awaiting_responsible");
    }
    return messageNotFoundError();
  }

  if (authorKind === "requester") {
    if (!canReply(context, actor)) {
      return messageNotFoundError();
    }
    return context.response_locked
      ? new AppError(RESPONSE_LOCKED_MESSAGE, 409, "conversation_response_locked")
      : null;
  }

  return canWrite(context, actor) ? null : messageNotFoundError();
}

/**
 * Edição é regra do autor: só ele altera o texto, dentro da janela e com a
 * Conversa ativa. O bloqueio da resposta impede o Solicitante; o terminal
 * também impede o autor, mas não a moderação por exclusão.
 */
function assertAuthorCanEditMessage(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
  message: repository.ConversationMessageRow,
): void {
  if (message.author_user_id !== actor.id) {
    throw messageNotFoundError();
  }

  const blocked = authorMutationBlock(context, actor, message.author_kind);
  if (blocked) {
    throw blocked;
  }

  assertConversationMessageMutable(message);

  if (message.deleted_at !== null) {
    throw new AppError(MESSAGE_DELETED, 409, "conversation_message_deleted");
  }

  assertMessageEditWindow(message);
}

type MessageDeletionMode = "delete" | "moderate";

/**
 * Decide entre a exclusão do autor (janela + Conversa ativa) e a moderação
 * (Responsável/Administrador, sem janela e inclusive no terminal). O autor
 * tem prioridade; quando a janela fecha, ele só consegue remover como
 * moderador, se tiver `conversation:write`.
 */
function resolveMessageDeletionMode(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
  message: repository.ConversationMessageRow,
): MessageDeletionMode {
  const isAuthor = message.author_user_id === actor.id;
  const isModerator = canModerate(context, actor);

  // Autoria ou custódia antes de revelar o estado da Mensagem: ator sem
  // vínculo recebe sempre 404, inclusive para marcador ou Mensagem removida.
  if (!isAuthor && !isModerator) {
    throw messageNotFoundError();
  }

  assertConversationMessageMutable(message);

  if (message.deleted_at !== null) {
    throw new AppError(MESSAGE_DELETED, 409, "conversation_message_deleted");
  }

  if (!isAuthor) {
    return "moderate";
  }

  const blocked = authorMutationBlock(context, actor, message.author_kind);

  if (!blocked && isMessageEditWindowOpen(message)) {
    return "delete";
  }

  if (isModerator) {
    return "moderate";
  }

  if (blocked) {
    throw blocked;
  }

  throw new AppError(MESSAGE_EDIT_WINDOW_EXPIRED, 409, "conversation_message_edit_window_expired");
}

export async function updateConversationMessage(
  protocol: string,
  messageId: string,
  content: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation sem solicitação");
  }

  const message = await findMessageInConversation(context, messageId);
  assertAuthorCanEditMessage(context, actor, message);

  const updated = await db.transaction(async (trx): Promise<repository.ConversationMessageRow> => {
    const locked = await lockRequestForWrite(trx, context.request_id);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const reloaded = await repository.findConversationContext(protocol, trx);
    if (!reloaded) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    // Revalida dentro da transação: autoria, janela, Status e o gate da
    // resposta podem ter mudado entre a leitura e o lock da linha.
    const current = await findMessageInConversation(reloaded, messageId, trx);
    assertAuthorCanEditMessage(reloaded, actor, current);

    const edited = await repository.updateConversationMessageContent(trx, {
      messageId,
      content,
    });

    await recordAudit(trx, {
      entityType: "conversation_message",
      entityId: messageId,
      actionType: "conversation_message.edit",
      userId: actor.id,
      previousValue: messageSnapshot(current),
      newValue: messageSnapshot(edited),
      note: "Mensagem da Conversa editada pelo autor",
      ipAddress,
      changeOrigin: messageChangeOrigin(reloaded, actor),
    });

    return edited;
  });

  return toMessage(updated);
}

export async function deleteConversationMessage(
  protocol: string,
  messageId: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation sem solicitação");
  }

  const message = await findMessageInConversation(context, messageId);
  resolveMessageDeletionMode(context, actor, message);

  const deleted = await db.transaction(async (trx): Promise<repository.ConversationMessageRow> => {
    const locked = await lockRequestForWrite(trx, context.request_id);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const reloaded = await repository.findConversationContext(protocol, trx);
    if (!reloaded) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const current = await findMessageInConversation(reloaded, messageId, trx);
    const currentMode = resolveMessageDeletionMode(reloaded, actor, current);

    const tombstone = await repository.softDeleteConversationMessage(trx, {
      messageId,
      actorUserId: actor.id,
      actorKind: isRequester(actor, reloaded) ? "requester" : "responsible",
    });

    await recordAudit(trx, {
      entityType: "conversation_message",
      entityId: messageId,
      actionType:
        currentMode === "moderate"
          ? "conversation_message.moderate"
          : "conversation_message.delete",
      userId: actor.id,
      previousValue: messageSnapshot(current),
      newValue: null,
      note:
        currentMode === "moderate"
          ? "Mensagem da Conversa removida por moderação"
          : "Mensagem da Conversa excluída pelo autor",
      ipAddress,
      changeOrigin: messageChangeOrigin(reloaded, actor),
    });

    return tombstone;
  });

  // A decisão de dentro da transação é a que vale; o pré-check só evita abrir
  // uma transação para um pedido já negado.
  return toMessage(deleted);
}

function toState(
  context: repository.ConversationContextRow,
  responseLocked = context.response_locked,
): ConversationStateDTO {
  return {
    responseLocked,
    awaitingResponsible: !hasDesignatedResponsible(context),
    isTerminal: context.status_is_terminal,
  };
}

export async function updateConversationResponse(
  protocol: string,
  isUnlocked: boolean,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationStateResponseDTO> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation sem solicitação");
  }

  if (!custodyFor(actor, "conversation:write")) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:write sem custódia", [
      "conversation:write",
    ]);
  }

  if (!canWrite(context, actor)) {
    // O Admin (`all`) tem a chave, mas antes da designação não há Responsável
    // para controlar; os demais caem no 404 uniforme, inclusive no terminal.
    if (!hasDesignatedResponsible(context) && custodyFor(actor, "conversation:write") === "all") {
      throw new AppError(AWAITING_RESPONSIBLE_MESSAGE, 409, "conversation_awaiting_responsible");
    }
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:write sem custódia", [
      "conversation:write",
    ]);
  }

  assertCanControlResponse(context, actor);

  const state = await db.transaction(async (trx): Promise<ConversationStateDTO> => {
    const locked = await lockRequestForWrite(trx, context.request_id);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const reloaded = await repository.findConversationContext(protocol, trx);
    if (!reloaded) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    // Revalida dentro da transação: Status, designação e custódia podem ter
    // mudado entre a leitura e o lock da linha.
    assertCanControlResponse(reloaded, actor);

    const previousLocked = reloaded.response_locked;
    // Idempotente: repetir o estado atual não grava marcador nem evento.
    if (previousLocked === !isUnlocked) {
      return toState(reloaded);
    }

    await repository.updateConversationResponseState(trx, {
      conversationId: reloaded.conversation_id,
      isUnlocked,
      actorUserId: actor.id,
    });

    // Marcador de sistema na timeline, com o ator e o momento do evento. Ele
    // não emite conversation_message.create; a Auditoria registra o gate.
    await repository.insertConversationMessage(trx, {
      conversationId: reloaded.conversation_id,
      authorUserId: actor.id,
      authorKind: "system",
      content: isUnlocked ? "Resposta liberada" : "Resposta bloqueada",
    });

    await recordAudit(trx, {
      entityType: "conversation",
      entityId: String(reloaded.conversation_id),
      actionType: isUnlocked ? "conversation.unlock" : "conversation.lock",
      userId: actor.id,
      previousValue: JSON.stringify({ responseLocked: previousLocked }),
      newValue: JSON.stringify({ responseLocked: !previousLocked }),
      note: isUnlocked ? "Resposta da Conversa liberada" : "Resposta da Conversa bloqueada",
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });

    return toState(reloaded, !previousLocked);
  });

  return { protocol: context.protocol, state };
}
