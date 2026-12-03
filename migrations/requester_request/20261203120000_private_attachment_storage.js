import fs from "node:fs/promises";
import path from "node:path";

/**
 * Move os anexos de solicitação/Pendência do diretório público de uploads para
 * o armazenamento privado (`ATTACHMENT_DIR`) e normaliza `attachments.file_path`
 * para uma chave relativa a esse diretório.
 *
 * O arquivo físico pode estar em um dos formatos legados:
 * - basename gravado pelo upload atual (`<uuid>.pdf`);
 * - caminho público antigo (`/uploads/<protocolo>/<arquivo>`);
 * - caminho absoluto (dados importados).
 *
 * A ausência do arquivo não interrompe a migration: o caminho é normalizado e o
 * download responderá 404. Isso cobre seeds e linhas cujo binário já se perdeu.
 */

function storageRoots() {
  const uploadRoot = path.resolve(process.env.UPLOAD_DIR ?? "uploads");
  const privateRoot = path.resolve(process.env.ATTACHMENT_DIR ?? path.join(uploadRoot, "private"));
  return { uploadRoot, privateRoot };
}

function legacyCandidates(filePath, uploadRoot, privateRoot) {
  const normalized = filePath.replace(/\\/g, "/");
  const withoutUploadsPrefix = normalized.replace(/^\/?uploads\/+/, "");
  const basename = path.basename(normalized);

  return [
    ...new Set([
      path.resolve(uploadRoot, withoutUploadsPrefix),
      path.resolve(uploadRoot, basename),
      path.resolve(privateRoot, basename),
      ...(path.isAbsolute(filePath) ? [path.resolve(filePath)] : []),
    ]),
  ];
}

async function moveFile(source, destination) {
  try {
    await fs.access(source);
  } catch {
    return false;
  }

  if (path.resolve(source) === path.resolve(destination)) return true;

  await fs.mkdir(path.dirname(destination), { recursive: true });

  try {
    await fs.rename(source, destination);
  } catch (error) {
    if (error?.code !== "EXDEV") throw error;
    await fs.copyFile(source, destination);
    await fs.unlink(source);
  }

  return true;
}

function privateKeyFor(attachmentId, filePath) {
  const extension = path.extname(String(filePath).replace(/\\/g, "/"));
  return `${attachmentId}${extension}`;
}

export async function up(knex) {
  const { uploadRoot, privateRoot } = storageRoots();
  await fs.mkdir(privateRoot, { recursive: true });

  const rows = await knex("attachments").select("attachment_id", "file_path");

  for (const row of rows) {
    const originalPath = String(row.file_path);
    const key = privateKeyFor(row.attachment_id, originalPath);
    const destination = path.join(privateRoot, key);

    for (const candidate of legacyCandidates(originalPath, uploadRoot, privateRoot)) {
      if (await moveFile(candidate, destination)) break;
    }

    if (originalPath !== key) {
      await knex("attachments")
        .where({ attachment_id: row.attachment_id })
        .update({ file_path: key });
    }
  }
}

export async function down(knex) {
  const { uploadRoot, privateRoot } = storageRoots();
  await fs.mkdir(uploadRoot, { recursive: true });

  const rows = await knex("attachments").select("attachment_id", "file_path");

  for (const row of rows) {
    const currentKey = String(row.file_path);
    const source = path.isAbsolute(currentKey)
      ? path.resolve(currentKey)
      : path.resolve(privateRoot, currentKey);
    const key = path.basename(currentKey);

    await moveFile(source, path.join(uploadRoot, key));

    if (currentKey !== key) {
      await knex("attachments")
        .where({ attachment_id: row.attachment_id })
        .update({ file_path: key });
    }
  }
}
