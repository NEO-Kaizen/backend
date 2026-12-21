import type { Knex } from "knex";
import db from "../../database/conection.ts";
import type { NamedPermissionActor } from "../../shared/access/permissionActor.ts";
import {
  custodyFor,
  denyRequestAccess,
  hasAnyResponsibleCustody,
  isRequesterOwner,
  type PermissionActor,
} from "../../shared/access/requestAccess.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import {
  ANONYMOUS_AUTHOR_ID,
  assertPublicIdentity,
  PUBLIC_IDENTITY_ERROR,
} from "../../shared/access/publicIdentity.ts";
import {
  assertConversationAttachments,
  MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE,
  MAX_CONVERSATION_MESSAGE_BYTES,
} from "../../shared/attachments/attachmentRules.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { CommittedNotification } from "../../shared/notifications/emitNotification.ts";
import {
  emitConversationMessageNotification,
  emitConversationResponseNotification,
} from "../../shared/notifications/conversationNotification.ts";
import { publishCommittedNotifications } from "../../shared/notifications/notificationEmitter.ts";
import { removeFiles, saveFiles, type SavedAttachment } from "../../shared/storage/fileStorage.ts";
import { conversationAttachmentDownloadUrl } from "../../shared/utils/attachmentUrl.ts";
import { normalizeIsoDate } from "../../shared/utils/date.ts";
import type {
  ConversationAttachmentDTO,
  ConversationMessageDTO,
  ConversationReadResponseDTO,
  ConversationReceiptDTO,
  ConversationReferenceDTO,
  ConversationReferenceInput,
  ConversationResponseDTO,
  ConversationStateDTO,
  ConversationStateResponseDTO,
  ConversationUnreadDTO,
} from "../DTOs/conversations/Conversation.dto.ts";
import {
  assertRequestAttachmentCapacity,
  insertConversationAttachments,
  listConversationAttachments,
  markConversationMessageAttachmentsRemoved,
  removeConversationAttachments,
} from "../attachments/attachments.repository.ts";
import { findPendingItemsByRequestId } from "../pendingItems/pendingItems.repository.ts";
import { markConversationNotificationsRead } from "../notifications/notifications.repository.ts";
import { getCachedSolicitationMode } from "../portalConfig/portalConfig.cache.ts";
import {
  findAttachmentsByRequestId,
  findInternalRequestByProtocol,
  lockRequestForWrite,
} from "../requests/requests.repository.ts";
import { findActiveAdminUserIds, findUserIdByEmail } from "../users/users.repository.ts";
import * as repository from "./conversations.repository.ts";
import { publishConversationEvent } from "./conversations.events.ts";
import {
  assertReferencesInCatalog,
  buildReferenceCatalog,
  normalizeConversationReferences,
  resolveConversationReferences,
} from "./conversations.references.ts";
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
/** Só os anexos da Conversa persistem o hash do snapshot de Auditoria. */
const CONVERSATION_FILE_OPTIONS = { hashContent: true } as const;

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

interface ConversationParticipant {
  readonly role: "requester" | "responsible";
  readonly counterpartKind: "requester" | "responsible";
}

/**
 * Participante autenticado que tem estado de leitura e recibo: o Solicitante
 * ou o Responsável corrente. Outros leitores internos (`conversation:read` em
 * `all`) leem, mas não geram checkpoint nem confirmação.
 */
function conversationParticipant(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
): ConversationParticipant | null {
  if (isRequester(actor, context)) {
    return { role: "requester", counterpartKind: "responsible" };
  }

  if (responsavelFaseAtiva(context) === actor.id) {
    return { role: "responsible", counterpartKind: "requester" };
  }

  return null;
}

/**
 * Papel exibido no evento efêmero de “digitando”. Só o Solicitante e o
 * Responsável corrente compõem; outros leitores internos não têm indicador.
 */
export function conversationTypingKind(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
): "requester" | "responsible" | null {
  return conversationParticipant(context, actor)?.role ?? null;
}

/**
 * Conta do Solicitante para Notificação/recibo. Linhas legadas podem ter só o
 * e-mail; nesse caso a conta é resolvida pelo e-mail, como na Posse. Sem conta
 * (anônimo), não há destinatário in-app.
 */
async function requesterNotificationUserId(
  context: repository.ConversationContextRow,
  source: repository.ConversationDbSource,
): Promise<number | null> {
  if (context.requester_user_id !== null) return context.requester_user_id;
  if (context.requester_email === null) return null;
  return findUserIdByEmail(source, context.requester_email);
}

async function currentCounterpartUserId(
  context: repository.ConversationContextRow,
  participant: ConversationParticipant,
  source: repository.ConversationDbSource,
): Promise<number | null> {
  return participant.role === "requester"
    ? responsavelFaseAtiva(context)
    : requesterNotificationUserId(context, source);
}

