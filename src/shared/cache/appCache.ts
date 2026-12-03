import Config from "../../configs.ts";
import { createTtlCache, type TtlCache } from "./ttlCache.ts";

/**
 * Cache unico do processo. As chaves sao namespaced pelos donos:
 * `auth:user:*`, `rbac:profile:*` e `portal:*`.
 *
 * `CACHE_ENABLED=false` desliga o cache sem mudar os call sites; os testes
 * limpam as entradas entre casos com `clearAllCaches`.
 */
export const appCache: TtlCache = createTtlCache({
  isEnabled: () => Config.CACHE_ENABLED,
});

/** Remove todas as entradas — reset entre testes. */
export function clearAllCaches(): void {
  appCache.clear();
}
