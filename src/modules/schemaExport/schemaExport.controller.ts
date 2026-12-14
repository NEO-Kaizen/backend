import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { exportDatabaseSchema } from "./schemaExport.service.ts";

function actorUserId(req: Request): number {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const id = Number(req.user.id);
  if (!Number.isInteger(id)) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  return id;
}

export async function exportSchemaController(req: Request, res: Response): Promise<Response> {
  const file = await exportDatabaseSchema({
    userId: actorUserId(req),
    ipAddress: req.ip,
  });

  return res
    .status(200)
    .set({
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="${file.filename}"`,
      "Content-Type": "application/sql; charset=utf-8",
      "X-Content-Type-Options": "nosniff",
    })
    .send(file.content);
}
