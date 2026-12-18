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
    actorId: optionalPositiveInt,
    protocol: z.string().trim().min(1, "Protocolo é obrigatório.").optional(),
  })
  .strict()
  .transform((query) => ({
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    entityType: query.entityType ?? undefined,
    actorId: query.actorId ?? undefined,
    protocol: query.protocol ?? undefined,
  })) satisfies z.ZodType<AuditHistoryQuery>;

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

export const auditExportQuerySchema = z
  .object({
    entityType: z.enum(auditEntityNames).optional(),
    actorId: optionalPositiveInt,
    fields: z.union([z.string(), z.array(z.string())]).optional(),
    presetId: z.coerce.number().int().positive().optional(),
  })
  .passthrough();
