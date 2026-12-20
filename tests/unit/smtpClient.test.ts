import { describe, expect, it } from "vitest";
import {
  classifySocketError,
  dotStuff,
  EmailDeliveryError,
} from "../../src/shared/email/smtpClient.ts";

describe("transporte SMTP", () => {
  it("aplica dot-stuffing preservando CRLF", () => {
    expect(dotStuff(["From: a@b", ".linha", "fim"])).toBe("From: a@b\r\n..linha\r\nfim");
  });

  it("mantém EAI_AGAIN como transitório", () => {
    const error = Object.assign(new Error("dns"), { code: "EAI_AGAIN" });
    expect(classifySocketError(error).isTransient).toBe(true);
  });

  it("trata falhas de TLS/handshake como permanentes", () => {
    for (const code of [
      "ERR_SSL_WRONG_VERSION_NUMBER",
      "ERR_SSL_TLSV1_ALERT_UNKNOWN_CA",
      "UNABLE_TO_GET_ISSUER_CERT",
      "CERT_REVOKED",
      "EPROTO",
    ]) {
      const error = Object.assign(new Error(code), { code });
      const classified = classifySocketError(error);
      expect(classified).toBeInstanceOf(EmailDeliveryError);
      expect(classified.isTransient).toBe(false);
    }
  });
});
