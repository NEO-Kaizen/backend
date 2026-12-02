import type { InternalRequestRow } from "../types/requests.ts";
import type { AuthenticatedUser } from "../types/user.ts";
import { normalizeEmail } from "./normalizeIdentity.ts";

/**
 * Posse da solicitação na sessão autenticada (`docs/rbac.md` §1.2, vínculo
 * `own`). Compartilhado pelo acompanhamento e pelo download de Anexos (RF09).
 *
 * A fonte primária é o vínculo direto `requests.requester_user_id` (gravado no
 * `POST /requests` em modo AUTHENTICATED), imune a uma troca posterior de
 * e-mail/nome no cadastro.
 */
export function isRequestOwner(
  row: Pick<InternalRequestRow, "requester_user_id" | "requester_email">,
  user: Pick<AuthenticatedUser, "id" | "email">,
): boolean {
  const requesterUserId = row.requester_user_id;

  if (requesterUserId !== null && requesterUserId !== undefined) {
    return requesterUserId === Number(user.id);
  }

  // Fallback: solicitações sem vínculo (`requester_user_id` NULL) — criadas em
  // modo PUBLIC/anônimo antes da curadoria do 1:1. Compara o e-mail
  // normalizado do snapshot `requesters`; o vínculo é curado progressivamente
  // por `resolveRequesterId` a cada nova solicitação autenticada.
  return normalizeEmail(row.requester_email ?? "") === normalizeEmail(user.email);
}
