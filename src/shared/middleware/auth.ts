import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import Config from "../../configs.ts";
import { clearSessionCookie } from "../../modules/auth/auth.cookie.ts";
import {
  authenticateSessionToken,
  peekSessionActivity,
  renewSessionActivity,
} from "../../modules/auth/auth.session.ts";

const COOKIE_NAME = Config.COOKIE_NAME;

interface AuthMiddlewareOptions {
  /**
   * Quando `false`, a requisição apenas consulta a janela de inatividade.
   * Rotas de SSE e polling não representam atividade do usuário.
   */
  readonly shouldRenewSessionActivity?: boolean;
}

type AuthMiddleware = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function buildUnauthenticatedError(message: string): AppError {
  return new AppError(message, 401, "unauthenticated");
}

/**
 * Autenticação por cookie JWT (HttpOnly).
 *
 * A validação do token e do estado da conta fica em `authenticateSessionToken`,
 * compartilhada com o WebSocket da Conversa: desativação de usuário/perfil,
 * troca de senha pendente e revogação por `password_changed_at` valem para as
 * duas bordas. O estado vem de um cache em processo com TTL curto (ADR 0010).
 *
 * A janela de inatividade é rastreada por `sid` (claim do JWT) no store em
 * processo e só é renovada depois de todas as verificações: uma requisição
 * recusada não estende a janela. `nonRenewingAuthMiddleware` apenas consulta a
 * janela, sem deslocá-la.
 */
function createAuthMiddleware(options: AuthMiddlewareOptions = {}): AuthMiddleware {
  const shouldRenewSessionActivity = options.shouldRenewSessionActivity ?? true;

  return async function authMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const rawToken: unknown = req.cookies?.[COOKIE_NAME];

    if (typeof rawToken !== "string" || rawToken.length === 0) {
      next(buildUnauthenticatedError("Token não fornecido"));
      return;
    }

    const path = req.originalUrl.split("?")[0];
    const isPendingChangeAllowedRoute = path === "/auth/change-password" || path === "/auth/me";

    try {
      const principal = await authenticateSessionToken(rawToken, {
        allowPendingPasswordChange: isPendingChangeAllowedRoute,
      });

      // A inatividade só é renovada depois de todas as verificações de sessão
      // e conta; a resposta de expiração invalida o cookie no navegador.
      const sessionInfo = shouldRenewSessionActivity
        ? renewSessionActivity(principal.sid)
        : peekSessionActivity(principal.sid);

      if (!sessionInfo) {
        clearSessionCookie(res);
        next(
          new AppError(
            "Sessão expirada por inatividade. Faça login novamente.",
            401,
            "session_expired",
          ),
        );
        return;
      }

      // Identidade e nome do Perfil vêm do estado cacheado (fonte: banco, ADR 0010)
      // — nunca do JWT.
      req.user = {
        id: String(principal.id),
        name: principal.name,
        email: principal.email,
        profileId: String(principal.profileId),
        profileName: principal.profileName,
      };

      req.authScope = principal.scope;
      req.sessionInfo = sessionInfo;

      next();
    } catch (error) {
      next(error);
    }
  };
}

const authMiddleware = createAuthMiddleware();

/** Variante para SSE e polling: valida a sessão sem renovar a inatividade. */
export const nonRenewingAuthMiddleware = createAuthMiddleware({
  shouldRenewSessionActivity: false,
});

export { authMiddleware };
