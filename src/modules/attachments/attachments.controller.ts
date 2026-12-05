import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { withPublicIdentityFailureLimit } from "../../shared/middleware/publicIdentityRateLimit.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { attachmentParamsSchema } from "./attachments.schema.ts";
import type { AttachmentDownload } from "./attachments.service.ts";
import { getAttachmentDownload, getConversationAttachmentDownload } from "./attachments.service.ts";

/**
 * Envia o binário já autorizado. O streaming é compartilhado com a rota de
 * anexo da Conversa; a autorização fica no service de cada origem.
 */
export async function streamAttachmentDownload(
  res: Response,
  download: AttachmentDownload,
): Promise<void> {
  res.set({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.type(download.mimeType);

  await new Promise<void>((resolve, reject) => {
    res.download(download.filePath, download.fileName, (error) => {
      if (error) {
        if (!res.headersSent) {
          reject(error);
          return;
        }
        console.error("[anexo] falha ao enviar o binário", error);
      }
      resolve();
    });
  });
}

/**
 * Download de anexo de solicitação ou Pendência. O binário é privado e nunca
 * passa pela rota estática; a autorização é resolvida no service. A porta
 * pública compartilha o rate-limit de identidade do acompanhamento, contando
 * apenas falhas.
 */
export async function downloadAttachment(req: Request, res: Response): Promise<void> {
  const parsed = attachmentParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }

  const caller = {
    user: req.user,
    permissions: req.permissions,
    requesterIdentity: req.requesterIdentity ?? null,
  };
  const { protocol, attachmentId } = parsed.data;

  const download = caller.user
    ? await getAttachmentDownload(protocol, attachmentId, caller, req.ip)
    : await withPublicIdentityFailureLimit(req.ip, protocol, () =>
        getAttachmentDownload(protocol, attachmentId, caller, req.ip),
      );

  await streamAttachmentDownload(res, download);
}

/**
 * Download de anexo da Conversa. A rota compartilha o rate-limit público de
 * identidade; a autorização e o 404 de Mensagem removida ficam no service.
 */
export async function downloadConversationAttachment(req: Request, res: Response): Promise<void> {
  const parsed = attachmentParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }

  const caller = {
    user: req.user,
    permissions: req.permissions,
    requesterIdentity: req.requesterIdentity ?? null,
  };
  const { protocol, attachmentId } = parsed.data;

  const download = caller.user
    ? await getConversationAttachmentDownload(protocol, attachmentId, caller, req.ip)
    : await withPublicIdentityFailureLimit(req.ip, protocol, () =>
        getConversationAttachmentDownload(protocol, attachmentId, caller, req.ip),
      );

  await streamAttachmentDownload(res, download);
}
