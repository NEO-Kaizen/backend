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

  return {
    id: String(row.message_id),
    content: row.content,
    author: {
      id: String(row.author_user_id),
      name: row.author_name,
      avatarUrl: row.author_avatar_url,
      kind: row.author_kind,
    },
    createdAt,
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

function messageSnapshot(
  message: repository.ConversationMessageRow,
  actor: PermissionActor,
): string {
  return JSON.stringify({
    messageId: String(message.message_id),
    author: { id: String(actor.id), kind: message.author_kind },
    text: message.content,
    attachments: [],
    references: [],
  });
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
      newValue: messageSnapshot(message, actor),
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
