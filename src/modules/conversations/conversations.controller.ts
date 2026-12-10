import type { Request, Response } from "express";
import { namedPermissionActorFromRequest } from "../../shared/access/permissionActor.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { withPublicIdentityFailureLimit } from "../../shared/middleware/publicIdentityRateLimit.ts";
import { conversationFilesFromRequest } from "../../shared/middleware/upload.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import {
  conversationMessageParamsSchema,
  createConversationMessageSchema,
  listConversationQuerySchema,
  markConversationReadSchema,
  protocolParamsSchema,
  updateConversationMessageSchema,
  updateConversationResponseSchema,
} from "./conversations.schema.ts";
import * as service from "./conversations.service.ts";

function protocolFromRequest(req: Request): string {
  const parsed = protocolParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }
  return parsed.data.protocol;
}

function messageParamsFromRequest(req: Request): { protocol: string; messageId: string } {
  const parsed = conversationMessageParamsSchema.safeParse(req.params);
  if (!parsed.success) {
    throw new AppError(formatZodIssues(parsed.error, "params"), 400);
  }
  return parsed.data;
}

export async function getConversation(req: Request, res: Response): Promise<Response> {
  const protocol = protocolFromRequest(req);
  const query = listConversationQuerySchema.safeParse(req.query);
  if (!query.success) {
    throw new AppError(formatZodIssues(query.error, "query"), 400);
  }

  const result = req.user
    ? await service.getConversation(
        protocol,
        namedPermissionActorFromRequest(req),
        req.ip,
        query.data,
      )
    : await withPublicIdentityFailureLimit(req.ip, protocol, () =>
        service.getPublicConversation(protocol, req.requesterIdentity ?? null, query.data),
      );

  return res.status(200).json(result);
}

export async function markConversationRead(req: Request, res: Response): Promise<Response> {
  const protocol = protocolFromRequest(req);
  const body = markConversationReadSchema.safeParse(req.body);
  if (!body.success) {
    throw new AppError(formatZodIssues(body.error, "body"), 400);
  }

  const result = await service.readConversation(
    protocol,
    body.data.lastMessageId,
    namedPermissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(result);
}

export async function createConversationMessage(req: Request, res: Response): Promise<Response> {
  const protocol = protocolFromRequest(req);
  const files = conversationFilesFromRequest(req);
  const bodyInput = { ...(req.body as Record<string, unknown>) };

  // No multipart, um campo `content` vazio com anexos equivale a omitir o
  // texto: a Mensagem é só de anexo. Sem anexos, o schema continua recusando.
  if (
    req.is("multipart/form-data") &&
    files.length > 0 &&
    typeof bodyInput.content === "string" &&
    bodyInput.content.trim() === ""
  ) {
    delete bodyInput.content;
  }

  const body = createConversationMessageSchema.safeParse(bodyInput);
  if (!body.success) {
    throw new AppError(formatZodIssues(body.error, "body"), 400);
  }

  const message = req.user
    ? await service.createConversationMessage(
        protocol,
        body.data.content ?? null,
        body.data.references ?? [],
        files,
        namedPermissionActorFromRequest(req),
        req.ip,
      )
    : await withPublicIdentityFailureLimit(req.ip, protocol, () =>
        service.createPublicConversationMessage(
          protocol,
          body.data.content ?? null,
          body.data.references ?? [],
          files,
          req.requesterIdentity ?? null,
          req.ip,
        ),
      );

  return res.status(201).json(message);
}

export async function updateConversationResponse(req: Request, res: Response): Promise<Response> {
  const protocol = protocolFromRequest(req);
  const body = updateConversationResponseSchema.safeParse(req.body);
  if (!body.success) {
    throw new AppError(formatZodIssues(body.error, "body"), 400);
  }

  const result = await service.updateConversationResponse(
    protocol,
    body.data.unlocked,
    namedPermissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(result);
}

export async function updateConversationMessage(req: Request, res: Response): Promise<Response> {
  const { protocol, messageId } = messageParamsFromRequest(req);
  const body = updateConversationMessageSchema.safeParse(req.body);
  if (!body.success) {
    throw new AppError(formatZodIssues(body.error, "body"), 400);
  }

  const message = await service.updateConversationMessage(
    protocol,
    messageId,
    body.data.content,
    body.data.removeAttachmentIds ?? [],
    body.data.references,
    conversationFilesFromRequest(req),
    namedPermissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(message);
}

export async function deleteConversationMessage(req: Request, res: Response): Promise<Response> {
  const { protocol, messageId } = messageParamsFromRequest(req);

  const message = await service.deleteConversationMessage(
    protocol,
    messageId,
    namedPermissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(message);
}
