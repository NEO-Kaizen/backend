import path from "node:path";

/**
 * Caminhos de armazenamento compartilhados por runtime, migrations e seeds.
 *
 * O diretório privado é opcional; sem `ATTACHMENT_DIR`, os anexos ficam em
 * `UPLOAD_DIR/private`, separados dos assets públicos servidos por `/uploads`.
 */
export function resolveUploadDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.UPLOAD_DIR ?? "uploads";
}

export function resolveAttachmentDir(env: NodeJS.ProcessEnv = process.env): string {
  return env.ATTACHMENT_DIR ?? path.join(resolveUploadDir(env), "private");
}
