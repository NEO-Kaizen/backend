import { z } from "zod";
import { auditCatalog, type AuditEntityType } from "../../shared/audit/auditCatalog.ts";
import type { AuditHistoryQuery } from "../DTOs/auditHistory/AuditHistory.dto.ts";

const optionalPositiveInt = z.coerce.number().int().positive().optional();

// Fonte única da verdade: valores derivados do auditCatalog. Novas entidades
// auditáveis passam a ser aceitas aqui automaticamente.
const auditEntityNames = Object.keys(auditCatalog) as [AuditEntityType, ...AuditEntityType[]];

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida. Use o formato AAAA-MM-DD.")
  .refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00Z`)), "Data inválida.");

const optionalText = z.string().trim().max(200).optional();

/** Filtros comuns à listagem e à exportação. */
const auditFilterShape = {
  entityType: z.enum(auditEntityNames).optional(),
  actorId: optionalPositiveInt,
  from: isoDate.optional(),
  to: isoDate.optional(),
  user: optionalText,
  actionType: optionalText,
  search: optionalText,
  order: z.enum(["asc", "desc"]).optional(),
};

export const auditExportFilterKeys = Object.keys(auditFilterShape) as Array<
  keyof typeof auditFilterShape
>;

function rejectInvertedRange(
  query: { from?: string; to?: string },
  context: z.RefinementCtx,
): void {
  if (query.from && query.to && query.from > query.to) {
    context.addIssue({
      code: "custom",
      path: ["to"],
      message: "A data final deve ser igual ou posterior à data inicial.",
    });
  }
}

export const auditHistoryQuerySchema = z
  .object({
    page: optionalPositiveInt,
    limit: z.coerce.number().int().positive().max(100).optional(),
    ...auditFilterShape,
    protocol: z.string().trim().min(1, "Protocolo é obrigatório.").optional(),
  })
  .strict()
  .superRefine(rejectInvertedRange)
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
    from: query.from ?? undefined,
    to: query.to ?? undefined,
    user: query.user || undefined,
    actionType: query.actionType || undefined,
    search: query.search || undefined,
    order: query.order ?? "desc",
  })) satisfies z.ZodType<AuditHistoryQuery>;

export const auditExportFilterSchema = z
  .object(auditFilterShape)
  .strict()
  .superRefine(rejectInvertedRange);

export const auditExportQuerySchema = z
  .object({
    ...auditFilterShape,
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
