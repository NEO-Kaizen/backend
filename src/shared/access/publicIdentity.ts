import { normalizeEmail, normalizeName } from "../utils/normalizeIdentity.ts";

/** Erro uniforme da prova de identidade pública do acompanhamento. */
export const PUBLIC_IDENTITY_ERROR = "Valide seus dados para acompanhar esta solicitação.";

export interface PublicRequesterIdentity {
  name: string;
  email: string;
}

/** Compara a identidade declarada com o snapshot do Solicitante. */
export function matchesRequesterIdentity(
  identity: PublicRequesterIdentity | null | undefined,
  requester: { name: string | null | undefined; email: string | null | undefined },
): boolean {
  if (!identity) return false;

  const nameOk = normalizeName(requester.name ?? "") === normalizeName(identity.name);
  const emailOk = normalizeEmail(requester.email ?? "") === normalizeEmail(identity.email);

  return nameOk && emailOk;
}
