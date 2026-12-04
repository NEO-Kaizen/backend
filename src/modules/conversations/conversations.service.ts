import db from "../../database/conection.ts";
import {
  custodyFor,
  denyRequestAccess,
  hasAnyResponsibleCustody,
  isRequesterOwner,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { normalizeIsoDate } from "../../shared/utils/date.ts";
import { lockRequestForWrite } from "../requests/requests.repository.ts";
import type {
  ConversationAuthorKind,
  ConversationMessageDTO,
  ConversationResponseDTO,
} from "../DTOs/conversations/Conversation.dto.ts";
import * as repository from "./conversations.repository.ts";
import { encodeConversationCursor, type ListConversationQuery } from "./conversations.schema.ts";

const AWAITING_RESPONSIBLE_MESSAGE =
  "A Conversa aguarda a designação do Responsável para receber Mensagens.";
const TERMINAL_CONVERSATION_MESSAGE =
  "A Conversa está somente leitura porque a solicitação foi encerrada.";

function responsibleUserIds(context: repository.ConversationContextRow): Array<number | null> {
  return [context.responsible_user_id, context.mapping_assignee_user_id];
}

function hasDesignatedResponsible(context: repository.ConversationContextRow): boolean {
  return responsibleUserIds(context).some(
    (value) => typeof value === "number" && Number.isInteger(value) && value > 0,
  );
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
 */
function canRead(context: repository.ConversationContextRow, actor: PermissionActor): boolean {
  if (hasAnyResponsibleCustody(actor, "conversation:read", responsibleUserIds(context))) {
    return true;
  }

  return custodyFor(actor, "request:track") === "own" && isRequester(actor, context);
}

function canWrite(context: repository.ConversationContextRow, actor: PermissionActor): boolean {
  return hasAnyResponsibleCustody(actor, "conversation:write", responsibleUserIds(context));
}

/**
 * Valida os pré-requisitos de escrita dentro da transação: custódia,
 * designação do Responsável e solicitação não terminal. Lança 404 para
 * ausência de custódia (anti-enumeração) e 409 para designação/terminal.
 */
function assertWritable(context: repository.ConversationContextRow, actor: PermissionActor): void {
  if (!canWrite(context, actor)) {
    throw new AppError("Solicitação não encontrada", 404, "request_not_found");
  }
  if (!hasDesignatedResponsible(context)) {
    throw new AppError(AWAITING_RESPONSIBLE_MESSAGE, 409, "conversation_awaiting_responsible");
  }
  if (context.status_is_terminal) {
    throw new AppError(TERMINAL_CONVERSATION_MESSAGE, 409, "conversation_read_only");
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

function authorKindFor(
  context: repository.ConversationContextRow,
  authorUserId: number,
): ConversationAuthorKind {
  return context.requester_user_id === authorUserId ? "requester" : "responsible";
}

function toMessage(
  context: repository.ConversationContextRow,
  row: repository.ConversationMessageRow,
): ConversationMessageDTO {
  const createdAt = normalizeIsoDate(row.created_at);
  if (!createdAt) {
    throw new AppError("Data da Mensagem da Conversa inválida.", 500);
  }

  return {
    id: String(row.message_id),
    content: row.content,
    author: {
      id: String(row.author_user_id),
      name: row.author_name,
      avatarUrl: row.author_avatar_url,
      kind: authorKindFor(context, row.author_user_id),
    },
    createdAt,
  };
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
  const items = [...pageRows].reverse().map((row) => toMessage(context, row));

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

function messageSnapshot(
  message: repository.ConversationMessageRow,
  actor: PermissionActor,
): string {
  return JSON.stringify({
    messageId: String(message.message_id),
    author: { id: String(actor.id), kind: "responsible" },
    text: message.content,
    attachments: [],
    references: [],
  });
}

export async function createResponsibleMessage(
  protocol: string,
  content: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:write sem solicitação");
  }

  if (!canWrite(context, actor)) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:write sem custódia", [
      "conversation:write",
    ]);
  }

  assertWritable(context, actor);

  const created = await db.transaction(async (trx): Promise<repository.ConversationMessageRow> => {
    const locked = await lockRequestForWrite(trx, context.request_id);
    if (!locked) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    const reloaded = await repository.findConversationContext(protocol, trx);
    if (!reloaded) {
      throw new AppError("Solicitação não encontrada", 404, "request_not_found");
    }

    // Revalida dentro da transação: designação, custódia e Status podem ter
    // mudado entre a leitura e o lock da linha.
    assertWritable(reloaded, actor);

    const message = await repository.insertConversationMessage(trx, {
      conversationId: reloaded.conversation_id,
      authorUserId: actor.id,
      content,
    });

    await recordAudit(trx, {
      entityType: "conversation_message",
      entityId: String(message.message_id),
      actionType: "conversation_message.create",
      userId: actor.id,
      previousValue: null,
      newValue: messageSnapshot(message, actor),
      note: "Mensagem da Conversa criada",
      ipAddress,
      changeOrigin: "internal",
    });

    return message;
  });

  return toMessage(context, created);
}
