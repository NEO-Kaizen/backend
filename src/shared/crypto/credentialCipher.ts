import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import Config from "../../configs.ts";
import { AppError } from "../errors/AppError.ts";

/**
 * Custódia de credencial dos Conectores (RF31 / ADR 0020).
 *
 * A chave-mestra vem somente da configuração de ambiente. O segredo é cifrado
 * com AES-256-GCM antes de tocar o banco; a leitura devolve máscara, nunca o
 * valor. `purpose` entra como AAD para impedir que um ciphertext de um
 * Conector seja reaproveitado em outro.
 */

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const DEFAULT_PURPOSE = "connector:email";

export interface SealedCredential {
  readonly ciphertext: string;
  readonly iv: string;
  readonly tag: string;
}

function resolveKey(): Buffer {
  const key = Buffer.from(Config.CONNECTOR_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) {
    throw new AppError(
      "Chave-mestra dos Conectores inválida.",
      500,
      "connector_encryption_key_invalid",
    );
  }
  return key;
}

export function encryptCredential(
  plaintext: string,
  options: { key?: Buffer; purpose?: string } = {},
): SealedCredential {
  const key = options.key ?? resolveKey();
  const purpose = options.purpose ?? DEFAULT_PURPOSE;
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(Buffer.from(purpose, "utf8"));

  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return {
    ciphertext: ciphertext.toString("base64"),
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
  };
}

export function decryptCredential(
  sealed: SealedCredential,
  options: { key?: Buffer; purpose?: string } = {},
): string {
  const key = options.key ?? resolveKey();
  const purpose = options.purpose ?? DEFAULT_PURPOSE;

  try {
    const iv = Buffer.from(sealed.iv, "base64");
    const tag = Buffer.from(sealed.tag, "base64");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
      throw new Error("iv ou tag inválidos");
    }

    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAAD(Buffer.from(purpose, "utf8"));
    decipher.setAuthTag(tag);

    return Buffer.concat([
      decipher.update(Buffer.from(sealed.ciphertext, "base64")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new AppError(
      "Não foi possível decifrar a credencial do Conector.",
      500,
      "connector_credential_undecryptable",
    );
  }
}

/** Máscara devolvida na leitura: jamais devolve o segredo, nem parcial. */
export function maskCredential(hasCredential: boolean): string | null {
  return hasCredential ? "••••••••" : null;
}
