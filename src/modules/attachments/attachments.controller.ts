import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { checkPublicIdentityRateLimit } from "../../shared/middleware/publicIdentityRateLimit.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { attachmentParamsSchema } from "./attachments.schema.ts";
import { getAttachmentDownload, type AttachmentDownload } from "./attachments.service.ts";

/**
 * Download de anexo de solicitação ou Pendência. O binário é privado e nunca
 * passa pela rota estática; a autorização é resolvida no service.
 */
export async function downloadAttachment(req: Request, res: Response): Promise<void> {
  const parsed = attachmentParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }

  let download: AttachmentDownload;

  try {
    download = await getAttachmentDownload(
      parsed.data.protocol,
      parsed.data.attachmentId,
      {
        user: req.user,
        permissions: req.permissions,
        requesterIdentity: req.requesterIdentity ?? null,
      },
      req.ip,
    );
  } catch (error) {
    // A prova pública só consome o limite quando falha; downloads legítimos de
    // vários anexos não devem bloquear o Solicitante.
    if (!req.user && error instanceof AppError && error.statusCode === 401) {
      if (!checkPublicIdentityRateLimit(req.ip, parsed.data.protocol)) {
        throw new AppError("Muitas tentativas. Tente novamente em alguns minutos.", 429);
      }
    }

    throw error;
  }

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
