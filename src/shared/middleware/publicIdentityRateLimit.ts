import { createRateLimiter } from "./rateLimit.ts";

/**
 * Política única da prova de identidade pública: 10 tentativas / 10 minutos por
 * IP + protocolo. O limite é compartilhado entre a verificação e o download
 * público para que a identidade não possa ser testada em dois endpoints.
 */
const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, limit: 10 });

export function publicIdentityRateLimitKey(ip: string | undefined, protocol: string): string {
  return `${ip ?? "unknown"}:${protocol.trim().toLowerCase()}`;
}

export function checkPublicIdentityRateLimit(ip: string | undefined, protocol: string): boolean {
  return limiter.checkRateLimit(publicIdentityRateLimitKey(ip, protocol));
}

/** Limpa o estado em processo; usado pela suíte para isolar os casos. */
export function clearPublicIdentityRateLimit(): void {
  limiter.clearRateLimit();
}
