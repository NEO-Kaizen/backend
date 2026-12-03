import type { Request, Response } from "express";
import * as authService from "./auth.service.ts";
import { generateToken, verifyToken } from "../../shared/utils/jwtUtil.ts";
import Config from "../../configs.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { changePasswordSchema, loginSchema } from "./auth.schema.ts";
import { clearSessionCookie, SESSION_COOKIE_OPTIONS } from "./auth.cookie.ts";
import { createSessionId, endSession, registerSession } from "./auth.session.ts";
import type { LoginResponseDTO } from "../DTOs/auth/LoginResponse.dto.ts";
import type { MeResponseDTO } from "../DTOs/auth/MeResponse.dto.ts";
import type { ChangePasswordResponseDTO } from "../DTOs/auth/ChangePasswordResponse.dto.ts";
import type { SessionInfoDTO } from "../DTOs/auth/SessionInfo.dto.ts";

function authedUserId(req: Request): number {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401, "unauthenticated");
  }
  return Number(req.user.id);
}

function requireSessionInfo(req: Request): SessionInfoDTO {
  if (!req.sessionInfo) {
    throw new AppError("Token inválido ou expirado", 401, "unauthenticated");
  }
  return req.sessionInfo;
}

export const logout = (req: Request, res: Response) => {
  const token = req.cookies?.[Config.COOKIE_NAME];

  if (token) {
    try {
      endSession(verifyToken(token).sid);
    } catch {
      // Logout é idempotente: token inválido não impede limpar o cookie.
    }
  }

  clearSessionCookie(res);
  return res.status(200).json({ message: "Sessão encerrada com sucesso" });
};

export const authenticate = async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const foundUser = await authService.authenticate(parsed.data);
  const sessionId = createSessionId();

  if (foundUser.mustChangePassword) {
    const changeToken = generateToken({
      id: foundUser.id,
      name: foundUser.name,
      email: foundUser.email,
      password_changed_at: foundUser.passwordChangedAt,
      sid: sessionId,
      scope: "change_password",
    });

    res.cookie(Config.COOKIE_NAME, changeToken, SESSION_COOKIE_OPTIONS);
    registerSession(sessionId);

    const response: LoginResponseDTO = {
      id: foundUser.id,
      name: foundUser.name,
      email: foundUser.email,
      avatarUrl: foundUser.avatarUrl,
      profile: foundUser.profile,
      mustChangePassword: true,
    };

    return res.status(200).json(response);
  }

  const sessionToken = generateToken({
    id: foundUser.id,
    name: foundUser.name,
    email: foundUser.email,
    password_changed_at: foundUser.passwordChangedAt,
    sid: sessionId,
    scope: "session",
  });

  res.cookie(Config.COOKIE_NAME, sessionToken, SESSION_COOKIE_OPTIONS);
  registerSession(sessionId);

  const response: LoginResponseDTO = {
    id: foundUser.id,
    name: foundUser.name,
    email: foundUser.email,
    avatarUrl: foundUser.avatarUrl,
    profile: foundUser.profile,
    mustChangePassword: false,
  };

  return res.status(200).json(response);
};

export const me = async (req: Request, res: Response) => {
  const userId = authedUserId(req);
  const sessionUser = await authService.getSessionUser(userId);

  const response: MeResponseDTO = {
    id: sessionUser.id,
    name: sessionUser.name,
    email: sessionUser.email,
    avatarUrl: sessionUser.avatarUrl,
    profile: sessionUser.profile,
    mustChangePassword: sessionUser.mustChangePassword,
    permissions: sessionUser.permissions,
    session: requireSessionInfo(req),
  };

  return res.status(200).json(response);
};

/** `POST /auth/session/touch` — renova a janela e devolve o bloco `session`. */
export const touchSession = (req: Request, res: Response) => {
  return res.status(200).json(requireSessionInfo(req));
};

export const changePassword = async (req: Request, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const userId = authedUserId(req);
  const updated = await authService.changePassword(userId, parsed.data, req.ip);

  const sessionId = createSessionId();

  const sessionToken = generateToken({
    id: updated.id,
    name: updated.name,
    email: updated.email,
    password_changed_at: updated.passwordChangedAt,
    sid: sessionId,
    scope: "session",
  });

  res.cookie(Config.COOKIE_NAME, sessionToken, SESSION_COOKIE_OPTIONS);
  registerSession(sessionId);

  const response: ChangePasswordResponseDTO = {
    id: updated.id,
    name: updated.name,
    email: updated.email,
    avatarUrl: updated.avatarUrl,
    profile: updated.profile,
    mustChangePassword: false,
  };

  return res.status(200).json(response);
};
