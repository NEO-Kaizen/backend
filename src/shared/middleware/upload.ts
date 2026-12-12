import type { NextFunction, Request, Response } from "express";
import multer, { MulterError } from "multer";
import path from "node:path";
import {
  CONVERSATION_ATTACHMENT_FORMATS_MESSAGE,
  IMAGE_ATTACHMENT_MIME_TYPES,
  isConversationAttachmentAllowed,
  MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE,
  MAX_CONVERSATION_IMAGE_BYTES,
  MAX_CONVERSATION_MESSAGE_BYTES,
  maxBytesForConversationMime,
} from "../attachments/attachmentRules.ts";
import { AppError } from "../../shared/errors/AppError.ts";

export const ALLOWED_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png",
  "image/jpeg",
]);

export const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".xlsx", ".png", ".jpg", ".jpeg"]);

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENT_COUNT = 5;
const MAX_FIELD_SIZE_BYTES = 2 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_ATTACHMENT_COUNT,
    fieldSize: MAX_FIELD_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    // MIME declarado pelo cliente não basta: um `.html` com
    // `application/pdf` seria servido depois em `/uploads`. Valida a extensão
    // contra a mesma lista de formatos aceitos.
    if (!ALLOWED_MIMES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(extension)) {
      cb(
        new AppError("Formato de arquivo não permitido. Aceitos: PDF, DOCX, XLSX, PNG e JPG.", 400),
      );
      return;
    }
    cb(null, true);
  },
});

const multerFields = upload.fields([
  { name: "payload", maxCount: 1 },
  { name: "attachments", maxCount: MAX_ATTACHMENT_COUNT },
]);

// Mapeia erros do multer para o envelope 400 do contrato
// (LIMIT_FILE_SIZE, LIMIT_FILE_COUNT, LIMIT_UNEXPECTED_FILE).
const MULTIPART_ERROR_MESSAGES: Record<string, string> = {
  LIMIT_FILE_SIZE: "Cada anexo deve ter no máximo 10MB.",
  LIMIT_FILE_COUNT: "Máximo de 5 anexos por solicitação.",
  LIMIT_UNEXPECTED_FILE: "Parte de arquivo inesperada na requisição.",
};

export function uploadFields(req: Request, res: Response, next: NextFunction): void {
  multerFields(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof MulterError) {
      next(
        new AppError(
          MULTIPART_ERROR_MESSAGES[err.code] ?? "Erro ao processar o upload dos anexos.",
          400,
        ),
      );
      return;
    }
    next(err);
  });
}

const MAX_CONVERSATION_TEXT_FIELD_BYTES = 16 * 1024;

/**
 * Storage de memória com teto acumulado por requisição. O `memoryStorage` do
 * multer guardaria até 30MB × 5 (~150MB) antes do service recusar o total de
 * 50MB; aqui o stream é interrompido ao ultrapassar o limite do tipo ou o
 * total da Mensagem.
 */
function createConversationStorage(): multer.StorageEngine {
  let totalBytes = 0;

  return {
    _handleFile(_req, file, callback): void {
      const chunks: Buffer[] = [];
      let fileBytes = 0;
      let finished = false;

      const fail = (message: string, code: string): void => {
        if (finished) return;
        finished = true;
        chunks.length = 0;
        callback(new AppError(message, 400, code));
        file.stream.resume();
      };

      file.stream.on("data", (chunk: Buffer | string) => {
        if (finished) return;

        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        fileBytes += buffer.length;
        totalBytes += buffer.length;

        if (fileBytes > maxBytesForConversationMime(file.mimetype)) {
          fail(
            IMAGE_ATTACHMENT_MIME_TYPES.has(file.mimetype)
              ? "Cada imagem deve ter no máximo 30MB."
              : "Cada documento deve ter no máximo 10MB.",
            "attachment_too_large",
          );
          return;
        }

        if (totalBytes > MAX_CONVERSATION_MESSAGE_BYTES) {
          fail(
            "O total de anexos de uma Mensagem deve ser de no máximo 50MB.",
            "attachment_message_size_limit",
          );
          return;
        }

        chunks.push(buffer);
      });

      file.stream.on("end", () => {
        if (finished) return;
        finished = true;

        if (fileBytes === 0) {
          callback(new AppError("O arquivo enviado está vazio.", 400, "attachment_empty"));
          return;
        }

        callback(undefined, { buffer: Buffer.concat(chunks, fileBytes), size: fileBytes });
      });

      file.stream.on("error", (error) => {
        if (finished) return;
        finished = true;
        callback(error);
      });
    },

    _removeFile(_req, _file, callback): void {
      callback(null);
    },
  };
}

const CONVERSATION_MULTIPART_ERROR_MESSAGES: Record<string, { message: string; code: string }> = {
  LIMIT_FILE_SIZE: { message: "Cada anexo deve ter no máximo 30MB.", code: "attachment_too_large" },
  LIMIT_FILE_COUNT: {
    message: `Uma Mensagem aceita no máximo ${MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE} anexos.`,
    code: "attachment_count_limit",
  },
  LIMIT_UNEXPECTED_FILE: {
    message: "Parte de arquivo inesperada na requisição.",
    code: "attachment_unexpected_field",
  },
};

/**
 * Aceita JSON (texto puro) ou multipart (texto + arquivos) na mesma rota da
 * Conversa. O multer só roda em multipart; JSON segue para o `express.json`.
 */
export function uploadConversationFiles(req: Request, res: Response, next: NextFunction): void {
  if (!req.is("multipart/form-data")) {
    next();
    return;
  }

  const upload = multer({
    storage: createConversationStorage(),
    limits: {
      fileSize: MAX_CONVERSATION_IMAGE_BYTES,
      files: MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE,
      fieldSize: MAX_CONVERSATION_TEXT_FIELD_BYTES,
    },
    fileFilter: (_req, file, cb) => {
      if (!isConversationAttachmentAllowed(file)) {
        cb(
          new AppError(
            `Formato de arquivo não permitido. ${CONVERSATION_ATTACHMENT_FORMATS_MESSAGE}`,
            400,
            "attachment_format_not_allowed",
          ),
        );
        return;
      }
      cb(null, true);
    },
  });

  const fields = upload.fields([
    { name: "content", maxCount: 1 },
    { name: "removeAttachmentIds", maxCount: 1 },
    { name: "attachments", maxCount: MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE },
  ]);

  fields(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof MulterError) {
      const mapped = CONVERSATION_MULTIPART_ERROR_MESSAGES[err.code];
      next(
        new AppError(
          mapped?.message ?? "Erro ao processar o upload dos anexos.",
          400,
          mapped?.code ?? "attachment_upload_failed",
        ),
      );
      return;
    }
    next(err);
  });
}

export function conversationFilesFromRequest(req: Request): Express.Multer.File[] {
  const files = req.files;

  if (!files) return [];
  if (Array.isArray(files)) return files;

  return files.attachments ?? [];
}
