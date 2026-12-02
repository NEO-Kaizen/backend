/**
 * Cache TTL em processo, com invalidação explícita e single-flight.
 *
 * A fonte de verdade continua no banco: o cache só evita leituras repetidas
 * dentro da janela de TTL. Toda escrita que muda o valor precisa invalidar a
 * chave (ou o prefixo) depois do commit — a invalidação é o mecanismo primário,
 * o TTL é a rede de segurança.
 *
 * A implementação é deliberadamente pequena e sem dependência externa: a
 * implantação atual é um processo por ambiente. O contrato `TtlCache` permite
 * trocar por um adaptador Redis sem tocar nos call sites.
 */

export interface TtlCacheOptions {
  /** Relógio injetável para testes; default `Date.now`. */
  now?: () => number;
  /** Liga/desliga o cache sem mudar os call sites. Default: sempre ligado. */
  isEnabled?: () => boolean;
}

export interface GetOrLoadOptions<T> {
  /**
   * Decide se o resultado do loader pode entrar no cache. O default cacheia
   * qualquer valor resolvido; use para representar ausência sem transformar
   * um miss em hit (ex.: `auth:user:<id>` inexistente).
   */
  shouldCache?: (value: T) => boolean;
}

export interface TtlCache {
  /**
   * Devolve o valor em cache ou executa `loader` uma única vez para a chave.
   * Chamadas concorrentes para a mesma chave compartilham a mesma promise.
   */
  getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
    options?: GetOrLoadOptions<T>,
  ): Promise<T>;
  /** Remove uma chave e invalida cargas em andamento que ainda não gravaram. */
  invalidate(key: string): void;
  /** Remove todas as chaves com o prefixo informado. */
  invalidatePrefix(prefix: string): void;
  /** Remove todas as entradas — usado no reset entre testes. */
  clear(): void;
}

interface CacheEntry {
  readonly value: unknown;
  readonly expiresAt: number;
}

export function createTtlCache(options: TtlCacheOptions = {}): TtlCache {
  const now = options.now ?? Date.now;
  const isEnabled = options.isEnabled ?? (() => true);

  const entries = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<unknown>>();

  // Qualquer invalidacao avanca a epoca. Uma carga iniciada antes dela nao
  // grava o resultado, mesmo que a chave tenha sido removida e recarregada.
  let epoch = 0;

  function invalidateKey(key: string): void {
    const removedEntry = entries.delete(key);
    const removedInFlight = inFlight.delete(key);

    if (removedEntry || removedInFlight) {
      epoch += 1;
    }
  }

  return {
    async getOrLoad<T>(
      key: string,
      ttlMs: number,
      loader: () => Promise<T>,
      options?: GetOrLoadOptions<T>,
    ): Promise<T> {
      if (!isEnabled() || !Number.isFinite(ttlMs) || ttlMs <= 0) {
        return loader();
      }

      const currentTime = now();
      const entry = entries.get(key);

      if (entry && entry.expiresAt > currentTime) {
        return entry.value as T;
      }

      if (entry) {
        entries.delete(key);
      }

      const pending = inFlight.get(key);

      if (pending) {
        return pending as Promise<T>;
      }

      const startEpoch = epoch;
      const promise: Promise<T> = loader()
        .then((value) => {
          const shouldCache = options?.shouldCache?.(value) ?? true;

          if (epoch === startEpoch && shouldCache) {
            entries.set(key, { value, expiresAt: now() + ttlMs });
          }

          return value;
        })
        .finally(() => {
          if (inFlight.get(key) === promise) {
            inFlight.delete(key);
          }
        });

      inFlight.set(key, promise);

      return promise;
    },

    invalidate(key: string): void {
      invalidateKey(key);
    },

    invalidatePrefix(prefix: string): void {
      const keys = new Set([...entries.keys(), ...inFlight.keys()]);

      for (const key of keys) {
        if (key.startsWith(prefix)) {
          invalidateKey(key);
        }
      }
    },

    clear(): void {
      entries.clear();
      inFlight.clear();
      epoch += 1;
    },
  };
}
