import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { createRateLimiter } from "../../shared/middleware/rateLimit.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import { testEmailSchema } from "./connectors.schema.ts";

/** Rate limit do envio de e-mail de teste por conta autenticada: 5 envios a cada 10 min. */
const testEmailLimiter = createRateLimiter({ windowMs: 10 * 60_000, limit: 5 });

/** Valida o corpo ANTES de consumir o limite, para 400 não queimar cota. */
export function validateTestEmailBody(req: Request, _res: Response, next: NextFunction): void {
  const parsed = testEmailSchema.safeParse(req.body);
  if (!parsed.success) {
    next(new AppError(formatZodIssues(parsed.error, "body"), 400));
    return;
  }
  next();
}

/** Permite isolar testes sem depender da ordem de execução. */
export function resetEmailTestRateLimit(): void {
  testEmailLimiter.clearRateLimit();
}

export function rateLimitEmailTest(req: Request, _res: Response, next: NextFunction): void {
  // Toda rota autenticada tem `req.user`, então o limite é por conta; o IP é
  // apenas defesa em profundidade caso o middleware não populate o usuário.
  const userId = req.user?.id;
  const key = typeof userId === "string" ? `user:${userId}` : `ip:${req.ip ?? "unknown"}`;
  testEmailLimiter.cleanup();
  if (!testEmailLimiter.checkRateLimit(key)) {
    next(new AppError("Muitos testes de e-mail. Tente novamente mais tarde.", 429, "rate_limited"));
    return;
  }
  next();
}
