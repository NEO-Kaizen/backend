import type { Request, Response } from "express";
import { AppError } from "../../shared/errors/AppError.ts";
import { ValidationError } from "../../shared/errors/ValidationError.ts";
import type { EffectivePermission } from "../../shared/catalog/permissionCatalog.ts";
import { saveFiles } from "../../shared/storage/fileStorage.ts";
import { buildZodFieldErrors, formatZodIssues } from "../../shared/validation/zodErrors.ts";
import {
  assignAnalystSchema,
  assignRequestSchema,
  cancelRequestSchema,
  createRequestPayloadSchema,
  listAuthenticatedRequestsQuerySchema,
  listRequestsQuerySchema,
  reopenRequestSchema,
  updateRequestPayloadSchema,
  updateStatusSchema,
} from "./requests.schema.ts";
import * as service from "./requests.service.ts";
import type { TrackingCaller } from "./requests.service.ts";
import { reopenRequest } from "./requests-reopen.service.ts";
import {
  discardDuplicateSignaling,
  rejectDuplicateSignalingCandidate,
} from "./duplicateSignalingReview.service.ts";
import {
  discardDuplicateSignalingSchema,
  rejectDuplicateSignalingCandidateSchema,
} from "../duplicates/duplicates.schema.ts";

/**
 * `req.user` só existe quando o `requireAccessMode`/`authMiddleware` autenticou
 * a request — ou seja, no modo AUTHENTICATED. No modo PUBLIC é `undefined`.
 */
function authenticatedUserId(req: Request): number | undefined {
  return req.user ? Number(req.user.id) : undefined;
}

function requireAuthenticatedUserId(req: Request): number {
  const userId = authenticatedUserId(req);

  if (userId === undefined) {
    throw new AppError("Sessão inválida", 401);
  }

  return userId;
}

/** Credencial dual compartilhada pelo Acompanhamento e pela seção de duplicidade. */
function trackingCaller(req: Request): TrackingCaller {
  return { user: req.user, requesterIdentity: req.requesterIdentity ?? null };
}

export const getRequestsByProtocol = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const foundRequest = await service.findRequest(protocol, authenticatedUserId(req));

  return res.status(200).json(foundRequest);
};

// Acompanhamento bimodal do solicitante (regras em `docs/rules/pending-items.md`):
// sessão do Solicitante → `authenticated`; identidade pública → `public`. A
// decisão de modo e o owner-check ficam no service.
export const getTracking = async (req: Request, res: Response): Promise<Response> => {
  const response = await service.getTracking(assertProtocolParam(req), trackingCaller(req));

  return res.set("Cache-Control", "private, no-store").status(200).json(response);
};

// Seção de duplicidade do Acompanhamento (RF16 — issue #211). Mesma credencial
// dual e mesmo recorte do `tracking`; o service exclui a própria Solicitação.
// A resposta varia por chamador, por isso não pode ser cacheada.
export const getRequestDuplicates = async (req: Request, res: Response): Promise<Response> => {
  const response = await service.getRequestDuplicates(
    assertProtocolParam(req),
    trackingCaller(req),
  );

  return res.set("Cache-Control", "private, no-store").status(200).json(response);
};

export const postReopenRequest = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const parsed = reopenRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }
  if (!req.user) {
    throw new AppError("Sessão inválida", 401);
  }

  const response = await reopenRequest({
    protocol,
    actor: actorFromRequest(req),
    justification: parsed.data.justification,
    closureRef: parsed.data.closureRef,
    ipAddress: req.ip,
  });
  return res.status(200).json(response);
};

// Consulta administrativa/interna (issue #48) — difere de getRequestsByProtocol
// (pública, issue #34): exige autenticação e perfil interno (ver
// requests.router.ts) e retorna o DTO interno completo (RequestInternalDetailDTO).
export const getInternalRequestByProtocol = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const request = await service.findInternalByProtocol(protocol, actorFromRequest(req));

  return res.status(200).json(request);
};

/** Valida e devolve `req.params.protocol` — comum aos dois handlers da rota. */
function assertProtocolParam(req: Request): string {
  const protocol = req.params.protocol;

  if (!protocol || typeof protocol !== "string" || protocol.trim() === "") {
    throw new AppError("Protocolo é obrigatório", 400);
  }

  return protocol.trim();
}

/** Ator autenticado (id numérico + e-mail + papel) — `req.user` vem do authMiddleware. */
function actorFromRequest(req: Request): {
  id: number;
  email: string;
  permissions: EffectivePermission[];
} {
  if (!req.user) {
    throw new AppError("Token inválido ou expirado", 401);
  }
  const id = Number(req.user.id);
  if (!Number.isInteger(id)) {
    throw new AppError("Token inválido ou expirado", 401);
  }
  if (!req.permissions) {
    throw new AppError("Permissões não carregadas para esta operação", 403);
  }
  return { id, email: req.user.email, permissions: req.permissions };
}

