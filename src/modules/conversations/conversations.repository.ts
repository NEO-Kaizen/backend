import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { CURRENT_MAPPING_ASSIGNEE_JOIN } from "../../shared/access/currentMapping.ts";
import type {
  ConversationAuthorKind,
  ConversationReferenceInput,
} from "../DTOs/conversations/Conversation.dto.ts";

/**
 * Contexto de linha da Conversa: solicitação, Responsável da triagem, designado
 * do mapeamento corrente e cabeçalho da Conversa. A Conversa é 1:1, criada pelo
 * banco para toda solicitação.
 */
export interface ConversationContextRow {
  conversation_id: string;
  request_id: string;
  protocol: string;
  title: string;
  requester_user_id: number | null;
  requester_email: string | null;
  responsible_user_id: number | null;
  mapping_assignee_user_id: number | null;
  status_name: string | null;
  status_is_terminal: boolean;
  response_locked: boolean;
}

/** Mensagem com os dados mínimos de exibição do autor. */
export interface ConversationMessageRow {
  message_id: string;
  conversation_id: string;
  content: string;
  created_at: Date | string;
  edited_at: Date | string | null;
  deleted_at: Date | string | null;
  deleted_by_user_id: number | null;
  deleted_by_name: string | null;
  deleted_by_avatar_url: string | null;
  deleted_by_kind: ConversationAuthorKind | null;
  author_user_id: number;
  author_name: string;
  author_avatar_url: string | null;
  author_kind: ConversationAuthorKind;
  /** A janela do autor é avaliada no relógio do banco, na própria consulta. */
  edit_window_open: boolean;
}

export type ConversationDbSource = Knex | Knex.Transaction;

/** Checkpoint de leitura por participante autenticado da Conversa. */
export interface ConversationReadStateRow {
  last_read_message_id: string;
  read_at: Date | string;
}

/** Recibo de entrega/leitura de uma Mensagem para o destinatário atual. */
export interface ConversationReceiptRow {
  message_id: string;
  delivered_at: Date | string | null;
  read_at: Date | string | null;
}

export interface ConversationUnreadRow {
  count: number;
  last_unread_at: Date | string | null;
}

/** Referência persistida: só a identidade do alvo, sem nome ou valor. */
export interface ConversationMessageReferenceRow {
  message_id: string;
  reference_type: "field" | "attachment" | "pendency";
  target_id: string;
}

export async function findConversationContext(
  protocol: string,
  source: ConversationDbSource = db,
): Promise<ConversationContextRow | null> {
  const row = await source("requests")
    .join("statuses", "statuses.status_id", "requests.status_id")
    .join("requesters", "requesters.requester_id", "requests.requester_id")
    .leftJoin(
      "details_professional as triage_professional",
      "triage_professional.professional_id",
      "requests.professional_id",
    )
    .leftJoin("users as triage_user", "triage_user.user_id", "triage_professional.user_id")
    .joinRaw(CURRENT_MAPPING_ASSIGNEE_JOIN)
    .join("request_conversations as conversation", "conversation.request_id", "requests.request_id")
    .where("requests.protocol", protocol.trim())
    .first<ConversationContextRow>({
      conversation_id: "conversation.conversation_id",
      request_id: "requests.request_id",
      protocol: "requests.protocol",
      title: "requests.title",
      requester_user_id: "requests.requester_user_id",
      requester_email: "requesters.corporate_email",
      responsible_user_id: "triage_user.user_id",
      mapping_assignee_user_id: "mapping_user.user_id",
      status_name: "statuses.name",
      status_is_terminal: "statuses.is_terminal",
      response_locked: "conversation.response_locked",
    });

  return row ?? null;
}

function messageWithAuthor(source: ConversationDbSource) {
  return source("conversation_messages as message")
    .join("users as author", "author.user_id", "message.author_user_id")
    .leftJoin("users as deleter", "deleter.user_id", "message.deleted_by_user_id");
}

const MESSAGE_COLUMNS = {
  message_id: "message.message_id",
  conversation_id: "message.conversation_id",
  content: "message.content",
  created_at: "message.created_at",
  edited_at: "message.edited_at",
  deleted_at: "message.deleted_at",
  deleted_by_user_id: "message.deleted_by_user_id",
  deleted_by_name: "deleter.full_name",
  deleted_by_avatar_url: "deleter.avatar_url",
  deleted_by_kind: "message.deleted_by_kind",
  author_user_id: "author.user_id",
  author_name: "author.full_name",
  author_avatar_url: "author.avatar_url",
  author_kind: "message.author_kind",
} as const;

