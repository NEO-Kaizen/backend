import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import { buildZodFieldErrors } from "../../shared/validation/zodErrors.ts";
import { requesterUpdatePayloadSchema } from "./requests.schema.ts";
import { updateRequesterRequest } from "./requests-requester-update.service.ts";

/**
 * Controller novo da RF27 (issue #261). O controller de edição interna
 * permanece intocado: a rota do titular tem handler, service e repository
 * próprios. O titular aceita os mesmos blocos editáveis, mais horários e
 * anexos; o prazo é comparado ao valor salvo no service.
 */
export const patchRequesterRequest = async (req: Request, res: Response): Promise<Response> => {
  const protocol = req.params.protocol;
  if (typeof protocol !== "string" || protocol.trim() === "") {
    throw new AppError("Protocolo é obrigatório", 400);
  }

  if (!req.user) {
    throw new AppError("Sessão inválida", 401);
  }
  if (!req.permissions) {
    throw new AppError("Permissões não carregadas para esta operação", 403);
  }

  let rawPayload: unknown = req.body;
  if (req.is("multipart/form-data")) {
    if (typeof req.body?.payload !== "string") {
      throw new AppError("A parte payload é obrigatória e deve conter JSON.", 400);
    }
    try {
      rawPayload = JSON.parse(req.body.payload);
    } catch {
      throw new AppError("A parte payload deve conter JSON válido.", 400);
    }
  }

  const parsed = requesterUpdatePayloadSchema.safeParse(rawPayload);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  const actor = {
    id: Number(req.user.id),
    email: req.user.email,
    permissions: req.permissions,
  };
  if (!Number.isInteger(actor.id)) {
    throw new AppError("Token inválido ou expirado", 401);
  }

  const attachments = !req.files
    ? []
    : Array.isArray(req.files)
      ? req.files
      : (req.files.attachments ?? []);
  const response = await updateRequesterRequest(
    protocol.trim(),
    parsed.data,
    attachments,
    actor,
    req.ip,
  );
  return res.status(200).json(response);
};
