import { AppError } from "../errors/AppError.ts";
import { normalizeEmail, normalizeName } from "../utils/normalizeIdentity.ts";

/** Erro uniforme da prova de identidade pública do acompanhamento. */
export const PUBLIC_IDENTITY_ERROR = "Valide seus dados para acompanhar esta solicitação.";

/** Id exibido no autor sem conta; o `author_kind` continua `requester`. */
export const ANONYMOUS_AUTHOR_ID = "anonymous";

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

/**
 * Valida a identidade pública contra o snapshot da solicitação e responde o
 * mesmo 401 genérico para divergência ou recurso inexistente.
 */
export function assertPublicIdentity(
  identity: PublicRequesterIdentity | null | undefined,
  requester: {
    requester_name: string | null | undefined;
    requester_email: string | null | undefined;
  },
): void {
  if (
    !matchesRequesterIdentity(identity, {
      name: requester.requester_name,
      email: requester.requester_email,
    })
  ) {
    throw new AppError(PUBLIC_IDENTITY_ERROR, 401);
  }
}
