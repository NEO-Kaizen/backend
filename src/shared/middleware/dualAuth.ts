import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import Config from "../../configs.ts";
import { authenticateAndCaptureError, isUnauthorizedError } from "./authAttempt.ts";
import { parseRequesterIdentity } from "../utils/requesterIdentity.ts";

const COOKIE_NAME = Config.COOKIE_NAME;

/**
 * Middleware dual leve — sem acesso a DB (arquitetura: middleware não toca
 * repository). Reusado pelo acompanhamento público (`GET /requests/:protocol/
 * tracking`) e pelas pendências do solicitante.
 *
 * - com cookie `session_id` válido: delega ao `authMiddleware` (valida JWT e
 *   `users.is_active`);
 * - com cookie inválido/expirado/revogado: descarta o cookie e cai para a
 *   identidade pública;
 * - sem cookie: exige o header `X-Requester-Identity: {"name","email"}` e só
 *   faz o parse.
 *
 * A decisão de modo (PUBLIC/AUTHENTICATED) e a validação de ownership ficam
 * no service, mantendo a separação controller/service/repository.
 */
export async function requesterDualAuth(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const hasCookie = Boolean(req.cookies?.[COOKIE_NAME]);

  if (hasCookie) {
    const authError = await authenticateAndCaptureError(req, res);

    if (authError === null) {
      next();
      return;
    }

    if (!isUnauthorizedError(authError)) {
      next(authError);
      return;
    }

    // Cookie inválido/expirado/revogado: descarta e cai para a identidade
    // pública, que revalida nome/e-mail/protocolo a cada chamada.
    res.clearCookie(COOKIE_NAME, { httpOnly: true });
  }

  const identity = parseRequesterIdentity(
    req.headers["x-requester-identity"] as string | undefined,
  );

  if (!identity) {
    next(new AppError("Valide seus dados para acompanhar esta solicitação.", 401));
    return;
  }

  // Parse ok — marca a identidade para o service validar ownership contra o DB.
  req.requesterIdentity = identity;
  req.requesterVerifiedProtocol = (req.params.protocol as string | undefined)?.trim() ?? null;
  next();
}
