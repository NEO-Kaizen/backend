import { AppError } from "../../shared/errors/AppError.ts";
import { EmailDeliveryError } from "../../shared/email/smtpClient.ts";
import type { ConnectorErrorKind } from "../DTOs/connectors/EmailConnector.dto.ts";

/** Códigos SMTP de autenticação inválida. */
export const AUTH_REJECTION_CODES = [530, 535] as const;

/** Teto do erro sanitizado gravado no registro de entregas. */
export const MAX_SANITIZED_ERROR_LENGTH = 300;

/** Códigos de rede que indicam falha transitória (retentativa). */
const TRANSIENT_ERROR_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EPIPE",
  "EHOSTUNREACH",
  "ENETUNREACH",
  "ENETDOWN",
]);

/**
 * Classificação estruturada de erro do provedor externo (RF31).
 *
 * Só falha transitória (timeout, conexão, 4xx, rate limit) reenvia. Falha de
 * autenticação (SMTP 530/535) ou de decifragem é credencial inválida: não
 * reenvia, muda o estado do Conector e dispara o alerta de invalidade.
 */

export interface FailureClassification {
  readonly kind: ConnectorErrorKind;
  readonly isTransient: boolean;
  readonly isCredentialFailure: boolean;
  /** O servidor pode ter aceito a mensagem; não reenviar automaticamente. */
  readonly isAmbiguous?: boolean;
}

export function classifyFailure(error: unknown): FailureClassification {
  if (error instanceof EmailDeliveryError) {
    if (error.afterData) {
      return {
        kind: "provider",
        isTransient: false,
        isCredentialFailure: false,
        isAmbiguous: true,
      };
    }
    if (error.smtpCode !== null && AUTH_REJECTION_CODES.some((code) => code === error.smtpCode)) {
      return { kind: "auth", isTransient: false, isCredentialFailure: true };
    }
    return {
      kind: error.isTransient ? "transient" : "provider",
      isTransient: error.isTransient,
      isCredentialFailure: false,
    };
  }

  if (
    error instanceof AppError &&
    (error.code === "connector_credential_undecryptable" ||
      error.code === "connector_encryption_key_invalid")
  ) {
    return { kind: "auth", isTransient: false, isCredentialFailure: true };
  }

  if (error instanceof Error) {
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (TRANSIENT_ERROR_CODES.has(code)) {
      return { kind: "transient", isTransient: true, isCredentialFailure: false };
    }
  }

  return { kind: "provider", isTransient: false, isCredentialFailure: false };
}

/**
 * Mensagens fechadas por classificação: o texto livre do provedor nunca é
 * persistido, evitando e-mail, URL, IP, hostname ou segredo no registro.
 */
export function sanitizeProviderError(error: unknown): string {
  const classification = classifyFailure(error);
  let message: string;

  if (error instanceof EmailDeliveryError && error.afterData) {
    message = "Resultado da entrega após DATA desconhecido; verificar antes de reprocessar.";
  } else if (error instanceof EmailDeliveryError && error.smtpCode !== null) {
    message = `Falha SMTP ${classification.kind} (código ${error.smtpCode}).`;
  } else if (error instanceof AppError) {
    // Nunca persiste `error.message`: detalhes internos (SQL, tabela, host)
    // não podem vazar para `last_error` nem para o registro de tentativas.
    const closed: Record<string, string> = {
      connector_credential_undecryptable: "Credencial do Conector não pôde ser decifrada.",
      connector_encryption_key_invalid: "Chave-mestra dos Conectores inválida.",
      connector_payload_invalid: "Payload ou Evento da Operação fora da Allowlist.",
      connector_incomplete: "Configuração do Conector incompleta.",
    };
    message = (error.code && closed[error.code]) || "Falha ao preparar o envio no Conector.";
  } else if (error instanceof Error && "code" in error && typeof error.code === "string") {
    message = `Falha de conexão ${classification.kind} (${error.code}).`;
  } else {
    message = classification.isTransient
      ? "Falha transitória no provedor externo."
      : "Falha permanente no provedor externo.";
  }

  return message.slice(0, MAX_SANITIZED_ERROR_LENGTH);
}

/** 1 envio inicial + 3 reenvios: 1, 5 e 15 minutos entre tentativas. */
export const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 15 * 60_000] as const;
export const MAX_ATTEMPTS = RETRY_DELAYS_MS.length + 1;

export function nextRetryDelayMs(attempts: number): number | null {
  return RETRY_DELAYS_MS[attempts - 1] ?? null;
}
