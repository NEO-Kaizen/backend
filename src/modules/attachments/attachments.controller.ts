import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { withPublicIdentityFailureLimit } from "../../shared/middleware/publicIdentityRateLimit.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import {
  archiveParamsSchema,
  attachmentParamsSchema,
  attachmentQuerySchema,
} from "./attachments.schema.ts";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import { buildContentDisposition } from "../../shared/utils/contentDisposition.ts";
import type { AttachmentCaller, AttachmentDownload } from "./attachments.service.ts";
import {
  getAttachmentDownload,
  getConversationAttachmentDownload,
  prepareAttachmentDownload,
  prepareAttachmentsArchive,
} from "./attachments.service.ts";

const PRIVATE_FILE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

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

type DownloadResolver = (
  protocol: string,
  attachmentId: string,
  caller: AttachmentCaller,
  ipAddress: string | undefined,
) => Promise<AttachmentDownload>;

/**
 * Resolve e envia um anexo comum às duas portas: a rota da solicitação/Pendência
 * e a rota da Conversa. O rate-limit público de identidade é o mesmo; a
 * autorização e o 404 de origem ficam no resolver injetado.
 */
async function handleAttachmentDownload(
  req: Request,
  res: Response,
  resolveDownload: DownloadResolver,
): Promise<void> {
  const parsed = attachmentParamsSchema.safeParse(req.params);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }

  const caller: AttachmentCaller = {
    user: req.user,
    permissions: req.permissions,
    requesterIdentity: req.requesterIdentity ?? null,
  };
  const { protocol, attachmentId } = parsed.data;

  const download = caller.user
    ? await resolveDownload(protocol, attachmentId, caller, req.ip)
    : await withPublicIdentityFailureLimit(req.ip, protocol, () =>
        resolveDownload(protocol, attachmentId, caller, req.ip),
      );

  await streamAttachmentDownload(res, download);
}

/**
 * Download de anexo de solicitação ou Pendência. O binário é privado e nunca
 * passa pela rota estática; a autorização é resolvida no service.
 */
export async function downloadAttachment(req: Request, res: Response): Promise<void> {
  const caller: AttachmentCaller = {
    user: req.user,
    permissions: req.permissions,
    requesterIdentity: req.requesterIdentity ?? null,
  };

  if (caller.user) {
    const parsed = attachmentParamsSchema.safeParse(req.params);
    if (!parsed.success) {
      throw new AppError(formatZodIssues(parsed.error, "params"), 400);
    }
    const query = attachmentQuerySchema.safeParse(req.query);
    if (!query.success) {
      throw new AppError(formatZodIssues(query.error, "query"), 400);
    }
    const file = await prepareAttachmentDownload(
      parsed.data.protocol,
      parsed.data.attachmentId,
      query.data.disposition,
      permissionActorFromRequest(caller),
      req.ip,
    );
    res.status(200).set({
      ...PRIVATE_FILE_HEADERS,
      "Content-Type": file.mimeType,
      "Content-Disposition": buildContentDisposition(file.disposition, file.fileName),
    });
    res.sendFile(file.absolutePath, { etag: false, lastModified: false });
    return;
  }

  await handleAttachmentDownload(req, res, getAttachmentDownload);
}

// GET /requests/:protocol/attachments/archive — RF09 (ZIP).
export const getAttachmentsArchive = async (req: Request, res: Response): Promise<Response> => {
  const params = archiveParamsSchema.safeParse(req.params);
  if (!params.success) {
    throw new AppError(formatZodIssues(params.error, "params"), 400);
  }
  const archive = await prepareAttachmentsArchive(
    params.data.protocol,
    permissionActorFromRequest(req),
    req.ip,
  );
  return res
    .status(200)
    .set({
      ...PRIVATE_FILE_HEADERS,
      "Content-Type": "application/zip",
      "Content-Disposition": buildContentDisposition("attachment", archive.fileName),
    })
    .send(archive.content);
};

/**
 * Download de anexo da Conversa. A autorização e o 404 de Mensagem removida
 * ficam no service.
 */
export async function downloadConversationAttachment(req: Request, res: Response): Promise<void> {
  await handleAttachmentDownload(req, res, getConversationAttachmentDownload);
}
