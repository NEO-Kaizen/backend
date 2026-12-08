import { z } from "zod";
import { auditCatalog, type AuditEntityName } from "../../shared/audit/auditCatalog.ts";
import type { AuditHistoryQuery } from "../DTOs/auditHistory/AuditHistory.dto.ts";

const optionalPositiveInt = z.coerce.number().int().positive().optional();

const auditEntityNames = Object.keys(auditCatalog) as [AuditEntityName, ...AuditEntityName[]];

export const auditHistoryQuerySchema = z
  .object({
    page: optionalPositiveInt,
    limit: z.coerce.number().int().positive().max(100).optional(),
    entityType: z.enum(auditEntityNames).optional(),
    actorId: optionalPositiveInt,
  })
  .strict()
  .transform((query) => ({
    page: query.page ?? 1,
    limit: query.limit ?? 20,
    entityType: query.entityType ?? undefined,
    actorId: query.actorId ?? undefined,
  })) satisfies z.ZodType<AuditHistoryQuery>;

export const auditExportQuerySchema = z
  .object({
    entityType: z.enum(auditEntityNames).optional(),
    actorId: optionalPositiveInt,
    fields: z.union([z.string(), z.array(z.string())]).optional(),
    presetId: z.coerce.number().int().positive().optional(),
  })
  .passthrough();