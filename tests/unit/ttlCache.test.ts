import { describe, expect, it, vi } from "vitest";
import { createTtlCache } from "../../src/shared/cache/ttlCache.ts";

function deferred<T>() {
  let settle: ((value: T) => void) | undefined;
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });

  return {
    promise,
    resolve(value: T): void {
      if (!settle) {
        throw new Error("deferred usado antes da promise ser criada");
      }
      settle(value);
    },
  };
}

describe("createTtlCache", () => {
  it("serve do cache dentro do TTL e recarrega depois de expirar", async () => {
    let now = 1_000;
    const cache = createTtlCache({ now: () => now });
    const loader = vi.fn(async () => "valor");

    await expect(cache.getOrLoad("chave", 500, loader)).resolves.toBe("valor");
    now = 1_499;
    await expect(cache.getOrLoad("chave", 500, loader)).resolves.toBe("valor");
    expect(loader).toHaveBeenCalledTimes(1);

    now = 1_500;
    await expect(cache.getOrLoad("chave", 500, loader)).resolves.toBe("valor");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("compartilha a mesma promise entre chamadas concorrentes (single-flight)", async () => {
    const cache = createTtlCache();
    const pending = deferred<string>();
    const loader = vi.fn(() => pending.promise);

    const first = cache.getOrLoad("chave", 1_000, loader);
    const second = cache.getOrLoad("chave", 1_000, loader);

    pending.resolve("valor");

    await expect(first).resolves.toBe("valor");
    await expect(second).resolves.toBe("valor");
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("invalidate força uma nova carga da chave", async () => {
    const cache = createTtlCache();
    const loader = vi.fn(async () => "valor");

    await cache.getOrLoad("chave", 1_000, loader);
    cache.invalidate("chave");
    await cache.getOrLoad("chave", 1_000, loader);

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("invalidatePrefix remove apenas as chaves do prefixo", async () => {
    const cache = createTtlCache();
    const authLoader = vi.fn(async () => "auth");
    const portalLoader = vi.fn(async () => "portal");

    await cache.getOrLoad("auth:user:1", 1_000, authLoader);
    await cache.getOrLoad("portal:config", 1_000, portalLoader);

    cache.invalidatePrefix("auth:");

    await cache.getOrLoad("auth:user:1", 1_000, authLoader);
    await cache.getOrLoad("portal:config", 1_000, portalLoader);

    expect(authLoader).toHaveBeenCalledTimes(2);
    expect(portalLoader).toHaveBeenCalledTimes(1);
  });

  it("clear remove todas as entradas", async () => {
    const cache = createTtlCache();
    const loader = vi.fn(async () => "valor");

    await cache.getOrLoad("a", 1_000, loader);
    await cache.getOrLoad("b", 1_000, loader);
    cache.clear();
    await cache.getOrLoad("a", 1_000, loader);

    expect(loader).toHaveBeenCalledTimes(3);
  });

  it("isEnabled=false executa sempre o loader", async () => {
    const cache = createTtlCache({ isEnabled: () => false });
    const loader = vi.fn(async () => "valor");

    await cache.getOrLoad("chave", 1_000, loader);
    await cache.getOrLoad("chave", 1_000, loader);

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("não grava o resultado quando o loader falha", async () => {
    const cache = createTtlCache();
    const loader = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("banco indisponível"))
      .mockResolvedValueOnce("valor");

    await expect(cache.getOrLoad("chave", 1_000, loader)).rejects.toThrow("banco indisponível");
    await expect(cache.getOrLoad("chave", 1_000, loader)).resolves.toBe("valor");

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("não grava resultado de carga iniciada antes de uma invalidação", async () => {
    const cache = createTtlCache();
    const firstLoad = deferred<string>();

    const first = cache.getOrLoad("chave", 1_000, () => firstLoad.promise);
    cache.invalidate("chave");

    firstLoad.resolve("valor antigo");
    await expect(first).resolves.toBe("valor antigo");

    await expect(cache.getOrLoad("chave", 1_000, async () => "valor novo")).resolves.toBe(
      "valor novo",
    );
  });

  it("respeita shouldCache e não grava valores recusados", async () => {
    const cache = createTtlCache();
    let attempt = 0;
    const loader = vi.fn(async (): Promise<string | undefined> => {
      attempt += 1;
      return attempt === 1 ? undefined : "valor";
    });
    const options = { shouldCache: (value: string | undefined) => value !== undefined };

    await expect(cache.getOrLoad("chave", 1_000, loader, options)).resolves.toBeUndefined();
    await expect(cache.getOrLoad("chave", 1_000, loader, options)).resolves.toBe("valor");

    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("TTL não positivo ignora o cache", async () => {
    const cache = createTtlCache();
    const loader = vi.fn(async () => "valor");

    await cache.getOrLoad("chave", 0, loader);
    await cache.getOrLoad("chave", 0, loader);

    expect(loader).toHaveBeenCalledTimes(2);
  });
});
