import { z } from "zod";
import {
  allowedKeys,
  auditLogExportFields,
  queueExportFields,
} from "../../shared/export/exportPolicy.ts";

export const exportResourceSchema = z.enum(["queue", "audit_logs"]);
export type ExportResourceName = z.infer<typeof exportResourceSchema>;

const queueFieldKeys = allowedKeys(queueExportFields);
const auditFieldKeys = allowedKeys(auditLogExportFields);

function refineFields(resource: ExportResourceName, fields: string[] | undefined): boolean {
  if (!fields || fields.length === 0) return true;
  const allowed = resource === "queue" ? queueFieldKeys : auditFieldKeys;
  return fields.every((f) => allowed.has(f));
}

export const createPresetSchema = z
  .object({
    resource: exportResourceSchema,
    name: z.string().trim().min(1, "Nome é obrigatório.").max(80, "Nome muito longo."),
    config: z
      .object({
        filters: z.record(z.string(), z.unknown()).optional().default({}),
        fields: z.array(z.string().trim().min(1)).max(60).optional(),
      })
      .strict(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (!refineFields(value.resource, value.config.fields)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["config", "fields"],
        message: "Campos inválidos para o recurso informado.",
      });
    }
  });

export type CreatePresetInput = z.infer<typeof createPresetSchema>;

export const presetResourceQuerySchema = z
  .object({
    resource: exportResourceSchema,
  })
  .strict();

export const presetIdParamsSchema = z
  .object({
    id: z.coerce.number().int("ID inválido").positive("ID inválido"),
  })
  .strict();