/**
 * A janela de 15 minutos é comparada no PostgreSQL para não depender do relógio
 * da aplicação: `created_at` e `now()` vêm da mesma fonte.
 */
function messageColumns(source: ConversationDbSource) {
  return {
    ...MESSAGE_COLUMNS,
    edit_window_open: source.raw("message.created_at > now() - interval '15 minutes'"),
  };
}

/**
 * Página de Mensagens anteriores ao cursor (ou a mais recente), do mais novo
 * para o mais antigo. Busca `limit + 1` para saber se há página seguinte.
 */
export async function listConversationMessages(
  conversationId: string,
  beforeMessageId: string | undefined,
  limit: number,
  source: ConversationDbSource = db,
): Promise<ConversationMessageRow[]> {
  const query = messageWithAuthor(source)
    .where("message.conversation_id", conversationId)
    .orderBy("message.message_id", "desc")
    .limit(limit + 1)
    .select(messageColumns(source));

  if (beforeMessageId !== undefined) {
    query.where("message.message_id", "<", beforeMessageId);
  }

  return query;
}

export async function findConversationMessage(
  messageId: string,
  source: ConversationDbSource = db,
): Promise<ConversationMessageRow | null> {
  const row = await messageWithAuthor(source)
    .where("message.message_id", messageId)
    .select(messageColumns(source))
    .first<ConversationMessageRow>();

  return row ?? null;
}

/**
 * Atualiza o gate da resposta no cabeçalho da Conversa. Em uma liberação,
 * grava também o ator e o momento; em um bloqueio, preserva a última liberação
 * como referência (`docs/database/requests-persistence.md`).
 */
export async function updateConversationResponseState(
  trx: Knex.Transaction,
  input: {
    conversationId: string;
    isUnlocked: boolean;
    actorUserId: number;
  },
): Promise<void> {
  const updates: Record<string, unknown> = {
    response_locked: !input.isUnlocked,
    updated_at: trx.fn.now(),
  };

  if (input.isUnlocked) {
    updates.response_unlocked_at = trx.fn.now();
    updates.response_unlocked_by_user_id = input.actorUserId;
  }

  await trx("request_conversations")
    .where({ conversation_id: input.conversationId })
    .update(updates);
}

export async function insertConversationMessage(
  trx: Knex.Transaction,
  input: {
    conversationId: string;
    authorUserId: number;
    authorKind: ConversationAuthorKind;
    content: string;
  },
): Promise<ConversationMessageRow> {
  const [inserted] = await trx("conversation_messages")
    .insert({
      conversation_id: input.conversationId,
      author_user_id: input.authorUserId,
      author_kind: input.authorKind,
      content: input.content,
    })
    .returning("message_id");

  const messageId = (inserted as { message_id: string | number } | undefined)?.message_id;
  if (messageId === undefined) {
    throw new Error("Não foi possível persistir a Mensagem da Conversa.");
  }

  const message = await findConversationMessage(String(messageId), trx);
  if (!message) {
    throw new Error("Mensagem da Conversa não encontrada após a criação.");
  }

  return message;
}

/** Atualiza o texto da Mensagem e marca o momento da edição. */
export async function updateConversationMessageContent(
  trx: Knex.Transaction,
  input: {
    messageId: string;
    content: string;
  },
): Promise<ConversationMessageRow> {
  await trx("conversation_messages")
    .where({ message_id: input.messageId })
    .update({ content: input.content, edited_at: trx.fn.now() });

  const message = await findConversationMessage(input.messageId, trx);
  if (!message) {
    throw new Error("Mensagem da Conversa não encontrada após a edição.");
  }

  return message;
}

/** Marca a Mensagem como removida (tombstone) com o ator e o momento. */
export async function softDeleteConversationMessage(
  trx: Knex.Transaction,
  input: {
    messageId: string;
    actorUserId: number;
    actorKind: ConversationAuthorKind;
  },
): Promise<ConversationMessageRow> {
  await trx("conversation_messages").where({ message_id: input.messageId }).update({
    deleted_at: trx.fn.now(),
    deleted_by_user_id: input.actorUserId,
    deleted_by_kind: input.actorKind,
  });

  const message = await findConversationMessage(input.messageId, trx);
  if (!message) {
    throw new Error("Mensagem da Conversa não encontrada após a exclusão.");
  }

  return message;
}

