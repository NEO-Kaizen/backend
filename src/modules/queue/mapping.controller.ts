// Handlers HTTP do subfluxo de Mapeamento (`/queue/requests/:protocol/mapping`).
// Enxutos: validam a forma do request e delegam as regras ao service.
import type { Request, Response } from "express";
import { z } from "zod";
import { permissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import { buildZodFieldErrors } from "../../shared/validation/zodErrors.ts";
import {
  cancelMappingAppointmentPayloadSchema,
  createMappingAppointmentPayloadSchema,
  mappingPayloadSchema,
  rescheduleMappingAppointmentPayloadSchema,
} from "./mapping.schemas.ts";
import {
  cancelMappingAppointmentService,
  confirmMappingAppointmentService,
  createMappingAppointmentService,
  getMappingService,
  listMappingAppointmentsService,
  rescheduleMappingAppointmentService,
  upsertMappingService,
} from "./mapping.service.ts";

/** Valida e devolve `req.params.protocol` — mesmo padrão do módulo `requests`. */
function assertProtocolParam(req: Request): string {
  const protocol = req.params.protocol;

  if (!protocol || typeof protocol !== "string" || protocol.trim() === "") {
    throw new AppError("Protocolo é obrigatório", 400);
  }

  return protocol.trim();
}

export const getMappingController = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  return res
    .status(200)
    .json(await getMappingService(protocol, permissionActorFromRequest(req), req.ip));
};

export const putMappingController = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  // Ator validado ANTES do parse do payload: sessão inválida/expirada responde
  // 401 mesmo com body malformado (precedência de autenticação sobre validação).
  const actor = permissionActorFromRequest(req);

  const body: unknown = req.body;
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("O payload deve ser um objeto JSON.", 400);
  }

  const parsed = mappingPayloadSchema.safeParse(body);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  const response = await upsertMappingService(protocol, parsed.data, actor, req.ip);

  return res.status(200).json(response);
};

/** Valida o `appointmentId` (uuid) do path — `400` antes de checar o recurso. */
function assertAppointmentIdParam(req: Request): string {
  const appointmentId = req.params.appointmentId;
  const parsed = z.string().trim().uuid().safeParse(appointmentId);

  if (!parsed.success) {
    throw new AppError("Identificador do agendamento inválido.", 400);
  }

  return parsed.data;
}

function assertBodyObject(body: unknown): void {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw new AppError("O payload deve ser um objeto JSON.", 400);
  }
}

export const listMappingAppointmentsController = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  return res
    .status(200)
    .json(await listMappingAppointmentsService(protocol, permissionActorFromRequest(req), req.ip));
};

export const createMappingAppointmentController = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const actor = permissionActorFromRequest(req);
  const body: unknown = req.body;
  assertBodyObject(body);

  const parsed = createMappingAppointmentPayloadSchema.safeParse(body);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  return res
    .status(201)
    .json(await createMappingAppointmentService(protocol, parsed.data, actor, req.ip));
};

export const confirmMappingAppointmentController = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const appointmentId = assertAppointmentIdParam(req);
  const actor = permissionActorFromRequest(req);

  return res
    .status(200)
    .json(await confirmMappingAppointmentService(protocol, appointmentId, actor, req.ip));
};

export const cancelMappingAppointmentController = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const appointmentId = assertAppointmentIdParam(req);
  const actor = permissionActorFromRequest(req);
  const body: unknown = req.body;
  assertBodyObject(body);

  const parsed = cancelMappingAppointmentPayloadSchema.safeParse(body);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  return res
    .status(200)
    .json(
      await cancelMappingAppointmentService(protocol, appointmentId, parsed.data, actor, req.ip),
    );
};

export const rescheduleMappingAppointmentController = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const appointmentId = assertAppointmentIdParam(req);
  const actor = permissionActorFromRequest(req);
  const body: unknown = req.body;
  assertBodyObject(body);

  const parsed = rescheduleMappingAppointmentPayloadSchema.safeParse(body);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  return res
    .status(200)
    .json(
      await rescheduleMappingAppointmentService(
        protocol,
        appointmentId,
        parsed.data,
        actor,
        req.ip,
      ),
    );
};
