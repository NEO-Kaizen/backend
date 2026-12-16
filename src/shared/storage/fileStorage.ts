import fs from "node:fs";
import { randomUUID, webcrypto } from "node:crypto";
import path from "node:path";
import Config from "../../configs.ts";
import { AppError } from "../errors/AppError.ts";
import { resolvePrivateStoragePath } from "./storagePaths.ts";

export interface SavedAttachment {
  fileName: string; // nome original do arquivo
  mimeType: string; // MIME detectado no upload
  sizeBytes: number; // tamanho em bytes
  contentHash: string | null; // SHA-256 hexadecimal quando solicitado
  storageKey: string; // chave relativa persistida no banco (basename)
  storagePath: string; // caminho absoluto em disco — uso interno, nunca exposto na API
}

/** SHA-256 assíncrono do binário, usado pelo snapshot canônico da Auditoria. */
async function hashContent(buffer: Buffer): Promise<string> {
  const digest = await webcrypto.subtle.digest("SHA-256", new Uint8Array(buffer));
  return Buffer.from(digest).toString("hex");
}

export interface SaveFilesOptions {
  /** Calcula o SHA-256 apenas para os fluxos que persistem `content_hash`. */
  readonly hashContent?: boolean;
}

export async function saveFiles(
  // Ponto de melhoria: criptografar os arquivos
  files: Express.Multer.File[],
  targetDir: string = Config.ATTACHMENT_DIR,
  filenamePrefixes: Array<string | undefined> = [],
  options: SaveFilesOptions = {},
): Promise<SavedAttachment[]> {
  if (files.length === 0) return [];

  const dir = path.resolve(targetDir);
  await fs.promises.mkdir(dir, { recursive: true });

  const saved: SavedAttachment[] = [];
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      if (!file) continue;
      const prefix = filenamePrefixes[i];
      const filename = `${prefix ? `${prefix}-` : ""}${randomUUID()}${path.extname(file.originalname)}`;
      const storagePath = path.join(dir, filename);
      saved.push({
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        contentHash: options.hashContent ? await hashContent(file.buffer) : null,
        storageKey: filename,
        storagePath,
      });
      await fs.promises.writeFile(storagePath, file.buffer);
    }
  } catch (err) {
    try {
      await removeFiles(saved);
    } catch (cleanupError) {
      throw new AggregateError(
        [err, cleanupError],
        "File upload failed and partial files could not be removed.",
        { cause: cleanupError },
      );
    }
    throw err;
  }

  return saved;
}

/** Prefixo legado de `attachments.file_path` (seeds antigos gravavam a URL estática). */
const LEGACY_PUBLIC_PREFIX = /^\/?uploads\//;

/**
 * Caminho absoluto de um arquivo persistido, a partir da chave gravada no banco.
 *
 * Aceita a chave atual (basename gerado por `saveFiles`) e o formato legado
 * `/uploads/<subdir>/<arquivo>`. Devolve `null` quando a chave escaparia do
 * diretório de armazenamento (path traversal) — a chave é tratada como dado
 * não confiável mesmo vindo do banco.
 */
export function resolveStoredFilePath(
  storageKey: string,
  baseDir: string = Config.UPLOAD_DIR,
): string | null {
  const root = path.resolve(baseDir);
  const relativeKey = storageKey.replace(LEGACY_PUBLIC_PREFIX, "");
  if (relativeKey === "" || path.isAbsolute(relativeKey)) return null;

  const resolved = path.resolve(root, relativeKey);
  return resolved.startsWith(root + path.sep) ? resolved : null;
}

export async function removeFiles(saved: SavedAttachment[]): Promise<void> {
  const results = await Promise.allSettled(
    saved.map((attachment) => fs.promises.rm(attachment.storagePath, { force: true })),
  );
  const failures = results.filter(
    (result): result is PromiseRejectedResult => result.status === "rejected",
  );
  if (failures.length > 0) {
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      "One or more uploaded files could not be removed.",
    );
  }
}

/**
 * Resolve a chave persistida em `attachments.file_path` para o caminho absoluto
 * dentro do armazenamento privado. A chave nunca é usada como URL pública.
 *
 * Normaliza separadores e remove barras iniciais para manter a chave relativa;
 * rejeita traversal (`..`), chave vazia e escape do diretório privado com o
 * mesmo 404 genérico do download.
 */
export function resolvePrivateAttachmentPath(storageKey: string): string {
  const resolved = resolvePrivateStoragePath(Config.ATTACHMENT_DIR, storageKey);
  if (resolved === null) {
    throw new AppError("Anexo não encontrado", 404);
  }

  return resolved;
}
