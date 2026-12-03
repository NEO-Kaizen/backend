import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import { verifyToken, type TokenPayload } from "../utils/jwtUtil.ts";
import Config from "../../configs.ts";
import { getCachedAuthState } from "../../modules/auth/auth.cache.ts";
import { clearSessionCookie } from "../../modules/auth/auth.cookie.ts";
import { peekSessionActivity, renewSessionActivity } from "../../modules/auth/auth.session.ts";

const { JsonWebTokenError, NotBeforeError, TokenExpiredError } = jwt;
const COOKIE_NAME = Config.COOKIE_NAME;

export interface AuthMiddlewareOptions {
  /**
   * Quando `false`, a requisição apenas consulta a janela de inatividade.
   * Rotas de SSE e polling não representam atividade do usuário.
   */
  readonly renewSessionActivity?: boolean;
}

export type AuthMiddleware = (req: Request, res: Response, next: NextFunction) => Promise<void>;

function buildUnauthenticatedError(message: string): AppError {
  return new AppError(message, 401, "unauthenticated");
}

/**
 * Autenticação por cookie JWT (HttpOnly).
 *
 * Além de validar o token, consulta o estado do usuário e do perfil para que
 * desativação (`users.is_active`, `profiles.is_active`) e redefinição de senha
 * (`must_change_password`) tenham efeito sobre sessões já emitidas — sem
 * distinguir o motivo (anti-enumeração).
 *
 * O estado vem de um cache em processo com TTL curto (ADR 0010); as escritas de
 * conta invalidam a chave explicitamente, então na mesma instância a mudança é
 * imediata e o TTL cobre apenas caminhos que não invalidaram.
 *
 * A janela de inatividade é rastreada por `sid` (claim do JWT) no store em
 * processo. Por padrão a requisição renova a janela; `nonRenewingAuthMiddleware`
 * desliga a renovação sem alterar a validação.
 */
export function createAuthMiddleware(options: AuthMiddlewareOptions = {}): AuthMiddleware {
  const shouldRenewSessionActivity = options.renewSessionActivity ?? true;

  return async function authMiddleware(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    const token = req.cookies?.[COOKIE_NAME];

    if (!token) {
      next(buildUnauthenticatedError("Token não fornecido"));
      return;
    }

    try {
      const payload: TokenPayload = verifyToken(token);

      const userState = await getCachedAuthState(Number(payload.id));

      if (!userState) {
        next(buildUnauthenticatedError("Token inválido ou expirado"));
        return;
      }

      if (!userState.is_active || !userState.profile_is_active) {
        next(buildUnauthenticatedError("Token inválido ou expirado"));
        return;
      }

      const scope = payload.scope ?? "session";

      // Quem está com a senha pendente de troca só pode acessar a PRÓPRIA
      // rota de troca (`PUT /auth/change-password`) e a de consulta de sessão
      // (`GET /auth/me`, que expõe `mustChangePassword` para o frontend exibir
      // a tela de troca). Qualquer outra rota — inclusive administrativas — é
      // bloqueada até que a troca seja concluída.
      const isPendingChangeAllowedRoute =
        req.originalUrl.split("?")[0] === "/auth/change-password" ||
        req.originalUrl.split("?")[0] === "/auth/me";

      if (userState.must_change_password && !isPendingChangeAllowedRoute) {
        next(new AppError("Troca de senha obrigatória antes de continuar", 403));
        return;
      }

      // Revogação permanente: toda troca/redefinição de senha avança
      // users.password_changed_at; tokens emitidos antes desse momento têm o
      // valor antigo embutido e deixam de ser aceitos.
      const tokenPasswordChangedAt = Number(payload.password_changed_at);
      const currentPasswordChangedAt = userState.password_changed_at.getTime();

      if (tokenPasswordChangedAt !== currentPasswordChangedAt) {
        next(buildUnauthenticatedError("Sua sessão foi revogada. Faça login novamente."));
        return;
      }

      // A inatividade só é renovada depois de todas as verificações: uma
      // requisição recusada (conta inativa, revogação, troca pendente) não
      // estende a janela.
      const sessionInfo = shouldRenewSessionActivity
        ? renewSessionActivity(payload.sid)
        : peekSessionActivity(payload.sid);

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
        id: payload.id,
        name: userState.full_name,
        email: userState.email,
        profileId: String(userState.profile_id),
        profileName: userState.profile_name,
      };

      req.authScope = scope;
      req.sessionId = payload.sid;
      req.sessionInfo = sessionInfo;

      next();
    } catch (error) {
      if (
        error instanceof TokenExpiredError ||
        error instanceof JsonWebTokenError ||
        error instanceof NotBeforeError
      ) {
        next(buildUnauthenticatedError("Token inválido ou expirado"));
        return;
      }
      next(error);
    }
  };
}

const authMiddleware = createAuthMiddleware();

/** Variante para SSE e polling: valida a sessão sem renovar a inatividade. */
export const nonRenewingAuthMiddleware = createAuthMiddleware({
  renewSessionActivity: false,
});

export { authMiddleware };