// Atualização interna dos blocos editáveis (issue #88) — modo de edição inline
// da tela `/(admin)/fila/[protocolo]`. Autenticação e perfil no router;
// autorização por atribuição (issue #121) no service.
export const patchInternalRequestByProtocol = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const parsed = updateRequestPayloadSchema.safeParse(req.body);
  if (!parsed.success) {
    const { message, fields } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  const updated = await service.updateInternalRequest(
    protocol,
    parsed.data,
    actorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(updated);
};

export const postRequest = async (req: Request, res: Response): Promise<Response> => {
  const payloadPart: unknown = req.body?.payload;

  if (typeof payloadPart !== "string" || payloadPart.trim() === "") {
    throw new AppError("Parte 'payload' ausente no corpo da requisição.", 400);
  }

  let request: unknown;
  try {
    request = JSON.parse(payloadPart);
  } catch {
    throw new AppError("A parte 'payload' contém um JSON inválido.", 400);
  }

  const parsed = createRequestPayloadSchema.safeParse(request);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }
  const multerFiles = req.files;
  const attachments =
    multerFiles && !Array.isArray(multerFiles) ? (multerFiles.attachments ?? []) : [];
  const savedAttachments = await saveFiles(attachments);

  const response = await service.registerRequest(
    parsed.data,
    savedAttachments,
    authenticatedUserId(req),
  );

  return res.status(201).json(response);
};

export const getRequestsByEmail = async (req: Request, res: Response): Promise<Response> => {
  // Sessão presente: a listagem é sempre escopada à identidade da sessão,
  // mesmo com o portal em `PUBLIC` (a sessão decide qual porta o ator usa).
  if (req.user) {
    if (req.query.email !== undefined) {
      throw new AppError("O parâmetro 'email' não é aceito com sessão autenticada.", 400);
    }

    const parsed = listAuthenticatedRequestsQuerySchema.safeParse(req.query);

    if (!parsed.success) {
      throw new AppError(formatZodIssues(parsed.error), 400);
    }

    const requests = await service.listRequestsByEmail(
      parsed.data,
      requireAuthenticatedUserId(req),
    );

    return res.status(200).json(requests);
  }

  if (req.query.email === undefined) {
    throw new AppError("Parâmetro obrigatório ausente: email", 400);
  }

  const parsed = listRequestsQuerySchema.safeParse(req.query);

  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const requests = await service.listRequestsByEmail(parsed.data);

  return res.status(200).json(requests);
};

export const getAssignees = async (_req: Request, res: Response): Promise<Response> => {
  return res.status(200).json(await service.listAssignees());
};

export const patchAssignee = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const parsed = assignRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.assignResponsible(
    protocol,
    parsed.data,
    actorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(response);
};

export const patchInternalAssignee = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const parsed = assignAnalystSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.assignAnalyst(
    protocol,
    parsed.data,
    actorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(response);
};

export const patchRequestStatus = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const parsed = updateStatusSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error), 400);
  }

  const response = await service.updateRequestStatus(
    protocol,
    parsed.data,
    actorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(response);
};

export const postCancelRequest = async (req: Request, res: Response): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const parsed = cancelRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    const { fields, message } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  const response = await service.cancelRequest(
    protocol,
    parsed.data,
    actorFromRequest(req),
    req.ip,
  );
  return res.status(200).json(response);
};

/**
 * RF33.2 (issue #361) — rejeita individualmente uma candidata da Sinalização
 * da Solicitação-fonte. `candidateProtocol` vem da URL; o body exige
 * justificativa. A rota já aplica `request:status_change`; o service aplica a
 * Custódia da linha-fonte (404 anti-enumeração) e grava Auditoria na mesma
 * transação.
 */
export const postRejectDuplicateSignalingCandidate = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);
  const candidateProtocol = assertProtocolParamCandidate(req);

  const parsed = rejectDuplicateSignalingCandidateSchema.safeParse(req.body);
  if (!parsed.success) {
    const { fields, message } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  const response = await rejectDuplicateSignalingCandidate(
    protocol,
    candidateProtocol,
    actorFromRequest(req),
    parsed.data.justification,
    req.ip,
  );

  return res.status(200).json(response);
};

/**
 * RF33.2 (issue #361) — descarta permanentemente a Sinalização da
 * Solicitação-fonte (rejeitar todas). O body exige justificativa. A rota já
 * aplica `request:status_change`; o service aplica a Custódia da linha-fonte
 * (404 anti-enumeração) e grava Auditoria na mesma transação.
 */
export const postDiscardDuplicateSignaling = async (
  req: Request,
  res: Response,
): Promise<Response> => {
  const protocol = assertProtocolParam(req);

  const parsed = discardDuplicateSignalingSchema.safeParse(req.body);
  if (!parsed.success) {
    const { fields, message } = buildZodFieldErrors(parsed.error);
    throw new ValidationError(fields, message);
  }

  const response = await discardDuplicateSignaling(
    protocol,
    actorFromRequest(req),
    parsed.data.justification,
    req.ip,
  );

  return res.status(200).json(response);
};

/** Valida e devolve `req.params.candidateProtocol` (protocolo da candidata). */
function assertProtocolParamCandidate(req: Request): string {
  const candidateProtocol = req.params.candidateProtocol;

  if (
    !candidateProtocol ||
    typeof candidateProtocol !== "string" ||
    candidateProtocol.trim() === ""
  ) {
    throw new AppError("Protocolo da candidata é obrigatório", 400);
  }

  return candidateProtocol.trim();
}
