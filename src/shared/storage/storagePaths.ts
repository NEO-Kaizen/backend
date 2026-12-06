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

/**
 * Resolve uma chave relativa dentro do diretório privado. Normaliza separadores
 * e remove barras iniciais; devolve `null` para chave vazia, traversal ou
 * escape do diretório. Compartilhado por runtime e migrations.
 */
export function resolvePrivateStoragePath(root: string, storageKey: string): string | null {
  const privateRoot = path.resolve(root);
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
    return null;
  }

  return resolved;
}