function toUnread(unread: repository.ConversationUnreadRow | null): ConversationUnreadDTO {
  const count = unread?.count ?? 0;
  return {
    count,
    hasUnread: count > 0,
    lastUnreadAt: normalizeIsoDate(unread?.last_unread_at ?? null),
  };
}

function toReceipt(row: repository.ConversationReceiptRow): ConversationReceiptDTO {
  return {
    messageId: String(row.message_id),
    deliveredAt: normalizeIsoDate(row.delivered_at),
    readAt: normalizeIsoDate(row.read_at),
  };
}

/**
 * Audiência da Mensagem: a do Responsável vai ao Solicitante autenticado; a do
 * Solicitante vai ao Responsável corrente e, sem ele, aos Administradores
 * ativos. O emissor remove o ator e o anônimo não recebe in-app.
 */
async function messageNotificationRecipients(
  context: repository.ConversationContextRow,
  authorKind: "requester" | "responsible",
  trx: Knex.Transaction,
  resolvedRequesterUserId?: number | null,
): Promise<number[]> {
  if (authorKind === "requester") {
    const responsibleUserId = responsavelFaseAtiva(context);
    // Defesa para estados futuros: hoje `assertConversationActive` responde
    // 409 antes da designação, então o fallback de Administradores não é
    // alcançável por HTTP. O branch mantém o critério da #251.
    return responsibleUserId !== null ? [responsibleUserId] : await findActiveAdminUserIds(trx);
  }

  const requesterUserId =
    resolvedRequesterUserId === undefined
      ? await requesterNotificationUserId(context, trx)
      : resolvedRequesterUserId;
  return requesterUserId !== null ? [requesterUserId] : [];
}

async function conversationUnread(
  context: repository.ConversationContextRow,
  participant: ConversationParticipant | null,
  userId: number,
  source: repository.ConversationDbSource = db,
): Promise<ConversationUnreadDTO> {
  if (participant === null) {
    return { count: 0, hasUnread: false, lastUnreadAt: null };
  }

  const readState = await repository.findConversationReadState(
    context.conversation_id,
    userId,
    source,
  );

  return toUnread(
    await repository.countUnreadMessages(
      context.conversation_id,
      userId,
      participant.counterpartKind,
      readState?.last_read_message_id ?? null,
      source,
    ),
  );
}

async function conversationReceipts(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
  participant: ConversationParticipant | null,
  messageIds: readonly string[],
  source: repository.ConversationDbSource = db,
): Promise<ConversationReceiptDTO[]> {
  if (participant === null) return [];

  const recipientUserId = await currentCounterpartUserId(context, participant, source);
  if (recipientUserId === null) return [];

  const rows = await repository.listConversationReceipts(
    context.conversation_id,
    actor.id,
    recipientUserId,
    messageIds,
    source,
  );

  return rows.map(toReceipt);
}

/**
 * Abre a Conversa para o destinatário atual: avança o checkpoint até a
 * Mensagem mais nova devolvida (sem regredir), grava entrega/leitura de todo o
 * intervalo até o checkpoint efetivo — inclusive Mensagens fora da página —,
 * marca as Notificações até o mesmo limite e devolve as não lidas já coerentes
 * com a leitura. Não audita.
 */
async function advanceConversationCheckpoint(
  context: repository.ConversationContextRow,
  participant: ConversationParticipant,
  actor: PermissionActor,
  newestMessageId: string,
): Promise<{
  unread: ConversationUnreadDTO;
  deliveredMessageIds: string[];
  readMessageIds: string[];
}> {
  return db.transaction(
    async (
      trx,
    ): Promise<{
      unread: ConversationUnreadDTO;
      deliveredMessageIds: string[];
      readMessageIds: string[];
    }> => {
      await repository.upsertConversationReadState(trx, {
        conversationId: context.conversation_id,
        userId: actor.id,
        lastReadMessageId: newestMessageId,
      });

      const readState = await repository.findConversationReadState(
        context.conversation_id,
        actor.id,
        trx,
      );

      let transitions: repository.ConversationReceiptTransitions = {
        deliveredMessageIds: [],
        readMessageIds: [],
      };

      if (readState) {
        transitions = await repository.markConversationMessagesDeliveredOrRead(trx, {
          conversationId: context.conversation_id,
          recipientUserId: actor.id,
          counterpartKind: participant.counterpartKind,
          lastMessageId: readState.last_read_message_id,
          markRead: true,
        });

        const checkpointAt = await repository.findConversationMessageCreatedAt(
          context.conversation_id,
          readState.last_read_message_id,
          trx,
        );
        if (checkpointAt) {
          await markConversationNotificationsRead(trx, actor.id, context.request_id, checkpointAt);
        }
      }

      return {
        unread: await conversationUnread(context, participant, actor.id, trx),
        deliveredMessageIds: transitions.deliveredMessageIds,
        readMessageIds: transitions.readMessageIds,
      };
    },
  );
}

