import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { createRateLimiter } from "../../shared/middleware/rateLimit.ts";

/** Rate limit do envio de e-mail de teste por conta/IP: 5 envios a cada 10 min. */
const testEmailLimiter = createRateLimiter({ windowMs: 10 * 60_000, limit: 5 });

export function rateLimitEmailTest(req: Request, _res: Response, next: NextFunction): void {
  const userId = req.user?.id;
  const key = typeof userId === "string" ? `user:${userId}` : `ip:${req.ip ?? "unknown"}`;
  if (!testEmailLimiter.checkRateLimit(key)) {
    next(new AppError("Muitos testes de e-mail. Tente novamente mais tarde.", 429, "rate_limited"));
    return;
  }
  next();
}
