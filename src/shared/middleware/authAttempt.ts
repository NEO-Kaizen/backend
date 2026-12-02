import type { Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import { authMiddleware } from "./auth.ts";

/**
 * Executa o `authMiddleware` sem interromper a cadeia do Express e devolve o
 * erro de autenticação, quando houver. Permite que guards do modo `PUBLIC`
 * tratem uma sessão inválida como ausência de sessão.
 */
export async function authenticateAndCaptureError(
  req: Request,
  res: Response,
): Promise<unknown | null> {
  let authError: unknown = null;

  await authMiddleware(req, res, (error?: unknown) => {
    authError = error ?? null;
  });

  return authError;
}

/** `true` para 401 — sessão ausente, inválida, expirada ou revogada. */
export function isUnauthorizedError(error: unknown): error is AppError {
  return error instanceof AppError && error.statusCode === 401;
}
