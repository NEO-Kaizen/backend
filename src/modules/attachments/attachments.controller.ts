import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { withPublicIdentityFailureLimit } from "../../shared/middleware/publicIdentityRateLimit.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { attachmentParamsSchema } from "./attachments.schema.ts";
import { getAttachmentDownload } from "./attachments.service.ts";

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
