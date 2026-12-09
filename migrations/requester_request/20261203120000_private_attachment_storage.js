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
 *
 * Para que o `down` restaure o estado anterior — e não apenas um basename
 * heurístico —, o caminho original de cada linha é registrado em um manifesto
 * oculto no diretório privado antes de qualquer arquivo ser movido.
 */

const ROLLBACK_MANIFEST = ".private-attachment-storage-rollback.json";

// A migration roda a partir do artefato de release, que não inclui `src/`.
// Estes helpers são o snapshot de `src/shared/storage/storagePaths.ts` que esta
// migration usa; mantenha-os locais em vez de importar a aplicação.
function resolveUploadDir(env = process.env) {
  return env.UPLOAD_DIR ?? "uploads";
}

function resolveAttachmentDir(env = process.env) {
  return env.ATTACHMENT_DIR ?? path.join(resolveUploadDir(env), "private");
}

function storageRoots() {
  const uploadRoot = path.resolve(resolveUploadDir());
  const privateRoot = path.resolve(resolveAttachmentDir());
  return { uploadRoot, privateRoot };
}

function manifestPath(privateRoot) {
  return path.join(privateRoot, ROLLBACK_MANIFEST);
}

function isPathRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function readManifest(privateRoot) {
  try {
    const raw = await fs.readFile(manifestPath(privateRoot), "utf8");
    const parsed = JSON.parse(raw);

    if (!isPathRecord(parsed)) {
      throw new Error(`Manifesto de rollback inválido: ${manifestPath(privateRoot)}`);
    }

    /** @type {Record<string, string>} */
    const manifest = {};
    for (const [attachmentId, filePath] of Object.entries(parsed)) {
      if (typeof filePath !== "string" || filePath.length === 0) {
        throw new Error(`Caminho original inválido no manifesto: ${attachmentId}`);
      }
      manifest[attachmentId] = filePath;
    }
    return manifest;
  } catch (error) {
    if (error?.code === "ENOENT") return {};
    throw error;
  }
}

async function writeManifest(privateRoot, manifest) {
  await fs.mkdir(privateRoot, { recursive: true });
  const destination = manifestPath(privateRoot);
  const temporary = `${destination}.tmp`;

  await fs.writeFile(temporary, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  await fs.rename(temporary, destination);
}

async function removeManifest(privateRoot) {
  await fs.rm(manifestPath(privateRoot), { force: true });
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

function legacyDestination(originalPath, uploadRoot) {
  const normalized = originalPath.replace(/\\/g, "/");

  if (normalized.startsWith("/uploads/")) {
    return path.resolve(uploadRoot, normalized.slice("/uploads/".length));
  }
  if (normalized.startsWith("uploads/")) {
    return path.resolve(uploadRoot, normalized.slice("uploads/".length));
  }
  if (path.isAbsolute(normalized)) {
    return path.resolve(normalized);
  }

  return path.resolve(uploadRoot, normalized.replace(/^\/+/, ""));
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

  if (rows.length > 0) {
    const manifest = await readManifest(privateRoot);

    for (const row of rows) {
      const attachmentId = String(row.attachment_id);
      if (!(attachmentId in manifest)) {
        manifest[attachmentId] = String(row.file_path);
      }
    }

    // Grava antes de mover: se o processo falhar no meio, o `down` ainda sabe
    // de onde cada arquivo veio.
    await writeManifest(privateRoot, manifest);
  }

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

  const manifest = await readManifest(privateRoot);
  const rows = await knex("attachments").select("attachment_id", "file_path");

  for (const row of rows) {
    const currentKey = String(row.file_path);
    const originalPath = manifest[String(row.attachment_id)] ?? path.basename(currentKey);
    const source = path.isAbsolute(currentKey)
      ? path.resolve(currentKey)
      : path.resolve(privateRoot, currentKey);

    await moveFile(source, legacyDestination(originalPath, uploadRoot));

    if (currentKey !== originalPath) {
      await knex("attachments")
        .where({ attachment_id: row.attachment_id })
        .update({ file_path: originalPath });
    }
  }

  await removeManifest(privateRoot);
}
