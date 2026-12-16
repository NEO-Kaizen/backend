import jwt from "jsonwebtoken";
import type { SignOptions } from "jsonwebtoken";
import { AppError } from "../errors/AppError.ts";
import Config from "../../configs.ts";

const { sign, verify } = jwt;
const { JsonWebTokenError, NotBeforeError, TokenExpiredError } = jwt;

export type TokenScope = "session" | "change_password";

export interface TokenPayload {
  id: string;
  name: string;
  email: string;
  /** Época (ms) de `users.password_changed_at` no momento da emissão — usado
   *  para revogar tokens emitidos antes de uma troca/redefinição de senha. */
  password_changed_at: number;
  /** Identificador estável da sessão, usado para rastrear inatividade. */
  sid: string;
  scope?: TokenScope;
}

export function generateToken(payload: TokenPayload): string {
  const secret = Config.JWT_SECRET;
  const expiresIn = Config.JWT_EXPIRES_IN as SignOptions["expiresIn"];

  if (!secret) {
    throw new Error("Variável de ambiente JWT_SECRET não está definida");
  }

  return sign(payload, secret, { expiresIn });
}

export function verifyToken(token: string): TokenPayload {
  const secret = Config.JWT_SECRET;

  if (!secret) {
    throw new Error("Variável de ambiente JWT_SECRET não está definida");
  }

  let decoded: unknown;

  try {
    decoded = verify(token, secret);
  } catch (error) {
    if (
      error instanceof TokenExpiredError ||
      error instanceof JsonWebTokenError ||
      error instanceof NotBeforeError
    ) {
      throw new AppError("Token inválido ou expirado", 401, "unauthenticated");
    }

    throw error;
  }

  if (typeof decoded !== "object" || decoded === null) {
    throw new AppError("Token inválido", 401, "unauthenticated");
  }

  const payload = decoded as Record<string, unknown>;

  if (
    typeof payload.id !== "string" ||
    typeof payload.name !== "string" ||
    typeof payload.email !== "string" ||
    typeof payload.password_changed_at !== "number" ||
    Number.isNaN(payload.password_changed_at) ||
    typeof payload.sid !== "string" ||
    payload.sid.trim().length === 0
  ) {
    throw new AppError("Token inválido", 401, "unauthenticated");
  }

  const scope = payload.scope === "change_password" ? "change_password" : "session";

  return {
    id: payload.id,
    name: payload.name,
    email: payload.email,
    password_changed_at: payload.password_changed_at,
    sid: payload.sid,
    scope,
  };
}
