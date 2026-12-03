import jwt from "jsonwebtoken";
import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import { verifyToken, type TokenPayload } from "../utils/jwtUtil.ts";
import Config from "../../configs.ts";
import { getCachedAuthState } from "../../modules/auth/auth.cache.ts";

const { JsonWebTokenError, NotBeforeError, TokenExpiredError } = jwt;
const COOKIE_NAME = Config.COOKIE_NAME;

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
 */
export async function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.cookies?.[COOKIE_NAME];

  if (!token) {
    next(new AppError("Token não fornecido", 401));
    return;
  }

  try {
    const payload: TokenPayload = verifyToken(token);

    const userState = await getCachedAuthState(Number(payload.id));

    if (!userState) {
      next(new AppError("Token inválido ou expirado", 401));
      return;
    }

    if (!userState.is_active || !userState.profile_is_active) {
      next(new AppError("Token inválido ou expirado", 401));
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
      next(new AppError("Sua sessão foi revogada. Faça login novamente.", 401));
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

    next();
  } catch (error) {
    if (
      error instanceof TokenExpiredError ||
      error instanceof JsonWebTokenError ||
      error instanceof NotBeforeError
    ) {
      next(new AppError("Token inválido ou expirado", 401));
      return;
    }
    next(error);
  }
}
