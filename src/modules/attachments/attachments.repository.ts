import type { Knex } from "knex";
import { z } from "zod";
import db from "../../database/conection.ts";
import { MAX_REQUEST_ATTACHMENTS } from "../../shared/attachments/attachmentRules.ts";
import type { SavedAttachment } from "../../shared/storage/fileStorage.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { recordAudit, type AuditEntry } from "../../shared/audit/auditLogger.ts";

const requestAccessRowSchema = z.object({
  request_id: z.union([z.string().min(1), z.number().int()]).transform((value) => String(value)),
  requester_user_id: z.number().int().nullable(),
  requester_name: z.string(),
  requester_email: z.string(),
  assignee_user_id: z.number().int().nullable(),
  mapping_user_id: z.number().int().nullable(),
});

export type RequestAccessRow = z.infer<typeof requestAccessRowSchema>;

const attachmentRowSchema = z.object({
  attachment_id: z.string().uuid(),
  pending_item_id: z.string().uuid().nullable(),
  file_name: z.string().min(1),
  file_path: z.string().min(1),
  content_type: z.string().min(1),
});

export type AttachmentRow = z.infer<typeof attachmentRowSchema>;

const conversationAttachmentRowSchema = z.object({
  attachment_id: z.string().uuid(),
  conversation_message_id: z.string().min(1),
  file_name: z.string().min(1),
  file_path: z.string().min(1),
  content_type: z.string().min(1),
  size_bytes: z.union([z.string().min(1), z.number().int()]).transform((value) => Number(value)),
  removed_at: z.union([z.date(), z.string()]).nullable(),
});

export type ConversationAttachmentRow = z.infer<typeof conversationAttachmentRowSchema>;

const conversationAttachmentSummaryRowSchema = z.object({
  attachment_id: z.string().uuid(),
  conversation_message_id: z.string().min(1),
  file_name: z.string().min(1),
  content_type: z.string().min(1),
  size_bytes: z.union([z.string().min(1), z.number().int()]).transform((value) => Number(value)),
  content_hash: z.string().length(64).nullable(),
});

export type ConversationAttachmentSummaryRow = z.infer<
  typeof conversationAttachmentSummaryRowSchema
>;

const requesterAttachmentRemovalRowSchema = z.object({
  attachment_id: z.string().uuid(),
  file_name: z.string().min(1),
});

export type RequesterAttachmentRemovalRow = z.infer<
  typeof requesterAttachmentRemovalRowSchema
>;

function parseRow<Row>(schema: z.ZodType<Row>, row: Record<string, unknown>): Row {
  const parsed = schema.safeParse(row);
  if (!parsed.success) {
    throw new AppError("Dados de anexo inválidos.", 500);
  }
  return parsed.data;
}

/**
 * Contexto mínimo para autorizar o download pela linha da solicitação: Posse
 * do Solicitante e os dois Responsáveis correntes que a chave `request:read`
 * reconhece.
 */
export async function findRequestAccessByProtocol(
  protocol: string,
): Promise<RequestAccessRow | null> {
  const row = await db("requests as r")
    .join("requesters as requester", "requester.requester_id", "r.requester_id")
    .leftJoin("details_professional as dp", "dp.professional_id", "r.professional_id")
    .leftJoin("users as assignee", "assignee.user_id", "dp.user_id")
    .leftJoin(
      "details_professional as mapping_dp",
      "mapping_dp.professional_id",
      "r.mapping_professional_id",
    )
    .leftJoin("users as mapping_user", "mapping_user.user_id", "mapping_dp.user_id")
    .where("r.protocol", protocol)
    .first<Record<string, unknown>>({
      request_id: "r.request_id",
      requester_user_id: "r.requester_user_id",
      requester_name: "requester.full_name",
      requester_email: "requester.corporate_email",
      assignee_user_id: "assignee.user_id",
      mapping_user_id: "mapping_user.user_id",
    });

  return row ? parseRow(requestAccessRowSchema, row) : null;
}

export async function findAttachmentByRequest(
  attachmentId: string,
  requestId: string,
): Promise<AttachmentRow | null> {
  // A rota de anexos da solicitação serve apenas as origens `request` e
  // `pending_item`. Anexos de Mensagem da Conversa — inclusive removidos —
  // respondem 404 aqui e só saem pela rota autorizada da Conversa ou, quando
  // removidos, pela Auditoria (#262).
  const row = await db("attachments")
    .where({ attachment_id: attachmentId, request_id: requestId })
    .whereNull("conversation_message_id")
    .whereNull("removed_at")
    .first<Record<string, unknown>>(
      "attachment_id",
      "pending_item_id",
      "file_name",
      "file_path",
      "content_type",
    );

  return row ? parseRow(attachmentRowSchema, row) : null;
}

