import { AppError } from "../errors/AppError.ts";
import { createRateLimiter } from "./rateLimit.ts";

/**
 * Política única da prova de identidade pública: 10 tentativas / 10 minutos por
 * IP + protocolo. O limite é compartilhado entre a verificação e o download
 * público para que a identidade não possa ser testada em dois endpoints.
 */
const limiter = createRateLimiter({ windowMs: 10 * 60 * 1000, limit: 10 });

export const PUBLIC_IDENTITY_RATE_LIMIT_ERROR =
  "Muitas tentativas. Tente novamente em alguns minutos.";

export function publicIdentityRateLimitKey(ip: string | undefined, protocol: string): string {
  return `${ip ?? "unknown"}:${protocol.trim().toLowerCase()}`;
}

/**
 * Consome uma tentativa da verificação pública, onde todas contam — válidas ou
 * não. Retorna `false` quando o bucket já está esgotado.
 */
export function consumePublicIdentityAttempt(ip: string | undefined, protocol: string): boolean {
  return limiter.checkRateLimit(publicIdentityRateLimitKey(ip, protocol));
}

/**
 * Executa a prova de identidade contando somente falhas: download legítimo não
 * consome o bucket. A tentativa que atinge o limite ainda recebe o erro da
 * prova; a seguinte é bloqueada com `429`.
 */
export async function withPublicIdentityFailureLimit<T>(
  ip: string | undefined,
  protocol: string,
  proveIdentity: () => Promise<T>,
): Promise<T> {
  const key = publicIdentityRateLimitKey(ip, protocol);

  if (limiter.isRateLimited(key)) {
    throw new AppError(PUBLIC_IDENTITY_RATE_LIMIT_ERROR, 429);
  }

  try {
    return await proveIdentity();
  } catch (error) {
    if (error instanceof AppError && error.statusCode === 401) {
      limiter.recordAttempt(key);
    }
    throw error;
  }
}

/** Limpa o estado em processo; usado pela suíte para isolar os casos. */
export function clearPublicIdentityRateLimit(): void {
  limiter.clearRateLimit();
}
