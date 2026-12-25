type RateLimitOptions = {
  windowMs: number;
  limit: number;
  keyGenerator?: (key: string) => string;
};

export function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, limit, keyGenerator } = options;
  const buckets = new Map<string, number[]>();

  function normalizedKey(key: string): string {
    return keyGenerator ? keyGenerator(key) : key;
  }

  function recentAttempts(normalized: string, now: number): number[] {
    const recent = (buckets.get(normalized) ?? []).filter((t) => now - t < windowMs);
    buckets.set(normalized, recent);
    return recent;
  }

  /** O bucket já esgotou o limite? Não consome tentativa. */
  function isRateLimited(key: string): boolean {
    return recentAttempts(normalizedKey(key), Date.now()).length >= limit;
  }

  /** Registra uma tentativa sem decidir se ela pode prosseguir. */
  function recordAttempt(key: string): void {
    const normalized = normalizedKey(key);
    const now = Date.now();
    const recent = recentAttempts(normalized, now);
    recent.push(now);
    buckets.set(normalized, recent);
  }

  function checkRateLimit(key: string): boolean {
    if (isRateLimited(key)) return false;
    recordAttempt(key);
    return true;
  }

  function clearRateLimit(): void {
    buckets.clear();
  }

  /** Remove chaves cuja janela expirou sem nova tentativa. */
  function cleanup(): void {
    const now = Date.now();
    for (const [key, attempts] of buckets) {
      const recent = attempts.filter((time) => now - time < windowMs);
      if (recent.length === 0) buckets.delete(key);
      else buckets.set(key, recent);
    }
  }

  return { checkRateLimit, isRateLimited, recordAttempt, clearRateLimit, cleanup };
}
