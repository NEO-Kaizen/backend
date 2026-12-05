import jwt from "jsonwebtoken";
import { AppError } from "../../shared/errors/AppError.ts";
import { verifyToken, type TokenScope } from "../../shared/utils/jwtUtil.ts";
import { getCachedAuthState } from "./auth.cache.ts";

const { JsonWebTokenError, NotBeforeError, TokenExpiredError } = jwt;

/** Identidade confiável de uma sessão autenticada pelo cookie JWT. */
export interface SessionPrincipal {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly profileId: number;
  readonly profileName: string;
  readonly scope: TokenScope;
}

const INVALID_TOKEN_MESSAGE = "Token inválido ou expirado";
const PENDING_PASSWORD_CHANGE_MESSAGE = "Troca de senha obrigatória antes de continuar";

/**
 * Valida o token de sessão e o estado atual da conta, como o `authMiddleware`.
 *
 * A validação é compartilhada pelo HTTP e pelo WebSocket da Conversa: as duas
 * bordas aceitam a mesma sessão e aplicam a mesma revogação por desativação,
 * troca de senha e `password_changed_at`. `allowPendingPasswordChange` existe
 * apenas para as rotas que o frontend precisa acessar antes da troca
 * obrigatória (`/auth/me` e `/auth/change-password`).
 */
export async function authenticateSessionToken(
  token: string,
  options: { allowPendingPasswordChange?: boolean } = {},
): Promise<SessionPrincipal> {
  try {
    const payload = verifyToken(token);
    const userState = await getCachedAuthState(Number(payload.id));

    if (!userState || !userState.is_active || !userState.profile_is_active) {
      throw new AppError(INVALID_TOKEN_MESSAGE, 401);
    }

    if (userState.must_change_password && options.allowPendingPasswordChange !== true) {
      throw new AppError(PENDING_PASSWORD_CHANGE_MESSAGE, 403);
    }

    if (Number(payload.password_changed_at) !== userState.password_changed_at.getTime()) {
      throw new AppError("Sua sessão foi revogada. Faça login novamente.", 401);
    }

    return {
      id: Number(payload.id),
      name: userState.full_name,
      email: userState.email,
      profileId: userState.profile_id,
      profileName: userState.profile_name,
      scope: payload.scope ?? "session",
    };
  } catch (error) {
    if (
      error instanceof TokenExpiredError ||
      error instanceof JsonWebTokenError ||
      error instanceof NotBeforeError
    ) {
      throw new AppError(INVALID_TOKEN_MESSAGE, 401);
    }
    throw error;
  }
}
