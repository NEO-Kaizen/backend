import type { Request, Response } from "express";
import { randomUUID } from "node:crypto";
import * as authService from "./auth.service.ts";
import { generateToken, verifyToken, type TokenScope } from "../../shared/utils/jwtUtil.ts";
import Config from "../../configs.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { changePasswordSchema, loginSchema } from "./auth.schema.ts";
import { clearSessionCookie, SESSION_COOKIE_OPTIONS } from "./auth.cookie.ts";
import { endSession, registerSession } from "./auth.session.ts";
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

interface SessionSubject {
  id: string;
  name: string;
  email: string;
  passwordChangedAt: number;
}

/** Emite o JWT, define o cookie e registra a janela de inatividade. */
function issueSession(res: Response, subject: SessionSubject, scope: TokenScope): void {
  const sessionId = randomUUID();
  const token = generateToken({
    id: subject.id,
    name: subject.name,
    email: subject.email,
    password_changed_at: subject.passwordChangedAt,
    sid: sessionId,
    scope,
  });

  res.cookie(Config.COOKIE_NAME, token, SESSION_COOKIE_OPTIONS);
  registerSession(sessionId);
}

export const logout = (req: Request, res: Response) => {
  const rawToken: unknown = req.cookies?.[Config.COOKIE_NAME];

  if (typeof rawToken === "string" && rawToken.length > 0) {
    try {
      endSession(verifyToken(rawToken).sid);
    } catch (error) {
      // Logout é idempotente: token inválido/expirado não impede limpar o
      // cookie. Qualquer erro que não seja de autenticação sobe.
      if (!(error instanceof AppError && error.statusCode === 401)) {
        throw error;
      }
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

  if (foundUser.mustChangePassword) {
    issueSession(res, foundUser, "change_password");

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

  issueSession(res, foundUser, "session");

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
export const touchSession = (req: Request, res: Response): Response => {
  return res.status(200).json(requireSessionInfo(req));
};

export const changePassword = async (req: Request, res: Response) => {
  const parsed = changePasswordSchema.safeParse(req.body);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const userId = authedUserId(req);
  const updated = await authService.changePassword(userId, parsed.data, req.ip);

  issueSession(res, updated, "session");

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
