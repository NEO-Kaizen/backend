import db from "../../database/conection.ts";
import { recordAudit, type AuditEntry } from "../../shared/audit/auditLogger.ts";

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
    .first(...STORED_ATTACHMENT_COLUMNS);
  return row ?? null;
}

/** Todos os Anexos da solicitação (originais e de Pendências), em ordem de envio. */
export async function listRequestAttachments(requestId: string): Promise<StoredAttachmentRow[]> {
  const rows: StoredAttachmentRow[] = await db("attachments")
    .where({ request_id: requestId })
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
