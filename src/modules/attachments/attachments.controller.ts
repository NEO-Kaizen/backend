import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { buildContentDisposition } from "../../shared/utils/contentDisposition.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import type { AttachmentActor } from "../DTOs/attachments/AttachmentDownload.dto.ts";
import {
  archiveParamsSchema,
  attachmentParamsSchema,
  attachmentQuerySchema,
} from "./attachments.schema.ts";
import * as service from "./attachments.service.ts";

const ZIP_CONTENT_TYPE = "application/zip";

// Arquivos do usuário: nunca em cache compartilhado e sem MIME sniffing.
const PRIVATE_FILE_HEADERS = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

/** `req.user` vem do `authMiddleware`; o papel é o do banco, nunca o do JWT. */
function actorFromRequest(req: Request): AttachmentActor {
  const id = Number(req.user?.id);
  if (!req.user || !Number.isInteger(id)) {
    throw new AppError("Token inválido ou expirado", 401);
  }
  return { id, email: req.user.email, role: req.user.role };
}

// GET /requests/:protocol/attachments/:attachmentId — RF09 (visualizar/baixar).
export const getAttachment = async (req: Request, res: Response): Promise<void> => {
  const params = attachmentParamsSchema.safeParse(req.params);
  if (!params.success) {
    throw new AppError(formatZodIssues(params.error, "params"), 400);
  }

  const query = attachmentQuerySchema.safeParse(req.query);
  if (!query.success) {
    throw new AppError(formatZodIssues(query.error, "query"), 400);
  }

  const file = await service.prepareAttachmentDownload(
    params.data.protocol,
    params.data.attachmentId,
    query.data.disposition,
    actorFromRequest(req),
    req.ip,
  );

  res.status(200).set({
    ...PRIVATE_FILE_HEADERS,
    "Content-Type": file.mimeType,
    "Content-Disposition": buildContentDisposition(file.disposition, file.fileName),
  });

  // Sem callback, o Express 5 encaminha falhas de leitura ao errorHandler.
  res.sendFile(file.absolutePath, { etag: false, lastModified: false });
};

// GET /requests/:protocol/attachments/archive — RF09 (todos os Anexos em ZIP).
export const getAttachmentsArchive = async (req: Request, res: Response): Promise<Response> => {
  const params = archiveParamsSchema.safeParse(req.params);
  if (!params.success) {
    throw new AppError(formatZodIssues(params.error, "params"), 400);
  }

  const archive = await service.prepareAttachmentsArchive(
    params.data.protocol,
    actorFromRequest(req),
    req.ip,
  );

  return res
    .status(200)
    .set({
      ...PRIVATE_FILE_HEADERS,
      "Content-Type": ZIP_CONTENT_TYPE,
      "Content-Disposition": buildContentDisposition("attachment", archive.fileName),
    })
    .send(archive.content);
};
