import { z } from "zod";
import { auditCatalog, type AuditEntityType } from "../../shared/audit/auditCatalog.ts";
import type { AuditHistoryQuery } from "../DTOs/auditHistory/AuditHistory.dto.ts";

const optionalPositiveInt = z.coerce.number().int().positive().optional();
const optionalDate = z.iso
  .date()
  .refine((value) => !value.startsWith("0000-"), {
    message: "Informe uma data com ano a partir de 0001.",
  })
  .optional();

function optionalFilterText(maxLength: number) {
  return z
    .string()
    .trim()
    .min(1)
    .max(maxLength)
    .refine((value) => !value.includes("\u0000"), {
      message: "Informe um texto sem caracteres nulos.",
    })
    .optional();
}

// Fonte única da verdade: valores derivados do auditCatalog. Novas entidades
// auditáveis passam a ser aceitas aqui automaticamente.
const auditEntityNames = Object.keys(auditCatalog) as [AuditEntityType, ...AuditEntityType[]];

export const auditHistoryQuerySchema = z
  .object({
    page: optionalPositiveInt,
    limit: z.coerce.number().int().positive().max(100).optional(),
    entityType: z.enum(auditEntityNames).optional(),
    from: optionalDate,
    to: optionalDate,
    user: optionalFilterText(200),
    actionType: optionalFilterText(100),
    search: optionalFilterText(200),
    order: z.enum(["asc", "desc"]).optional(),
    format: z.literal("xlsx").optional(),
  })
  .strict()
  .refine(({ from, to }) => !from || !to || from <= to, {
    message: "A data final deve ser igual ou posterior à data inicial.",
    path: ["to"],
  })
  .transform((query) => ({
    ...query,
    page: query.page ?? 1,
    limit: query.limit ?? 20,
  })) satisfies z.ZodType<AuditHistoryQuery>;
