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

export const IMAGE_ATTACHMENT_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export const CONVERSATION_ATTACHMENT_FORMATS_MESSAGE =
  "Formatos aceitos: PDF, DOC, DOCX, ODT, RTF, XLS, XLSX, CSV, ODS, PPT, PPTX, PNG, JPG/JPEG, WEBP e GIF.";

const OLE2_SIGNATURE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

const ZIP_BASED_EXTENSIONS = new Set([".docx", ".xlsx", ".pptx", ".odt", ".ods"]);
const OLE2_EXTENSIONS = new Set([".doc", ".xls", ".ppt"]);

export interface ConversationAttachmentCandidate {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

function startsWith(buffer: Buffer, signature: Buffer): boolean {
  return (
    buffer.length >= signature.length && buffer.subarray(0, signature.length).equals(signature)
  );
}

/**
 * CSV não tem assinatura binária. Aceita texto em UTF-8 ou Windows-1252 (export
 * comum do Excel pt-BR), recusando NUL e controles C0 que indicam binário.
 */
function isPlainTextWithoutNul(buffer: Buffer): boolean {
  for (const byte of buffer) {
    if (byte === 0x00 || byte === 0x7f) return false;
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0c && byte !== 0x0d) {
      return false;
    }
  }

  return true;
}

/**
 * Assinatura mínima do conteúdo, por formato. Para OOXML/ODF basta o container
 * ZIP; para DOC/XLS/PPT, o container OLE2. CSV é texto UTF-8 ou Windows-1252
 * sem NUL. A checagem impede que um HTML/executável renomeado atravesse a
 * allowlist.
 */
function hasValidSignature(extension: string, buffer: Buffer): boolean {
  if (extension === ".pdf") {
    return buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"));
  }
  if (extension === ".rtf") {
    const withoutBom =
      buffer.length >= 3 && buffer.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))
        ? buffer.subarray(3)
        : buffer;
    return withoutBom.subarray(0, 5).toString("latin1") === "{\\rtf";
  }
  if (ZIP_BASED_EXTENSIONS.has(extension)) {
    return startsWith(buffer, ZIP_SIGNATURE);
  }
  if (OLE2_EXTENSIONS.has(extension)) {
    return startsWith(buffer, OLE2_SIGNATURE);
  }
  if (extension === ".csv") {
    return isPlainTextWithoutNul(buffer);
  }
  if (extension === ".png") {
    return startsWith(buffer, PNG_SIGNATURE);
  }
  if (extension === ".jpg" || extension === ".jpeg") {
    return startsWith(buffer, JPEG_SIGNATURE);
  }
  if (extension === ".gif") {
    const header = buffer.subarray(0, 6).toString("latin1");
    return header === "GIF87a" || header === "GIF89a";
  }
  if (extension === ".webp") {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString("latin1") === "RIFF" &&
      buffer.subarray(8, 12).toString("latin1") === "WEBP"
    );
  }

  return false;
}

/** A extensão, o MIME declarado e a assinatura do conteúdo são coerentes. */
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
 * Valida formato, assinatura, tamanho unitário, quantidade e total da Mensagem
 * antes de gravar qualquer byte. Lança 400 com código estável e mensagem
 * acionável para o Solicitante.
 */
export function assertConversationAttachments(
  files: readonly ConversationAttachmentCandidate[],
): void {
  if (files.length > MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE) {
    throw new AppError(
      `Uma Mensagem aceita no máximo ${MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE} anexos.`,
      400,
      "attachment_count_limit",
    );
  }

  let totalBytes = 0;

  for (const file of files) {
    const extension = path.extname(file.originalname).toLowerCase();

    if (!isConversationAttachmentAllowed(file)) {
      throw new AppError(
        `Formato de arquivo não permitido. ${CONVERSATION_ATTACHMENT_FORMATS_MESSAGE}`,
        400,
        "attachment_format_not_allowed",
      );
    }

    const maxBytes = maxBytesForConversationMime(file.mimetype);
    if (file.size <= 0 || file.size > maxBytes) {
      throw new AppError(
        IMAGE_ATTACHMENT_MIME_TYPES.has(file.mimetype)
          ? "Cada imagem deve ter no máximo 30MB."
          : "Cada documento deve ter no máximo 10MB.",
        400,
        "attachment_too_large",
      );
    }

    if (!hasValidSignature(extension, file.buffer)) {
      throw new AppError(
        "O conteúdo do arquivo não corresponde ao formato informado.",
        400,
        "attachment_content_mismatch",
      );
    }

    totalBytes += file.size;
  }

  if (totalBytes > MAX_CONVERSATION_MESSAGE_BYTES) {
    throw new AppError(
      "O total de anexos de uma Mensagem deve ser de no máximo 50MB.",
      400,
      "attachment_message_size_limit",
    );
  }
}