export async function findConversationReadState(
  conversationId: string,
  userId: number,
  source: ConversationDbSource = db,
): Promise<ConversationReadStateRow | null> {
  const row = await source("conversation_read_states")
    .where({ conversation_id: conversationId, user_id: userId })
    .first("last_read_message_id", "read_at");

  return (row as ConversationReadStateRow | undefined) ?? null;
}

/**
 * `created_at` exato (microssegundos) da Mensagem de checkpoint, usado para
 * limitar a leitura das Notificações ao intervalo efetivamente lido.
 */
export async function findConversationMessageCreatedAt(
  conversationId: string,
  messageId: string,
  source: ConversationDbSource = db,
): Promise<string | null> {
  const row = (await source("conversation_messages")
    .where({ conversation_id: conversationId, message_id: messageId })
    .select(source.raw(`to_char(created_at, 'YYYY-MM-DD"T"HH24:MI:SS.USOF') as created_at`))
    .first()) as { created_at: string } | undefined;

  return row?.created_at ?? null;
}

/**
 * Não lidas do destinatário atual: Mensagens do lado oposto posteriores ao
 * checkpoint. Mensagens removidas, marcadores de sistema e as do próprio
 * participante não contam.
 */
export async function countUnreadMessages(
  conversationId: string,
  recipientUserId: number,
  counterpartKind: "requester" | "responsible",
  lastReadMessageId: string | null,
  source: ConversationDbSource = db,
): Promise<ConversationUnreadRow> {
  const query = source("conversation_messages")
    .where({
      conversation_id: conversationId,
      author_kind: counterpartKind,
    })
    .where("author_user_id", "<>", recipientUserId)
    .whereNull("deleted_at");

  if (lastReadMessageId !== null) {
    query.where("message_id", ">", lastReadMessageId);
  }

  const row = (await query.count("* as total").max({ last_unread_at: "created_at" }).first()) as
    { total: string | number; last_unread_at: Date | string | null } | undefined;

  return {
    count: Number(row?.total ?? 0),
    last_unread_at: row?.last_unread_at ?? null,
  };
}

/** Transições reais de recibo produzidas por uma leitura de checkpoint. */
export interface ConversationReceiptTransitions {
  readonly deliveredMessageIds: string[];
  readonly readMessageIds: string[];
}

/**
 * Marca entrega (ou entrega + leitura) das Mensagens do lado oposto para o
 * destinatário atual. O destinatário é sempre resolvido pelo service a partir
 * do contexto da Conversa; leitores internos que não são o Responsável
 * corrente não geram recibo.
 *
 * Devolve apenas as Mensagens cujo `delivered_at`/`read_at` passou de nulo para
 * preenchido nesta operação. O `ON CONFLICT` atualiza a linha, mas reemitir o
 * recibo a cada GET/PUT faria o cliente repetir eventos já confirmados.
 */
export async function markConversationMessagesDeliveredOrRead(
  source: ConversationDbSource,
  input: {
    conversationId: string;
    recipientUserId: number;
    counterpartKind: "requester" | "responsible";
    messageIds?: readonly string[];
    lastMessageId?: string;
    markRead: boolean;
  },
): Promise<ConversationReceiptTransitions> {
  const candidateQuery = source("conversation_messages as message")
    .where("message.conversation_id", input.conversationId)
    .where("message.author_user_id", "<>", input.recipientUserId)
    .where("message.author_kind", input.counterpartKind)
    .whereNull("message.deleted_at");

  if (input.messageIds !== undefined) {
    if (input.messageIds.length === 0) {
      return { deliveredMessageIds: [], readMessageIds: [] };
    }
    candidateQuery.whereIn("message.message_id", input.messageIds);
  }

  if (input.lastMessageId !== undefined) {
    candidateQuery.where("message.message_id", "<=", input.lastMessageId);
  }

  const candidates = (await candidateQuery
    .orderBy("message.message_id", "asc")
    .select("message.message_id")) as Array<{ message_id: string | number }>;

  const messageIds = candidates.map((row) => String(row.message_id));
  if (messageIds.length === 0) {
    return { deliveredMessageIds: [], readMessageIds: [] };
  }

  const previousReceipts = (await source("conversation_message_receipts")
    .where({ recipient_user_id: input.recipientUserId })
    .whereIn("message_id", messageIds)
    .select("message_id", "delivered_at", "read_at")) as Array<{
    message_id: string | number;
    delivered_at: Date | string | null;
    read_at: Date | string | null;
  }>;
  const previousByMessage = new Map(previousReceipts.map((row) => [String(row.message_id), row]));

  const deliveredMessageIds = messageIds.filter((messageId) => {
    const previous = previousByMessage.get(messageId);
    return previous === undefined || previous.delivered_at === null;
  });
  const readMessageIds = input.markRead
    ? messageIds.filter((messageId) => {
        const previous = previousByMessage.get(messageId);
        return previous === undefined || previous.read_at === null;
      })
    : [];

  if (deliveredMessageIds.length === 0 && readMessageIds.length === 0) {
    return { deliveredMessageIds: [], readMessageIds: [] };
  }

  await source("conversation_message_receipts")
    .insert(
      messageIds.map((messageId) => ({
        message_id: messageId,
        recipient_user_id: input.recipientUserId,
        delivered_at: source.fn.now(),
        read_at: input.markRead ? source.fn.now() : null,
      })),
    )
    .onConflict(["message_id", "recipient_user_id"])
    .merge({
      delivered_at: source.raw(
        'COALESCE("conversation_message_receipts"."delivered_at", EXCLUDED."delivered_at")',
      ),
      read_at: source.raw(
        'COALESCE("conversation_message_receipts"."read_at", EXCLUDED."read_at")',
      ),
      updated_at: source.fn.now(),
    });

  return { deliveredMessageIds, readMessageIds };
}

