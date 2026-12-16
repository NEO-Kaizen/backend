import type { NextFunction, Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { actorHasBaseAdministratorProfile } from "./portalConfig.export.repository.ts";

/** Restricts this operation to the canonical non-root Administrator profile. */
export async function requireBaseAdministrator(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  if (!req.user) {
    next(new AppError("Token inválido ou expirado", 401));
    return;
  }
  const profileId = Number(req.user.profileId);
  if (!Number.isSafeInteger(profileId) || !(await actorHasBaseAdministratorProfile(profileId))) {
    next(
      new AppError(
        "Acesso restrito ao perfil Administrador.",
        403,
        "INSUFFICIENT_ROLE_PERMISSIONS",
      ),
    );
    return;
  }
  next();
}
