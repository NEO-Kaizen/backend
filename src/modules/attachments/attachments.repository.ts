import { z } from "zod";
import db from "../../database/conection.ts";
import { AppError } from "../../shared/errors/AppError.ts";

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
  // A rota atual serve as origens `request` e `pending_item`. A Conversa (#249)
  // deve validar a audiência da Mensagem e excluir anexos removidos, que só
  // podem ser baixados pela rota de auditoria do #262.
  const row = await db("attachments")
    .where({ attachment_id: attachmentId, request_id: requestId })
    .first<Record<string, unknown>>(
      "attachment_id",
      "pending_item_id",
      "file_name",
      "file_path",
      "content_type",
    );

  return row ? parseRow(attachmentRowSchema, row) : null;
}
