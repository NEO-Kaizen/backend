import type { SealedCredential } from "../../shared/crypto/credentialCipher.ts";
import type { ConnectorConfigRow } from "./connectors.repository.ts";

/** Parte cifrada da credencial — única leitura do seu formato persistido. */
export function sealedCredentialOf(row: ConnectorConfigRow | undefined): SealedCredential | null {
  if (!row?.credential_ciphertext || !row.credential_iv || !row.credential_tag) return null;
  return {
    ciphertext: row.credential_ciphertext,
    iv: row.credential_iv,
    tag: row.credential_tag,
  };
}
