import type { Response } from "express";
import Config from "../../configs.ts";

/** Opções do cookie de sessão usado no login e na troca de senha. */
export const SESSION_COOKIE_OPTIONS = {
  maxAge: Config.COOKIE_MAX_AGE,
  httpOnly: true,
  sameSite: "lax",
  secure: Config.NODE_ENV === "production",
} as const;

const CLEAR_SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: Config.NODE_ENV === "production",
} as const;

/**
 * Invalida o cookie no navegador. Os atributos precisam casar com os usados na
 * emissão; `clearCookie` já define `Expires` no passado e `Max-Age=0`.
 */
export function clearSessionCookie(res: Response): void {
  res.clearCookie(Config.COOKIE_NAME, CLEAR_SESSION_COOKIE_OPTIONS);
}
