import { beforeEach } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { clearPublicIdentityRateLimit } from "../../src/shared/middleware/publicIdentityRateLimit.ts";

// Cada caso começa com o cache e o rate-limit frios: os repositories mockados
// mudam entre testes e uma entrada vazada faria o comportamento depender da
// ordem. O protocolo determinístico repete após o reset do banco, então o
// limitador em processo também precisa ser limpo.
beforeEach(() => {
  clearAllCaches();
  clearPublicIdentityRateLimit();
});
