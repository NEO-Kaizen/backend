import { describe, expect, it } from "vitest";
import { EmailDeliveryError } from "../../src/shared/email/smtpClient.ts";
import {
  classifyDeliveryError,
  classifyFailure,
  MAX_ATTEMPTS,
  nextRetryDelayMs,
  RETRY_DELAYS_MS,
  sanitizeProviderError,
} from "../../src/modules/connectors/emailErrors.ts";

describe("política de erro do Conector de e-mail", () => {
  it("classifica erro SMTP transitório e permanente", () => {
    expect(classifyDeliveryError(new EmailDeliveryError("timeout", true, 451))).toBe("transient");
    expect(classifyDeliveryError(new EmailDeliveryError("auth", false, 535))).toBe("permanent");
  });

  it("trata autenticação SMTP 535 como credencial inválida e não transitória", () => {
    const failure = classifyFailure(new EmailDeliveryError("auth 535", false, 535));
    expect(failure).toEqual({ kind: "auth", isTransient: false, isCredentialFailure: true });
  });

  it("classifica erros de conexão conhecidos", () => {
    const timeout = Object.assign(new Error("timeout"), { code: "ETIMEDOUT" });
    const notFound = Object.assign(new Error("dns"), { code: "ENOTFOUND" });
    expect(classifyDeliveryError(timeout)).toBe("transient");
    expect(classifyDeliveryError(notFound)).toBe("permanent");
  });

  it("sanitiza e-mail, URL, IP e limita o tamanho", () => {
    const message =
      "Falha para usuario@example.com em https://smtp.example.com/x desde 10.0.0.5: " +
      "x".repeat(500);
    const sanitized = sanitizeProviderError(new Error(message));

    expect(sanitized).not.toContain("usuario@example.com");
    expect(sanitized).not.toContain("https://smtp.example.com/x");
    expect(sanitized).not.toContain("10.0.0.5");
    expect(sanitized).toHaveLength(300);
  });

  it("usa 1 envio + 3 reenvios em 1/5/15 min", () => {
    expect(MAX_ATTEMPTS).toBe(4);
    expect(RETRY_DELAYS_MS).toEqual([60_000, 300_000, 900_000]);
    expect(nextRetryDelayMs(1)).toBe(60_000);
    expect(nextRetryDelayMs(3)).toBe(900_000);
    expect(nextRetryDelayMs(4)).toBeNull();
  });
});
