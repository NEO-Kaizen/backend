import { beforeEach } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";

// Cada caso comeca com o cache frio: os repositories mockados mudam entre
// testes e uma entrada vazada faria o comportamento depender da ordem.
beforeEach(() => {
  clearAllCaches();
});