export async function findActiveRequesterAttachmentsByIds(
  trx: Knex.Transaction,
  requestId: string,
  attachmentIds: string[],
): Promise<RequesterAttachmentRemovalRow[]> {
  if (attachmentIds.length === 0) return [];

  const rows = await trx("attachments")
    .where({ request_id: requestId })
    .whereIn("attachment_id", attachmentIds)
    .whereNull("pending_item_id")
    .whereNull("conversation_message_id")
    .whereNull("removed_at")
    .select("attachment_id", "file_name");

  return rows.map((row: Record<string, unknown>) =>
    parseRow(requesterAttachmentRemovalRowSchema, row),
  );
}

export async function removeRequesterAttachments(
  trx: Knex.Transaction,
  requestId: string,
  attachmentIds: string[],
): Promise<number> {
  if (attachmentIds.length === 0) return 0;

  return trx("attachments")
    .where({ request_id: requestId })
    .whereIn("attachment_id", attachmentIds)
    .whereNull("pending_item_id")
    .whereNull("conversation_message_id")
    .whereNull("removed_at")
    .update({ removed_at: trx.fn.now() });
}

/**
 * Anexo ativo de uma Mensagem da Conversa. A mensagem removida também deixa
 * seus anexos inacessíveis pela porta da Conversa; o original fica na
 * Auditoria.
 */
export async function findConversationAttachment(
  attachmentId: string,
  requestId: string,
): Promise<ConversationAttachmentRow | null> {
  const row = await db("attachments as attachment")
    .join(
      "conversation_messages as message",
      "message.message_id",
      "attachment.conversation_message_id",
    )
    .where({
      "attachment.attachment_id": attachmentId,
      "attachment.request_id": requestId,
    })
    .whereNull("attachment.removed_at")
    .whereNull("message.deleted_at")
    .first<Record<string, unknown>>({
      attachment_id: "attachment.attachment_id",
      conversation_message_id: "attachment.conversation_message_id",
      file_name: "attachment.file_name",
      file_path: "attachment.file_path",
      content_type: "attachment.content_type",
      size_bytes: "attachment.size_bytes",
      removed_at: "attachment.removed_at",
    });

  return row ? parseRow(conversationAttachmentRowSchema, row) : null;
}

/** Anexos ativos de uma página de Mensagens, em uma única consulta. */
export async function listConversationAttachments(
  messageIds: readonly string[],
  source: Knex | Knex.Transaction = db,
): Promise<ConversationAttachmentSummaryRow[]> {
  if (messageIds.length === 0) return [];

  const rows: Record<string, unknown>[] = await source("attachments")
    .whereIn("conversation_message_id", messageIds)
    .whereNull("removed_at")
    .orderBy("uploaded_at", "asc")
    .orderBy("attachment_id", "asc")
    .select(
      "attachment_id",
      "conversation_message_id",
      "file_name",
      "content_type",
      "size_bytes",
      "content_hash",
    );

  return rows.map((row) => parseRow(conversationAttachmentSummaryRowSchema, row));
}

export async function insertConversationAttachments(
  trx: Knex.Transaction,
  input: {
    requestId: string;
    messageId: string;
    uploadedBy: string;
    attachments: readonly SavedAttachment[];
  },
): Promise<ConversationAttachmentSummaryRow[]> {
  if (input.attachments.length === 0) return [];

  const rows = input.attachments.map((attachment) => ({
    request_id: input.requestId,
    conversation_message_id: input.messageId,
    file_name: attachment.fileName,
    file_path: attachment.storageKey,
    content_type: attachment.mimeType,
    size_bytes: attachment.sizeBytes,
    content_hash: attachment.contentHash,
    uploaded_by: input.uploadedBy,
    uploaded_at: trx.fn.now(),
  }));

  const inserted: Record<string, unknown>[] = await trx("attachments")
    .insert(rows)
    .returning([
      "attachment_id",
      "conversation_message_id",
      "file_name",
      "content_type",
      "size_bytes",
      "content_hash",
    ]);

  return inserted.map((row) => parseRow(conversationAttachmentSummaryRowSchema, row));
}

