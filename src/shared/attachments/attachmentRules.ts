import path from "node:path";
import { AppError } from "../errors/AppError.ts";

/**
 * Regras de anexo compartilhadas por upload, domínio e persistência.
 *
 * A allowlist da Conversa é maior que a de solicitação/Pendência. O tamanho
 * máximo depende do tipo: documento até 10MB e imagem até 30MB. A Mensagem
 * aceita 5 anexos e 50MB no total; a solicitação aceita 50 anexos ativos,
 * somando solicitação, Pendências e Conversa.
 */

const MEGABYTE = 1024 * 1024;

export const MAX_REQUEST_ATTACHMENT_BYTES = 10 * MEGABYTE;
export const MAX_CONVERSATION_DOCUMENT_BYTES = 10 * MEGABYTE;
export const MAX_CONVERSATION_IMAGE_BYTES = 30 * MEGABYTE;
export const MAX_CONVERSATION_MESSAGE_BYTES = 50 * MEGABYTE;
export const MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE = 5;
export const MAX_REQUEST_ATTACHMENTS = 50;

/** MIME canônico aceito por extensão na Conversa. */
export const CONVERSATION_MIME_BY_EXTENSION = new Map<string, readonly string[]>([
  [".pdf", ["application/pdf"]],
  [".doc", ["application/msword"]],
  [".docx", ["application/vnd.openxmlformats-officedocument.wordprocessingml.document"]],
  [".odt", ["application/vnd.oasis.opendocument.text"]],
  [".rtf", ["application/rtf", "text/rtf"]],
  [".xls", ["application/vnd.ms-excel"]],
  [".xlsx", ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"]],
  [".csv", ["text/csv", "application/csv"]],
  [".ods", ["application/vnd.oasis.opendocument.spreadsheet"]],
  [".ppt", ["application/vnd.ms-powerpoint"]],
  [".pptx", ["application/vnd.openxmlformats-officedocument.presentationml.presentation"]],
  [".png", ["image/png"]],
  [".jpg", ["image/jpeg"]],
  [".jpeg", ["image/jpeg"]],
  [".webp", ["image/webp"]],
  [".gif", ["image/gif"]],
]);

export const CONVERSATION_ATTACHMENT_EXTENSIONS = new Set(CONVERSATION_MIME_BY_EXTENSION.keys());

export const CONVERSATION_ATTACHMENT_MIME_TYPES = new Set(
  [...CONVERSATION_MIME_BY_EXTENSION.values()].flat(),
);

export const IMAGE_ATTACHMENT_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export const CONVERSATION_ATTACHMENT_FORMATS_MESSAGE =
  "Formatos aceitos: PDF, DOC, DOCX, ODT, RTF, XLS, XLSX, CSV, ODS, PPT, PPTX, PNG, JPG/JPEG, WEBP e GIF.";

/** A extensão e o MIME declarado pertencem à mesma entrada da allowlist. */
export function isConversationAttachmentAllowed(file: {
  originalname: string;
  mimetype: string;
}): boolean {
  const extension = path.extname(file.originalname).toLowerCase();
  const allowedMimes = CONVERSATION_MIME_BY_EXTENSION.get(extension);

  return allowedMimes !== undefined && allowedMimes.includes(file.mimetype);
}

export function maxBytesForConversationMime(mimeType: string): number {
  return IMAGE_ATTACHMENT_MIME_TYPES.has(mimeType)
    ? MAX_CONVERSATION_IMAGE_BYTES
    : MAX_CONVERSATION_DOCUMENT_BYTES;
}

/**
 * Valida formato, tamanho unitário, quantidade e total da Mensagem antes de
 * gravar qualquer byte. Lança 400 com mensagem acionável para o Solicitante.
 */
export function assertConversationAttachments(
  files: readonly { originalname: string; mimetype: string; size: number }[],
): void {
  if (files.length > MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE) {
    throw new AppError(
      `Uma Mensagem aceita no máximo ${MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE} anexos.`,
      400,
    );
  }

  let totalBytes = 0;

  for (const file of files) {
    if (!isConversationAttachmentAllowed(file)) {
      throw new AppError(
        `Formato de arquivo não permitido. ${CONVERSATION_ATTACHMENT_FORMATS_MESSAGE}`,
        400,
      );
    }

    const maxBytes = maxBytesForConversationMime(file.mimetype);
    if (file.size <= 0 || file.size > maxBytes) {
      throw new AppError(
        IMAGE_ATTACHMENT_MIME_TYPES.has(file.mimetype)
          ? "Cada imagem deve ter no máximo 30MB."
          : "Cada documento deve ter no máximo 10MB.",
        400,
      );
    }

    totalBytes += file.size;
  }

  if (totalBytes > MAX_CONVERSATION_MESSAGE_BYTES) {
    throw new AppError("O total de anexos de uma Mensagem deve ser de no máximo 50MB.", 400);
  }
}
