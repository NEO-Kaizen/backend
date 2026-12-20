import { webcrypto } from "node:crypto";
import Config from "../../configs.ts";
import { AppError } from "../errors/AppError.ts";

/**
 * Custódia de credencial dos Conectores (RF31 / ADR 0020).
 *
 * A chave-mestra vem somente da configuração de ambiente. O segredo é cifrado
 * com AES-256-GCM (WebCrypto, não bloqueante) antes de tocar o banco; a leitura
 * devolve máscara, nunca o valor. `purpose` entra como AAD para impedir que um
 * ciphertext de um Conector seja reaproveitado em outro.
 */

const IV_BYTES = 12;
const TAG_BYTES = 16;
const DEFAULT_PURPOSE = "connector:email";
const subtle = webcrypto.subtle;

export interface SealedCredential {
  readonly ciphertext: string;
  readonly iv: string;
  readonly tag: string;
}

function resolveKey(): Uint8Array {
  const key = Buffer.from(Config.CONNECTOR_ENCRYPTION_KEY, "base64");
  if (key.length !== 32) {
    throw new AppError(
      "Chave-mestra dos Conectores inválida.",
      500,
      "connector_encryption_key_invalid",
    );
  }
  return new Uint8Array(key);
}

/** BufferSource exige ArrayBuffer (TS 6); copia para um buffer próprio. */
function asBuffer(bytes: Uint8Array): ArrayBuffer {
  return new Uint8Array(bytes).buffer;
}

async function importKey(key: Uint8Array): Promise<CryptoKey> {
  return subtle.importKey("raw", asBuffer(key), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function encryptCredential(
  plaintext: string,
  options: { key?: Uint8Array; purpose?: string } = {},
): Promise<SealedCredential> {
  const cryptoKey = await importKey(options.key ?? resolveKey());
  const purpose = options.purpose ?? DEFAULT_PURPOSE;
  const iv = webcrypto.getRandomValues(new Uint8Array(IV_BYTES));

  const encrypted = new Uint8Array(
    await subtle.encrypt(
      {
        name: "AES-GCM",
        iv: asBuffer(iv),
        additionalData: asBuffer(new TextEncoder().encode(purpose)),
        tagLength: TAG_BYTES * 8,
      },
      cryptoKey,
      asBuffer(new TextEncoder().encode(plaintext)),
    ),
  );

  return {
    ciphertext: Buffer.from(encrypted.slice(0, -TAG_BYTES)).toString("base64"),
    iv: Buffer.from(iv).toString("base64"),
    tag: Buffer.from(encrypted.slice(-TAG_BYTES)).toString("base64"),
  };
}

function undecryptable(): AppError {
  return new AppError(
    "Não foi possível decifrar a credencial do Conector.",
    500,
    "connector_credential_undecryptable",
  );
}

export async function decryptCredential(
  sealed: SealedCredential,
  options: { key?: Uint8Array; purpose?: string } = {},
): Promise<string> {
  const iv = new Uint8Array(Buffer.from(sealed.iv, "base64"));
  const tag = new Uint8Array(Buffer.from(sealed.tag, "base64"));

  // AppError de chave inválida/ausente não é erro de decifragem: sobe à borda
  // com seu próprio código, sem ser engolido pelo catch da operação.
  const cryptoKey = await importKey(options.key ?? resolveKey());
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw undecryptable();

  const combined = new Uint8Array([
    ...new Uint8Array(Buffer.from(sealed.ciphertext, "base64")),
    ...tag,
  ]);

  try {
    const plain = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: asBuffer(iv),
        additionalData: asBuffer(new TextEncoder().encode(options.purpose ?? DEFAULT_PURPOSE)),
        tagLength: TAG_BYTES * 8,
      },
      cryptoKey,
      asBuffer(combined),
    );
    return new TextDecoder().decode(plain);
  } catch {
    throw undecryptable();
  }
}

/** Máscara devolvida na leitura: jamais devolve o segredo, nem parcial. */
export function maskCredential(hasCredential: boolean): string | null {
  return hasCredential ? "••••••••" : null;
}