/**
 * Marca como removidos os anexos indicados da Mensagem. A linha e o arquivo
 * permanecem; só saem da Conversa, das listagens e do limite global.
 */
export async function removeConversationAttachments(
  trx: Knex.Transaction,
  input: { messageId: string; attachmentIds: readonly string[] },
): Promise<number> {
  if (input.attachmentIds.length === 0) return 0;

  const updated = await trx("attachments")
    .where({ conversation_message_id: input.messageId })
    .whereIn("attachment_id", input.attachmentIds)
    .whereNull("removed_at")
    .update({ removed_at: trx.fn.now() });

  return updated;
}

/** A exclusão da Mensagem remove logicamente todos os seus anexos ativos. */
export async function markConversationMessageAttachmentsRemoved(
  trx: Knex.Transaction,
  messageId: string,
): Promise<void> {
  await trx("attachments")
    .where({ conversation_message_id: messageId })
    .whereNull("removed_at")
    .update({ removed_at: trx.fn.now() });
}

/**
 * Contagem global de anexos ativos da solicitação. Anexos de Mensagem removida
 * e anexos substituídos não contam.
 */
async function countActiveAttachmentsByRequestId(
  requestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<number> {
  const row = await source("attachments as attachment")
    .leftJoin(
      "conversation_messages as message",
      "message.message_id",
      "attachment.conversation_message_id",
    )
    .where("attachment.request_id", requestId)
    .whereNull("attachment.removed_at")
    .andWhere((builder) => {
      builder.whereNull("attachment.conversation_message_id").orWhere((conversationBuilder) => {
        conversationBuilder.whereNotNull("message.message_id").whereNull("message.deleted_at");
      });
    })
    .count("* as total")
    .first<{ total: string | number }>();

  return Number(row?.total ?? 0);
}

/**
 * Regra única do limite global: a solicitação aceita 50 anexos ativos somando
 * solicitação, Pendências e Conversa. `delta` é a quantidade líquida que a
 * operação adiciona (novos anexos menos removidos).
 */
export async function assertRequestAttachmentCapacity(
  source: Knex | Knex.Transaction,
  requestId: string,
  delta: number,
): Promise<void> {
  const activeAttachments = await countActiveAttachmentsByRequestId(requestId, source);

  if (activeAttachments + delta > MAX_REQUEST_ATTACHMENTS) {
    throw new AppError(
      `A solicitação aceita no máximo ${MAX_REQUEST_ATTACHMENTS} anexos ativos.`,
      400,
      "attachment_limit_reached",
    );
  }
}

/** Projeção de `attachments` necessária para servir o arquivo (RF09). */
export interface StoredAttachmentRow {
  attachment_id: string;
  file_name: string;
  file_path: string;
  content_type: string;
  size_bytes: string; // bigint do pg
  uploaded_at: Date | string;
}

const STORED_ATTACHMENT_COLUMNS = [
  "attachment_id",
  "file_name",
  "file_path",
  "content_type",
  "size_bytes",
  "uploaded_at",
] as const;

/**
 * Anexo de uma solicitação pelo id. O filtro por `request_id` impede ler o
 * Anexo de outra solicitação trocando só o id na URL (anti-IDOR).
 */
export async function findRequestAttachment(
  requestId: string,
  attachmentId: string,
): Promise<StoredAttachmentRow | null> {
  const row: StoredAttachmentRow | undefined = await db("attachments")
    .where({ request_id: requestId, attachment_id: attachmentId })
    .whereNull("conversation_message_id")
    .whereNull("removed_at")
    .first(...STORED_ATTACHMENT_COLUMNS);
  return row ?? null;
}

/** Todos os Anexos da solicitação (originais e de Pendências), em ordem de envio. */
export async function listRequestAttachments(requestId: string): Promise<StoredAttachmentRow[]> {
  const rows: StoredAttachmentRow[] = await db("attachments")
    .where({ request_id: requestId })
    .whereNull("conversation_message_id")
    .whereNull("removed_at")
    .select(...STORED_ATTACHMENT_COLUMNS)
    .orderBy([
      { column: "uploaded_at", order: "asc" },
      { column: "attachment_id", order: "asc" },
    ]);
  return rows;
}

/** Registra o acesso ao Anexo na trilha de auditoria (RN13). */
export async function recordAttachmentAccess(
  entry: AuditEntry<
    "request",
    "request.view_attachment" | "request.download_attachment" | "request.download_attachments"
  >,
): Promise<void> {
  await db.transaction(async (trx) => {
    await recordAudit(trx, entry);
  });
}
