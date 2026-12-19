import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptCredential,
  encryptCredential,
  maskCredential,
} from "../../src/shared/crypto/credentialCipher.ts";

describe("custódia de credencial do Conector", () => {
  const key = new Uint8Array(randomBytes(32));

  it("cifra e decifra de ida e volta sem perder o valor", async () => {
    const secret = "senha-de-app-com-caracteres-especiais!@#$";
    const sealed = await encryptCredential(secret, { key });

    expect(sealed.ciphertext).not.toContain(secret);
    expect(Buffer.from(sealed.iv, "base64")).toHaveLength(12);
    expect(await decryptCredential(sealed, { key })).toBe(secret);
  });

  it("produz ciphertext diferente a cada cifragem", async () => {
    const first = await encryptCredential("mesma-senha", { key });
    const second = await encryptCredential("mesma-senha", { key });
    expect(first.ciphertext).not.toBe(second.ciphertext);
  });

  it("rejeita ciphertext adulterado", async () => {
    const sealed = await encryptCredential("segredo", { key });
    const tampered = { ...sealed, tag: randomBytes(16).toString("base64") };
    await expect(decryptCredential(tampered, { key })).rejects.toThrow(/decifrar/);
  });

  it("o propósito é AAD: não permite reaproveitar ciphertext de outro Conector", async () => {
    const sealed = await encryptCredential("segredo", { key, purpose: "connector:email" });
    await expect(decryptCredential(sealed, { key, purpose: "connector:calendar" })).rejects.toThrow(
      /decifrar/,
    );
  });

  it("a máscara nunca devolve o segredo", () => {
    expect(maskCredential(true)).toBe("••••••••");
    expect(maskCredential(false)).toBeNull();
  });
});