/** Atualiza o checkpoint de leitura somente para frente. */
export async function upsertConversationReadState(
  trx: Knex.Transaction,
  input: {
    conversationId: string;
    userId: number;
    lastReadMessageId: string;
  },
): Promise<void> {
  await trx("conversation_read_states")
    .insert({
      conversation_id: input.conversationId,
      user_id: input.userId,
      last_read_message_id: input.lastReadMessageId,
      read_at: trx.fn.now(),
    })
    .onConflict(["conversation_id", "user_id"])
    .merge({
      last_read_message_id: trx.raw(
        'GREATEST("conversation_read_states"."last_read_message_id", EXCLUDED."last_read_message_id")',
      ),
      read_at: trx.raw(`
        CASE
          WHEN EXCLUDED."last_read_message_id" > "conversation_read_states"."last_read_message_id"
            THEN EXCLUDED."read_at"
          ELSE "conversation_read_states"."read_at"
        END
      `),
    });
}

/**
 * Recibos das Mensagens da página enviadas pelo ator para o destinatário
 * atual. O remetente vê entrega/leitura do lado oposto.
 */
export async function listConversationReceipts(
  conversationId: string,
  senderUserId: number,
  recipientUserId: number,
  messageIds: readonly string[],
  source: ConversationDbSource = db,
): Promise<ConversationReceiptRow[]> {
  if (messageIds.length === 0) return [];

  return (await source("conversation_message_receipts as receipt")
    .join("conversation_messages as message", "message.message_id", "receipt.message_id")
    .where("message.conversation_id", conversationId)
    .where("message.author_user_id", senderUserId)
    .where("receipt.recipient_user_id", recipientUserId)
    .whereIn("message.message_id", messageIds)
    .orderBy("message.message_id", "asc")
    .select(
      "message.message_id",
      "receipt.delivered_at",
      "receipt.read_at",
    )) as ConversationReceiptRow[];
}

export async function insertConversationMessageReferences(
  trx: Knex.Transaction,
  messageId: string,
  references: readonly ConversationReferenceInput[],
): Promise<void> {
  if (references.length === 0) return;

  await trx("conversation_message_references").insert(
    references.map((reference) => ({
      message_id: messageId,
      reference_type: reference.type,
      target_id: reference.targetId,
    })),
  );
}

export async function listConversationMessageReferences(
  messageIds: readonly string[],
  source: ConversationDbSource = db,
): Promise<ConversationMessageReferenceRow[]> {
  if (messageIds.length === 0) return [];

  return source("conversation_message_references")
    .whereIn("message_id", messageIds)
    .orderBy("reference_id", "asc")
    .select("message_id", "reference_type", "target_id");
}

/** Substitui o conjunto de Referências da Mensagem (edição do autor). */
export async function replaceConversationMessageReferences(
  trx: Knex.Transaction,
  messageId: string,
  references: readonly ConversationReferenceInput[],
): Promise<void> {
  await trx("conversation_message_references").where({ message_id: messageId }).del();
  await insertConversationMessageReferences(trx, messageId, references);
}
