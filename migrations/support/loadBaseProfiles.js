import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * Carrega a aplicação da matriz de perfis base a partir do código-fonte em
 * desenvolvimento/teste e do build em produção.
 *
 * O artefato de deploy leva apenas `dist` (e `migrations`), não `src`. O
 * import dinâmico mantém a migration funcionando nos dois ambientes sem
 * duplicar a matriz ou exigir o envio de `src` para o servidor.
 */
const sourceModule = new URL("../../src/bootstrap/baseProfiles.ts", import.meta.url);
const builtModule = new URL("../../dist/bootstrap/baseProfiles.js", import.meta.url);
const moduleUrl = existsSync(fileURLToPath(sourceModule)) ? sourceModule : builtModule;

const { applyBaseProfiles } = await import(moduleUrl.href);

export { applyBaseProfiles };
