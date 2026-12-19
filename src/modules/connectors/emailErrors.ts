import { EmailDeliveryError } from "../../shared/email/smtpClient.ts";
import type { ConnectorErrorKind } from "../DTOs/connectors/EmailConnector.dto.ts";

/**
 * Classificação estruturada de erro do provedor externo (RF31).
 *
 * Só falha transitória (timeout, conexão, 4xx, rate limit) reenvia. Falha de
 * autenticação (SMTP 530/535) ou de decifragem é credencial inválida: não
 * reenvia, muda o estado do Conector e dispara o alerta de invalidade.
 */

export type DeliveryFailureKind = "transient" | "permanent";

export interface FailureClassification {
  readonly kind: ConnectorErrorKind;
  readonly isTransient: boolean;
  readonly isCredentialFailure: boolean;
}

export function classifyDeliveryError(error: unknown): DeliveryFailureKind {
  return classifyFailure(error).isTransient ? "transient" : "permanent";
}

export function classifyFailure(error: unknown): FailureClassification {
  if (error instanceof EmailDeliveryError) {
    if (error.smtpCode === 530 || error.smtpCode === 535) {
      return { kind: "auth", isTransient: false, isCredentialFailure: true };
    }
    return {
      kind: error.isTransient ? "transient" : "provider",
      isTransient: error.isTransient,
      isCredentialFailure: false,
    };
  }

  if (error instanceof Error) {
    if (error.message.includes("decifrar a credencial")) {
      return { kind: "auth", isTransient: false, isCredentialFailure: true };
    }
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
    if (transientCodes.has(code)) {
      return { kind: "transient", isTransient: true, isCredentialFailure: false };
    }
  }

  return { kind: "provider", isTransient: false, isCredentialFailure: false };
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
