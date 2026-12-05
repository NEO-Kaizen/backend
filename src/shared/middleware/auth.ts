import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import Config from "../../configs.ts";
import { authenticateSessionToken } from "../../modules/auth/auth.session.ts";

const COOKIE_NAME = Config.COOKIE_NAME;

/**
 * Autenticação por cookie JWT (HttpOnly).
 *
 * A validação da sessão e do estado da conta fica em `authenticateSessionToken`,
 * compartilhada com o WebSocket da Conversa. Aqui só entram a leitura do cookie
 * e a exceção das rotas que o frontend acessa com a troca de senha pendente.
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

  const path = req.originalUrl.split("?")[0];
  const isPendingChangeAllowedRoute = path === "/auth/change-password" || path === "/auth/me";

  try {
    const principal = await authenticateSessionToken(token, {
      allowPendingPasswordChange: isPendingChangeAllowedRoute,
    });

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

    next();
  } catch (error) {
    next(error);
  }
}
