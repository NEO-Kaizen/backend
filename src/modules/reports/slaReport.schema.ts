import { z } from "zod";
import { isOrderedDateRange } from "../../shared/datetime/businessDay.ts";
import type { SlaReportQuery } from "../DTOs/reports/SlaReport.dto.ts";

const optionalDate = z.iso.date("Data inválida — use o formato AAAA-MM-DD.").optional();
const optionalId = z.coerce.number().int().positive().optional();

export const slaReportQuerySchema = z
  .object({
    from: optionalDate,
    to: optionalDate,
    categoryId: optionalId,
    priorityId: z.union([z.coerce.number().int().positive(), z.literal("unassigned")]).optional(),
  })
  .strict()
  .refine((query) => isOrderedDateRange(query), {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["from"],
  })
  .refine((query) => !query.from || query.from <= new Date().toISOString().slice(0, 10), {
    message: "A data inicial não pode estar no futuro.",
    path: ["from"],
  }) satisfies z.ZodType<SlaReportQuery>;
