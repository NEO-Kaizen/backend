import { z } from "zod";
import { auditCatalog, type AuditEntityType } from "../../shared/audit/auditCatalog.ts";
import type { AuditHistoryQuery } from "../DTOs/auditHistory/AuditHistory.dto.ts";

const optionalPositiveInt = z.coerce.number().int().positive().optional();

// Fonte única da verdade: valores derivados do auditCatalog. Novas entidades
// auditáveis passam a ser aceitas aqui automaticamente.
const auditEntityNames = Object.keys(auditCatalog) as [AuditEntityType, ...AuditEntityType[]];

export const auditHistoryQuerySchema = z
  .object({
    page: optionalPositiveInt,
    limit: z.coerce.number().int().positive().max(100).optional(),
    entityType: z.enum(auditEntityNames).optional(),
    protocol: z.string().trim().min(1, "Protocolo é obrigatório.").optional(),
    actorId: optionalPositiveInt,
  })
  .strict()
  .refine((query) => !query.page || query.page >= 1, {
    message: "Page deve ser maior ou igual a 1.",
    path: ["page"],
  })
  .refine((query) => !query.limit || query.limit <= 100, {
    message: "Limit não pode exceder 100.",
    path: ["limit"],
  })
  .refine((query) => !query.page || !query.limit || query.page >= 1, {
    message: "Page inválido.",
    path: ["page"],
  })
  .transform((query) => ({
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    entityType: query.entityType ?? undefined,
    protocol: query.protocol ?? undefined,
    actorId: query.actorId ?? undefined,
  })) satisfies z.ZodType<AuditHistoryQuery>;

export const auditExportFilterSchema = z
  .object({
    entityType: z.enum(auditEntityNames).optional(),
    actorId: optionalPositiveInt,
  })
  .strict();

export const auditExportQuerySchema = z
  .object({
    entityType: z.enum(auditEntityNames).optional(),
    actorId: optionalPositiveInt,
    fields: z.union([z.string(), z.array(z.string())]).optional(),
    presetId: z.coerce.number().int().positive().optional(),
  })
  .strict();

export const auditProtocolParamsSchema = z
  .object({
    protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
  })
  .strict();

export const auditAttachmentParamsSchema = z
  .object({
    id: z.coerce.number().int().positive(),
    attachmentId: z.string().uuid("Anexo inválido."),
  })
  .strict();
