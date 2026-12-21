import { describe, expect, it } from "vitest";
import { AppError } from "../../src/shared/errors/AppError.ts";
import { EmailDeliveryError } from "../../src/shared/email/smtpClient.ts";
import {
  classifyFailure,
  MAX_ATTEMPTS,
  MAX_SANITIZED_ERROR_LENGTH,
  nextRetryDelayMs,
  RETRY_DELAYS_MS,
  sanitizeProviderError,
} from "../../src/modules/connectors/emailErrors.ts";

describe("política de erro do Conector de e-mail", () => {
  it("classifica erro SMTP transitório e permanente", () => {
    expect(classifyFailure(new EmailDeliveryError("timeout", true, 451))).toMatchObject({
      kind: "transient",
      isTransient: true,
    });
    expect(classifyFailure(new EmailDeliveryError("auth", false, 535))).toMatchObject({
      kind: "auth",
      isCredentialFailure: true,
    });
  });

  it("usa o código estável de credencial indecifrável", () => {
    const error = new AppError(
      "Não foi possível decifrar.",
      500,
      "connector_credential_undecryptable",
    );
    expect(classifyFailure(error)).toEqual({
      kind: "auth",
      isTransient: false,
      isCredentialFailure: true,
    });
  });

  it("classifica erros de conexão conhecidos", () => {
    const timeout = Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
    const notFound = Object.assign(new Error("dns"), { code: "ENOTFOUND" });
    expect(classifyFailure(timeout).isTransient).toBe(true);
    expect(classifyFailure(notFound).isTransient).toBe(false);
  });

  it("sanitiza e-mail, URL, IP e limita o tamanho", () => {
    const message =
      "Falha para usuario@example.com em https://smtp.example.com/x desde 10.0.0.5: " +
      "x".repeat(500);
    const sanitized = sanitizeProviderError(new Error(message));

    expect(sanitized).not.toContain("usuario@example.com");
    expect(sanitized).not.toContain("https://smtp.example.com/x");
    expect(sanitized).not.toContain("10.0.0.5");
    expect(sanitized.length).toBeLessThanOrEqual(MAX_SANITIZED_ERROR_LENGTH);
  });

  it("usa mensagem fechada mesmo para AppError sem ecoar detalhe interno", () => {
    const raw = new AppError(
      'relation "external_operations" does not exist em 10.0.0.5',
      500,
      "connector_unknown_internal",
    );
    const sanitized = sanitizeProviderError(raw);
    expect(sanitized).toBe("Falha ao preparar o envio no Conector.");
    expect(sanitized).not.toContain("external_operations");
    expect(sanitizeProviderError(new AppError("segredo smtp", 500, "connector_incomplete"))).toBe(
      "Configuração do Conector incompleta.",
    );
  });

  it("trata falha após DATA como ambígua, sem reenvio", () => {
    const ambiguous = new EmailDeliveryError("timeout", true, null, true);
    expect(classifyFailure(ambiguous)).toMatchObject({
      kind: "provider",
      isTransient: false,
      isAmbiguous: true,
    });
    expect(sanitizeProviderError(ambiguous)).toContain("após DATA");
  });

  it("usa 1 envio + 3 reenvios em 1/5/15 min", () => {
    expect(MAX_ATTEMPTS).toBe(4);
    expect(RETRY_DELAYS_MS).toEqual([60_000, 300_000, 900_000]);
    expect(nextRetryDelayMs(1)).toBe(60_000);
    expect(nextRetryDelayMs(3)).toBe(900_000);
    expect(nextRetryDelayMs(4)).toBeNull();
  });
});
