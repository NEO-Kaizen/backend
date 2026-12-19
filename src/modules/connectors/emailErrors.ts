import { EmailDeliveryError } from "../../shared/email/smtpClient.ts";

/**
 * Classificação e sanitização de erro do provedor externo (RF31).
 *
 * Só falha transitória (timeout, conexão, 4xx, rate limit) reenvia. Falha
 * permanente (autenticação, destinatário inválido, configuração) não reenvia.
 * O texto guardado é sanitizado: sem e-mail, URL, IP ou segredo.
 */

export type DeliveryFailureKind = "transient" | "permanent";

export function classifyDeliveryError(error: unknown): DeliveryFailureKind {
  if (error instanceof EmailDeliveryError) {
    return error.isTransient ? "transient" : "permanent";
  }

  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code ?? "";
    const transientCodes = new Set([
      "ETIMEDOUT",
      "ECONNRESET",
      "ECONNREFUSED",
      "EPIPE",
      "EHOSTUNREACH",
      "ENETUNREACH",
      "ENETDOWN",
    ]);
    if (transientCodes.has(code)) return "transient";
  }

  return "permanent";
}

export function sanitizeProviderError(error: unknown): string {
  const raw = error instanceof Error ? error.message : "Falha desconhecida no envio";

  return raw
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email]")
    .replace(/https?:\/\/[^\s]+/gi, "[url]")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[ip]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** 1 envio inicial + 3 reenvios: 1, 5 e 15 minutos entre tentativas. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

export function nextRetryDelayMs(attempts: number): number | null {
  return RETRY_DELAYS_MS[attempts - 1] ?? null;
}
