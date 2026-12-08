import { z } from "zod";
import type { DashboardQuery } from "../DTOs/reports/Dashboard.dto.ts";

const optionalDate = z.iso.date("Data inválida — use o formato AAAA-MM-DD.").optional();
const optionalId = z.coerce.number().int().positive().optional();

export const dashboardQuerySchema = z
  .object({
    from: optionalDate,
    to: optionalDate,
    situation: z.enum(["open", "closed", "overdue", "unassigned"]).optional(),
    statusId: optionalId,
    categoryId: optionalId,
    priorityId: z.union([z.coerce.number().int().positive(), z.literal("unassigned")]).optional(),
  })
  .strict()
  .refine((query) => !query.from || !query.to || query.from <= query.to, {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["from"],
  }) satisfies z.ZodType<DashboardQuery>;

const queueBaseShape = {
  search: z.string().trim().min(1).optional(),
  status: z.string().trim().min(1).optional(),
  priority: z.string().trim().min(1).optional(),
  assigneeId: z.union([z.string().trim().min(1), z.literal("unassigned")]).optional(),
  unassigned: z.coerce.boolean().optional(),
};

export const queueExportQuerySchema = z
  .object({
    ...queueBaseShape,
    fields: z.union([z.string(), z.array(z.string())]).optional(),
    presetId: z.coerce.number().int().positive().optional(),
  })
  .passthrough();