/**
 * Leitura da Conversa, compartilhada com o download de anexos: `conversation:read`
 * sob a custódia do Responsável da fase ativa ou a posse de `request:track`.
 * Custódia `all` (Admin/Admin Root/Visualizador) lê qualquer conversa, mesmo
 * sem Responsável designado.
 */
export function canReadConversation(
  context: repository.ConversationContextRow,
  actor: PermissionActor,
): boolean {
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

export async function requireReadableConversation(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<repository.ConversationContextRow> {
  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:read sem solicitação");
  }

  if (!canReadConversation(context, actor)) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation:read sem custódia", [
      "conversation:read",
    ]);
  }

  return context;
}

function toAttachment(
  row: {
    attachment_id: string;
    file_name: string;
    content_type: string;
    size_bytes: string | number;
  },
  protocol: string,
): ConversationAttachmentDTO {
  return {
    id: row.attachment_id,
    fileName: row.file_name,
    mimeType: row.content_type,
    sizeBytes: Number(row.size_bytes),
    origin: "conversation",
    canDownload: true,
    downloadUrl: conversationAttachmentDownloadUrl(protocol, row.attachment_id),
  };
}

function toMessage(
  row: repository.ConversationMessageRow,
  attachments: readonly {
    attachment_id: string;
    conversation_message_id: string;
    file_name: string;
    content_type: string;
    size_bytes: string | number;
  }[],
  referenceRows: readonly repository.ConversationMessageReferenceRow[],
  referenceCatalog: readonly ConversationReferenceDTO[],
  protocol: string,
): ConversationMessageDTO {
  const createdAt = normalizeIsoDate(row.created_at);
  if (!createdAt) {
    throw new AppError("Data da Mensagem da Conversa inválida.", 500);
  }

  const deletedAt = normalizeIsoDate(row.deleted_at);
  const messageId = String(row.message_id);
  const storedReferences = referenceRows
    .filter((reference) => reference.message_id === messageId)
    .map((reference): ConversationReferenceInput => ({
      type: reference.reference_type,
      targetId: reference.target_id,
    }));

  return {
    id: messageId,
    content: deletedAt ? null : row.content,
    author: {
      id: row.author_user_id === null ? ANONYMOUS_AUTHOR_ID : String(row.author_user_id),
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
    // A Mensagem removida não expõe os anexos nem as Referências; ficam na Auditoria.
    attachments: deletedAt
      ? []
      : attachments
          .filter((attachment) => attachment.conversation_message_id === messageId)
          .map((attachment) => toAttachment(attachment, protocol)),
    references: deletedAt ? [] : resolveConversationReferences(storedReferences, referenceCatalog),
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

/**
 * Monta o catálogo de Referências da solicitação: campos do acompanhamento,
 * anexos e Pendências do ciclo corrente. Fonte única para leitura e validação.
 */
async function conversationReferenceCatalog(
  context: repository.ConversationContextRow,
  source: repository.ConversationDbSource = db,
): Promise<ConversationReferenceDTO[]> {
  // A mesma conexão da transação não executa queries concorrentes; a leitura
  // com `trx` revalida a solicitação que pode ter mudado antes do lock.
  const request = await findInternalRequestByProtocol(context.protocol, source);
  const attachments = await findAttachmentsByRequestId(context.request_id, source);
  const pendencies = await findPendingItemsByRequestId(context.request_id, source);
  if (!request) {
    throw new AppError("Solicitação não encontrada", 404, "request_not_found");
  }

  return buildReferenceCatalog({
    protocol: context.protocol,
    request,
    attachments,
    pendencies,
  });
}

/**
 * Publica os recibos que realmente transicionaram depois do commit. A entrega
 * vem antes da leitura para o remetente observar “entregue” e depois “lida”,
 * ainda que o GET que abre a Conversa registre as duas transições. O `PUT` de
 * leitura publica apenas leitura.
 */
function publishReceiptEvents(
  protocol: string,
  userId: number,
  transitions: repository.ConversationReceiptTransitions,
): void {
  const at = new Date().toISOString();

  if (transitions.deliveredMessageIds.length > 0) {
    publishConversationEvent({
      type: "message.delivered",
      protocol,
      messageIds: transitions.deliveredMessageIds,
      userId: String(userId),
      at,
    });
  }

  if (transitions.readMessageIds.length > 0) {
    publishConversationEvent({
      type: "message.read",
      protocol,
      messageIds: transitions.readMessageIds,
      userId: String(userId),
      at,
    });
  }
}

function publishReadEvents(protocol: string, userId: number, messageIds: readonly string[]): void {
  if (messageIds.length === 0) return;

  publishConversationEvent({
    type: "message.read",
    protocol,
    messageIds,
    userId: String(userId),
    at: new Date().toISOString(),
  });
}

function emptyUnread(): ConversationUnreadDTO {
  return { count: 0, hasUnread: false, lastUnreadAt: null };
}

/**
 * Projeta uma página/histórico para o participante autenticado ou para a porta
 * pública. O público (`actor` ausente) não tem checkpoint, recibo nem não
 * lidas: a leitura é pura e não cria estado persistente.
 */
async function buildConversationPage(
  context: repository.ConversationContextRow,
  query: ListConversationQuery,
  actor?: PermissionActor,
): Promise<ConversationResponseDTO> {
  const polling = query.after !== undefined;
  const rows =
    query.after !== undefined
      ? await repository.listConversationMessagesAfter(
          context.conversation_id,
          query.after,
          query.limit,
        )
      : await repository.listConversationMessages(
          context.conversation_id,
          query.cursor,
          query.limit,
        );

  const hasMore = rows.length > query.limit;
  const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
  const pageMessageIds = pageRows.map((row) => String(row.message_id));
  const participant = actor ? conversationParticipant(context, actor) : null;
  // No histórico a página vem do mais novo para o mais antigo; no polling ela
  // já vem em ordem cronológica.
  const newestPageMessage = polling ? pageRows[pageRows.length - 1] : pageRows[0];

  let checkpoint = {
    unread: emptyUnread(),
    deliveredMessageIds: [] as string[],
    readMessageIds: [] as string[],
  };
  if (actor && participant) {
    if (!polling && newestPageMessage !== undefined) {
      // Abrir a página mais recente avança o checkpoint até a Mensagem mais
      // nova devolvida; um cursor antigo não regride.
      checkpoint = await advanceConversationCheckpoint(
        context,
        participant,
        actor,
        String(newestPageMessage.message_id),
      );
    } else {
      checkpoint.unread = await conversationUnread(context, participant, actor.id);
    }
  }

  const [attachments, referenceRows, receipts, parallelCatalog] = await Promise.all([
    listConversationAttachments(pageRows.map((row) => row.message_id)),
    repository.listConversationMessageReferences(pageMessageIds),
    actor && participant
      ? conversationReceipts(context, actor, participant, pageMessageIds)
      : Promise.resolve([]),
    // A abertura carrega o catálogo junto das demais leituras. O polling de 2s
    // só recalcula quando a página nova trouxe Referências; sem elas, o cliente
    // reaproveita o catálogo da abertura.
    polling ? Promise.resolve(null) : conversationReferenceCatalog(context),
  ]);
  const referenceCatalog =
    parallelCatalog ??
    (referenceRows.length > 0 ? await conversationReferenceCatalog(context) : []);

  const orderedRows = polling ? pageRows : [...pageRows].reverse();
  const items = orderedRows.map((row) =>
    toMessage(row, attachments, referenceRows, referenceCatalog, context.protocol),
  );

  if (actor) {
    publishReceiptEvents(context.protocol, actor.id, checkpoint);
  }

  const oldest = pageRows[pageRows.length - 1];
  const newestMessageId = polling
    ? pageRows.length > 0
      ? String(pageRows[pageRows.length - 1]?.message_id)
      : (query.after ?? null)
    : await repository.findNewestConversationMessageId(context.conversation_id);

  return {
    protocol: context.protocol,
    state: {
      responseLocked: context.response_locked,
      awaitingResponsible: !hasDesignatedResponsible(context),
      isTerminal: context.status_is_terminal,
    },
    items,
    referenceCatalog,
    unread: checkpoint.unread,
    receipts,
    nextCursor:
      !polling && hasMore && oldest ? encodeConversationCursor(String(oldest.message_id)) : null,
    pollCursor: newestMessageId === null ? null : encodeConversationCursor(newestMessageId),
  };
}

export async function getConversation(
  protocol: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
  query: ListConversationQuery,
): Promise<ConversationResponseDTO> {
  const context = await requireReadableConversation(protocol, actor, ipAddress);
  return buildConversationPage(context, query, actor);
}

/**
 * Porta pública única da Conversa: modo, existência e prova de identidade.
 * Divergência e protocolo inexistente respondem o mesmo 401 do acompanhamento.
 */
async function requirePublicConversation(
  protocol: string,
  identity: { name: string; email: string } | null,
): Promise<{
  context: repository.ConversationContextRow;
  identity: { name: string; email: string };
}> {
  const mode = await getCachedSolicitationMode();
  if (mode !== "PUBLIC") {
    throw new AppError("Verificação indisponível no modo atual", 403);
  }

  const context = await repository.findConversationContext(protocol.trim());
  if (!context || !identity) {
    throw new AppError(PUBLIC_IDENTITY_ERROR, 401);
  }

  assertPublicIdentity(identity, context);
  return { context, identity };
}

/**
 * Leitura pública da Conversa com protocolo + nome + e-mail. Não cria
 * checkpoint, recibo nem Notificação.
 */
export async function getPublicConversation(
  protocol: string,
  identity: { name: string; email: string } | null,
  query: ListConversationQuery,
): Promise<ConversationResponseDTO> {
  const { context } = await requirePublicConversation(protocol, identity);
  return buildConversationPage(context, query);
}

/**
 * Registra a leitura da Conversa para o destinatário atual: checkpoint por
 * usuário, recibo de leitura das Mensagens do lado oposto e Notificações da
 * Conversa marcadas como lidas. Leitura não entra na Auditoria.
 */
export async function readConversation(
  protocol: string,
  lastMessageId: string,
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationReadResponseDTO> {
  const context = await requireReadableConversation(protocol, actor, ipAddress);
  const participant = conversationParticipant(context, actor);

  if (participant === null) {
    throw new AppError(
      "A leitura da Conversa só é registrada para o Solicitante ou o Responsável corrente.",
      403,
      "conversation_read_state_forbidden",
    );
  }

  await findMessageInConversation(context, lastMessageId);

  const result = await db.transaction(
    async (
      trx,
    ): Promise<{
      unread: ConversationUnreadDTO;
      transitions: repository.ConversationReceiptTransitions;
    }> => {
      await repository.upsertConversationReadState(trx, {
        conversationId: context.conversation_id,
        userId: actor.id,
        lastReadMessageId: lastMessageId,
      });

      const transitions = await repository.markConversationMessagesDeliveredOrRead(trx, {
        conversationId: context.conversation_id,
        recipientUserId: actor.id,
        counterpartKind: participant.counterpartKind,
        lastMessageId,
        markRead: true,
      });

      // Checkpoint antigo (retry/outra aba) não marca Notificação posterior: o
      // limite é o checkpoint efetivo, que nunca retrocede.
      const readState = await repository.findConversationReadState(
        context.conversation_id,
        actor.id,
        trx,
      );

      if (readState) {
        const checkpointAt = await repository.findConversationMessageCreatedAt(
          context.conversation_id,
          readState.last_read_message_id,
          trx,
        );
        if (checkpointAt) {
          await markConversationNotificationsRead(trx, actor.id, context.request_id, checkpointAt);
        }
      }

      return {
        unread: await conversationUnread(context, participant, actor.id, trx),
        transitions,
      };
    },
  );

  // O PUT é o ato explícito de leitura: publica só leitura, mesmo que o recibo
  // de entrega também tenha sido materializado para a Mensagem.
  publishReadEvents(context.protocol, actor.id, result.transitions.readMessageIds);

  return { unread: result.unread };
}

async function messageSnapshot(
  message: repository.ConversationMessageRow,
  source: Parameters<typeof listConversationAttachments>[1] = db,
): Promise<string> {
  const [attachments, references] = await Promise.all([
    listConversationAttachments([String(message.message_id)], source),
    repository.listConversationMessageReferences([String(message.message_id)], source),
  ]);

  return JSON.stringify({
    messageId: String(message.message_id),
    author: {
      id: message.author_user_id === null ? ANONYMOUS_AUTHOR_ID : String(message.author_user_id),
      kind: message.author_kind,
    },
    text: message.content,
    attachments: attachments.map((attachment) => ({
      id: attachment.attachment_id,
      fileName: attachment.file_name,
      mimeType: attachment.content_type,
      sizeBytes: Number(attachment.size_bytes),
      hash: attachment.content_hash,
    })),
    // Só a identidade da Referência; o valor do alvo não é congelado.
    references: references.map((reference) => ({
      type: reference.reference_type,
      targetId: reference.target_id,
    })),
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

interface ConversationMessageAuthor {
  readonly authorUserId: number | null;
  readonly authorKind: "requester" | "responsible";
  readonly email: string;
  readonly auditUserId: number | null;
  readonly changeOrigin: "requester" | "admin" | "internal";
  /** Revalida estado/custódia depois do lock da solicitação. */
  readonly revalidate: (context: repository.ConversationContextRow) => void;
}

/**
 * Persiste a Mensagem (bytes já salvos), anexos, Referências, Auditoria e
 * Notificação na mesma transação e publica os eventos depois do commit.
 */
async function persistConversationMessage(
  context: repository.ConversationContextRow,
  protocol: string,
  text: string,
  referenceInput: readonly ConversationReferenceInput[],
  saved: SavedAttachment[],
  author: ConversationMessageAuthor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  let committed = false;

  try {
    const created = await db.transaction(
      async (
        trx,
      ): Promise<{
        message: repository.ConversationMessageRow;
        notifications: CommittedNotification[];
      }> => {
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
        author.revalidate(reloaded);

        await assertRequestAttachmentCapacity(trx, reloaded.request_id, saved.length);

        const message = await repository.insertConversationMessage(trx, {
          conversationId: reloaded.conversation_id,
          authorUserId: author.authorUserId,
          authorKind: author.authorKind,
          content: text,
        });

        await insertConversationAttachments(trx, {
          requestId: reloaded.request_id,
          messageId: String(message.message_id),
          uploadedBy: author.email,
          attachments: saved,
        });

        if (referenceInput.length > 0) {
          assertReferencesInCatalog(
            referenceInput,
            await conversationReferenceCatalog(reloaded, trx),
          );
          await repository.insertConversationMessageReferences(
            trx,
            String(message.message_id),
            referenceInput,
          );
        }

        const auditId = await recordAudit(trx, {
          entityType: "conversation_message",
          entityId: String(message.message_id),
          actionType: "conversation_message.create",
          userId: author.auditUserId,
          previousValue: null,
          newValue: await messageSnapshot(message, trx),
          note: "Mensagem da Conversa criada",
          ipAddress,
          changeOrigin: author.changeOrigin,
          requestProtocol: reloaded.protocol,
        });

        // E-mail declarado pode pertencer a uma conta: resolva uma única vez
        // e reaproveite na audiência e na decisão do e-mail anônimo.
        const requesterNotificationId = await requesterNotificationUserId(reloaded, trx);
        const recipientUserIds = await messageNotificationRecipients(
          reloaded,
          author.authorKind,
          trx,
          requesterNotificationId,
        );
        const notifications = await emitConversationMessageNotification(trx, {
          auditId,
          eventType:
            author.authorKind === "requester"
              ? "conversation_message_from_requester"
              : "conversation_message_from_responsible",
          requestId: reloaded.request_id,
          requestPointer: { protocol: reloaded.protocol, title: reloaded.title },
          actor: {
            id: author.authorUserId,
            name: message.author_name,
            kind: author.authorKind,
          },
          recipientUserIds,
          anonymousRequesterEmail:
            author.authorKind === "responsible" && requesterNotificationId === null
              ? reloaded.requester_email
              : null,
        });

        return { message, notifications };
      },
    );

    committed = true;
    publishCommittedNotifications(created.notifications);

    const messageIds = [String(created.message.message_id)];
    const [attachments, referenceRows, referenceCatalog] = await Promise.all([
      listConversationAttachments(messageIds),
      repository.listConversationMessageReferences(messageIds),
      conversationReferenceCatalog(context),
    ]);
    const dto = toMessage(created.message, attachments, referenceRows, referenceCatalog, protocol);
    publishConversationEvent({ type: "message.created", protocol, message: dto });
    return dto;
  } catch (error) {
    if (!committed) await removeFiles(saved);
    throw error;
  }
}

export async function createConversationMessage(
  protocol: string,
  content: string | null,
  references: readonly ConversationReferenceInput[],
  files: Express.Multer.File[],
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const text = content?.trim() ?? "";
  const referenceInput = normalizeConversationReferences(references);

  if (text === "" && files.length === 0) {
    throw new AppError("A Mensagem não pode estar vazia.", 400, "conversation_message_empty");
  }

  assertConversationAttachments(files);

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

  // Falha cedo, antes de gravar bytes; a validação é repetida na transação.
  if (referenceInput.length > 0) {
    assertReferencesInCatalog(referenceInput, await conversationReferenceCatalog(context));
  }

  // Bytes só entram depois da validação; falha no banco remove o que foi salvo.
  const saved =
    files.length > 0 ? await saveFiles(files, undefined, [], CONVERSATION_FILE_OPTIONS) : [];
  const authorKind = isRequester(actor, context) ? "requester" : "responsible";

  return persistConversationMessage(
    context,
    protocol,
    text,
    referenceInput,
    saved,
    {
      authorUserId: actor.id,
      authorKind,
      email: actor.email,
      auditUserId: actor.id,
      changeOrigin: messageChangeOrigin(context, actor),
      revalidate: (reloaded) => assertMessageAllowed(reloaded, actor),
    },
    ipAddress,
  );
}

/**
 * Gate da resposta pública: terminal, designação e bloqueio são avaliados na
 * operação. O anônimo só envia como Solicitante e nunca recebe Notificação.
 */
function assertPublicMessageAllowed(context: repository.ConversationContextRow): void {
  if (context.status_is_terminal) {
    throw new AppError(TERMINAL_CONVERSATION_MESSAGE, 409, "conversation_read_only");
  }

  if (!hasDesignatedResponsible(context)) {
    throw new AppError(AWAITING_RESPONSIBLE_MESSAGE, 409, "conversation_awaiting_responsible");
  }

  if (context.response_locked) {
    throw new AppError(RESPONSE_LOCKED_MESSAGE, 409, "conversation_response_locked");
  }
}

/**
 * Resposta do Solicitante anônimo com protocolo + nome + e-mail. A Mensagem é
 * auditada como `requester`, com autor nulo; a identidade exibida vem do
 * snapshot da solicitação. Não cria checkpoint, recibo nem Notificação para o
 * próprio anônimo.
 */
export async function createPublicConversationMessage(
  protocol: string,
  content: string | null,
  references: readonly ConversationReferenceInput[],
  files: Express.Multer.File[],
  identity: { name: string; email: string } | null,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const text = content?.trim() ?? "";
  const referenceInput = normalizeConversationReferences(references);

  if (text === "" && files.length === 0) {
    throw new AppError("A Mensagem não pode estar vazia.", 400, "conversation_message_empty");
  }

  assertConversationAttachments(files);

  const { context, identity: provedIdentity } = await requirePublicConversation(protocol, identity);
  assertPublicMessageAllowed(context);

  if (referenceInput.length > 0) {
    assertReferencesInCatalog(referenceInput, await conversationReferenceCatalog(context));
  }

  const saved =
    files.length > 0 ? await saveFiles(files, undefined, [], CONVERSATION_FILE_OPTIONS) : [];

  return persistConversationMessage(
    context,
    protocol.trim(),
    text,
    referenceInput,
    saved,
    {
      authorUserId: null,
      authorKind: "requester",
      email: provedIdentity.email,
      auditUserId: null,
      changeOrigin: "requester",
      revalidate: assertPublicMessageAllowed,
    },
    ipAddress,
  );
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
  content: string | null | undefined,
  removeAttachmentIds: readonly string[],
  references: readonly ConversationReferenceInput[] | undefined,
  files: Express.Multer.File[],
  actor: PermissionActor,
  ipAddress: string | undefined,
): Promise<ConversationMessageDTO> {
  const contentProvided = content !== undefined && content !== null;
  const referenceInput =
    references === undefined ? undefined : normalizeConversationReferences(references);

  if (
    !contentProvided &&
    removeAttachmentIds.length === 0 &&
    files.length === 0 &&
    referenceInput === undefined
  ) {
    throw new AppError(
      "Informe o texto, os anexos a adicionar, os anexos a remover ou as Referências.",
      400,
      "conversation_message_empty_update",
    );
  }

  assertConversationAttachments(files);

  const context = await repository.findConversationContext(protocol);

  if (!context) {
    return denyRequestAccess(protocol, actor.id, ipAddress, "conversation sem solicitação");
  }

  const message = await findMessageInConversation(context, messageId);
  assertAuthorCanEditMessage(context, actor, message);

  if (referenceInput !== undefined && referenceInput.length > 0) {
    assertReferencesInCatalog(referenceInput, await conversationReferenceCatalog(context));
  }

  const saved =
    files.length > 0 ? await saveFiles(files, undefined, [], CONVERSATION_FILE_OPTIONS) : [];
  let committed = false;

  try {
    const updated = await db.transaction(
      async (trx): Promise<repository.ConversationMessageRow> => {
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

        const currentAttachments = await listConversationAttachments([messageId], trx);
        const activeIds = new Set(currentAttachments.map((attachment) => attachment.attachment_id));
        const uniqueRemoveIds = [...new Set(removeAttachmentIds)];

        if (uniqueRemoveIds.some((attachmentId) => !activeIds.has(attachmentId))) {
          throw new AppError(
            "Anexo inválido para esta Mensagem.",
            400,
            "conversation_attachment_not_found",
          );
        }

        const finalAttachmentCount =
          currentAttachments.length - uniqueRemoveIds.length + saved.length;
        if (finalAttachmentCount > MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE) {
          throw new AppError(
            `Uma Mensagem aceita no máximo ${MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE} anexos.`,
            400,
            "attachment_count_limit",
          );
        }

        const keptIds = new Set(
          currentAttachments
            .filter((attachment) => !uniqueRemoveIds.includes(attachment.attachment_id))
            .map((attachment) => attachment.attachment_id),
        );
        const keptBytes = currentAttachments
          .filter((attachment) => keptIds.has(attachment.attachment_id))
          .reduce((total, attachment) => total + Number(attachment.size_bytes), 0);
        const savedBytes = saved.reduce((total, attachment) => total + attachment.sizeBytes, 0);

        if (keptBytes + savedBytes > MAX_CONVERSATION_MESSAGE_BYTES) {
          throw new AppError(
            "O total de anexos de uma Mensagem deve ser de no máximo 50MB.",
            400,
            "attachment_message_size_limit",
          );
        }

        const text = contentProvided ? (content ?? "").trim() : current.content;

        if (text === "" && finalAttachmentCount === 0) {
          throw new AppError("A Mensagem não pode estar vazia.", 400, "conversation_message_empty");
        }

        await assertRequestAttachmentCapacity(
          trx,
          reloaded.request_id,
          saved.length - uniqueRemoveIds.length,
        );

        const previousSnapshot = await messageSnapshot(current, trx);

        await removeConversationAttachments(trx, {
          messageId,
          attachmentIds: uniqueRemoveIds,
        });

        await insertConversationAttachments(trx, {
          requestId: reloaded.request_id,
          messageId,
          uploadedBy: actor.email,
          attachments: saved,
        });

        if (referenceInput !== undefined) {
          assertReferencesInCatalog(
            referenceInput,
            await conversationReferenceCatalog(reloaded, trx),
          );
          await repository.replaceConversationMessageReferences(trx, messageId, referenceInput);
        }

        const edited = await repository.updateConversationMessageContent(trx, {
          messageId,
          content: text,
        });

        await recordAudit(trx, {
          entityType: "conversation_message",
          entityId: messageId,
          actionType: "conversation_message.edit",
          userId: actor.id,
          previousValue: previousSnapshot,
          newValue: await messageSnapshot(edited, trx),
          note: "Mensagem da Conversa editada pelo autor",
          ipAddress,
          changeOrigin: messageChangeOrigin(reloaded, actor),
          requestProtocol: reloaded.protocol,
        });

        return edited;
      },
    );

    committed = true;

    const messageIds = [String(updated.message_id)];
    const [attachments, referenceRows, referenceCatalog] = await Promise.all([
      listConversationAttachments(messageIds),
      repository.listConversationMessageReferences(messageIds),
      conversationReferenceCatalog(context),
    ]);
    const dto = toMessage(updated, attachments, referenceRows, referenceCatalog, protocol);
    publishConversationEvent({ type: "message.updated", protocol, message: dto });
    return dto;
  } catch (error) {
    if (!committed) await removeFiles(saved);
    throw error;
  }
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

    const previousSnapshot = await messageSnapshot(current, trx);

    const tombstone = await repository.softDeleteConversationMessage(trx, {
      messageId,
      actorUserId: actor.id,
      actorKind: isRequester(actor, reloaded) ? "requester" : "responsible",
    });

    // Os bytes e as linhas permanecem no armazenamento privado para a
    // Auditoria; a marca de remoção os tira da Conversa e do limite global.
    await markConversationMessageAttachmentsRemoved(trx, messageId);

    await recordAudit(trx, {
      entityType: "conversation_message",
      entityId: messageId,
      actionType:
        currentMode === "moderate"
          ? "conversation_message.moderate"
          : "conversation_message.delete",
      userId: actor.id,
      previousValue: previousSnapshot,
      newValue: null,
      note:
        currentMode === "moderate"
          ? "Mensagem da Conversa removida por moderação"
          : "Mensagem da Conversa excluída pelo autor",
      ipAddress,
      changeOrigin: messageChangeOrigin(reloaded, actor),
      requestProtocol: reloaded.protocol,
    });

    return tombstone;
  });

  // A decisão de dentro da transação é a que vale; o pré-check só evita abrir
  // uma transação para um pedido já negado.
  const dto = toMessage(deleted, [], [], [], protocol);
  publishConversationEvent({ type: "message.deleted", protocol, message: dto });
  return dto;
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
  actor: NamedPermissionActor,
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

  const result = await db.transaction(
    async (
      trx,
    ): Promise<{
      state: ConversationStateDTO;
      notifications: CommittedNotification[];
      marker: repository.ConversationMessageRow | null;
    }> => {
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
        return { state: toState(reloaded), notifications: [], marker: null };
      }

      await repository.updateConversationResponseState(trx, {
        conversationId: reloaded.conversation_id,
        isUnlocked,
        actorUserId: actor.id,
      });

      // Marcador de sistema na timeline, com o ator e o momento do evento. Ele
      // não emite conversation_message.create; a Auditoria registra o gate.
      const marker = await repository.insertConversationMessage(trx, {
        conversationId: reloaded.conversation_id,
        authorUserId: actor.id,
        authorKind: "system",
        content: isUnlocked ? "Resposta liberada" : "Resposta bloqueada",
      });

      const auditId = await recordAudit(trx, {
        entityType: "conversation",
        entityId: String(reloaded.conversation_id),
        actionType: isUnlocked ? "conversation.unlock" : "conversation.lock",
        userId: actor.id,
        previousValue: JSON.stringify({ responseLocked: previousLocked }),
        newValue: JSON.stringify({ responseLocked: !previousLocked }),
        note: isUnlocked ? "Resposta da Conversa liberada" : "Resposta da Conversa bloqueada",
        ipAddress,
        changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
        requestProtocol: reloaded.protocol,
      });

      const requesterUserId = await requesterNotificationUserId(reloaded, trx);
      const notifications = await emitConversationResponseNotification(trx, {
        auditId,
        requestId: reloaded.request_id,
        requestPointer: { protocol: reloaded.protocol, title: reloaded.title },
        actor: { id: actor.id, name: actor.name, kind: "responsible" },
        recipientUserIds: requesterUserId !== null ? [requesterUserId] : [],
        unlocked: isUnlocked,
      });

      return { state: toState(reloaded, !isUnlocked), notifications, marker };
    },
  );

  publishCommittedNotifications(result.notifications);

  if (result.marker) {
    publishConversationEvent({
      type: isUnlocked ? "response.unlocked" : "response.locked",
      protocol: context.protocol,
      state: result.state,
      message: toMessage(result.marker, [], [], [], context.protocol),
    });
  }

  return { protocol: context.protocol, state: result.state };
}
