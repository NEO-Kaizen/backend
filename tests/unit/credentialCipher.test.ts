import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptCredential,
  encryptCredential,
  maskCredential,
} from "../../src/shared/crypto/credentialCipher.ts";

describe("custódia de credencial do Conector", () => {
  const key = randomBytes(32);

  it("cifra e decifra de ida e volta sem perder o valor", () => {
    const secret = "senha-de-app-com-caracteres-especiais!@#$";
    const sealed = encryptCredential(secret, { key });

    expect(sealed.ciphertext).not.toContain(secret);
    expect(Buffer.from(sealed.iv, "base64")).toHaveLength(12);
    expect(decryptCredential(sealed, { key })).toBe(secret);
  });

  it("produz ciphertext diferente a cada cifragem", () => {
    const first = encryptCredential("mesma-senha", { key });
    const second = encryptCredential("mesma-senha", { key });
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("rejeita ciphertext adulterado", () => {
    const sealed = encryptCredential("segredo", { key });
    const tampered = { ...sealed, tag: randomBytes(16).toString("base64") };
    expect(() => decryptCredential(tampered, { key })).toThrow(/decifrar/);
  });

  it("o propósito é AAD: não permite reaproveitar ciphertext de outro Conector", () => {
    const sealed = encryptCredential("segredo", { key, purpose: "connector:email" });
    expect(() => decryptCredential(sealed, { key, purpose: "connector:calendar" })).toThrow(
      /decifrar/,
    );
  });

  it("a máscara nunca devolve o segredo", () => {
    expect(maskCredential(true)).toBe("••••••••");
    expect(maskCredential(false)).toBeNull();
  });
});
