import fs from "node:fs";
import { randomUUID, webcrypto } from "node:crypto";
import path from "node:path";
import Config from "../../configs.ts";
import { AppError } from "../errors/AppError.ts";

export interface SavedAttachment {
  fileName: string; // nome original do arquivo
  mimeType: string; // MIME detectado no upload
  sizeBytes: number; // tamanho em bytes
  contentHash: string; // SHA-256 do binário, em hexadecimal
  storageKey: string; // chave relativa persistida no banco (basename)
  storagePath: string; // caminho absoluto em disco — uso interno, nunca exposto na API
}

/** SHA-256 assíncrono do binário, usado pelo snapshot canônico da Auditoria. */
async function hashContent(buffer: Buffer): Promise<string> {
  const digest = await webcrypto.subtle.digest("SHA-256", new Uint8Array(buffer));
  return Buffer.from(digest).toString("hex");
}

export async function saveFiles(
  // Ponto de melhoria: criptografar os arquivos
  files: Express.Multer.File[],
  targetDir: string = Config.ATTACHMENT_DIR,
  filenamePrefixes: Array<string | undefined> = [],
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
      await fs.promises.writeFile(storagePath, file.buffer);
      saved.push({
        fileName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        contentHash: await hashContent(file.buffer),
        storageKey: filename,
        storagePath,
      });
    }
  } catch (err) {
    await removeFiles(saved);
    throw err;
  }

  return saved;
}

export async function removeFiles(saved: SavedAttachment[]): Promise<void> {
  await Promise.allSettled(
    saved.map((attachment) => fs.promises.rm(attachment.storagePath, { force: true })),
  );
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
  const privateRoot = path.resolve(Config.ATTACHMENT_DIR);
  const normalizedKey = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(privateRoot, normalizedKey);
  const relative = path.relative(privateRoot, resolved);

  if (
    normalizedKey === "" ||
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    throw new AppError("Anexo não encontrado", 404);
  }

  return resolved;
}
