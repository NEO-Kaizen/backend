import type { Request, Response } from "express";
import { permissionActorFromRequest } from "../../shared/access/requestAccess.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { conversationFilesFromRequest } from "../../shared/middleware/upload.ts";
import { formatZodIssues } from "../../shared/validation/zodErrors.ts";
import {
  conversationMessageParamsSchema,
  createConversationMessageSchema,
  listConversationQuerySchema,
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

  const result = await service.getConversation(
    protocol,
    permissionActorFromRequest(req),
    req.ip,
    query.data,
  );

  return res.status(200).json(result);
}

export async function createConversationMessage(req: Request, res: Response): Promise<Response> {
  const protocol = protocolFromRequest(req);
  const body = createConversationMessageSchema.safeParse(req.body);
  if (!body.success) {
    throw new AppError(formatZodIssues(body.error, "body"), 400);
  }

  const message = await service.createConversationMessage(
    protocol,
    body.data.content ?? null,
    conversationFilesFromRequest(req),
    permissionActorFromRequest(req),
    req.ip,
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
    permissionActorFromRequest(req),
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
    conversationFilesFromRequest(req),
    permissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(message);
}

export async function deleteConversationMessage(req: Request, res: Response): Promise<Response> {
  const { protocol, messageId } = messageParamsFromRequest(req);

  const message = await service.deleteConversationMessage(
    protocol,
    messageId,
    permissionActorFromRequest(req),
    req.ip,
  );

  return res.status(200).json(message);
}
