import { z } from "zod";
import { auditExportFilterSchema } from "../auditHistory/auditHistory.schema.ts";
import { queueFilterQuerySchema } from "../queue/queue.schemas.ts";
import {
  allowedKeys,
  auditLogExportFields,
  EXPORT_RESOURCES,
  queueExportFields,
} from "../../shared/export/exportPolicy.ts";

export const exportResourceSchema = z.enum(EXPORT_RESOURCES);
export type ExportResourceName = z.infer<typeof exportResourceSchema>;

const queueFieldKeys = allowedKeys(queueExportFields);
const auditFieldKeys = allowedKeys(auditLogExportFields);

function refineFields(resource: ExportResourceName, fields: string[] | undefined): boolean {
  if (!fields || fields.length === 0) return true;
  const allowed = resource === "queue" ? queueFieldKeys : auditFieldKeys;
  return fields.every((field) => allowed.has(field));
}

function refineFilters(
  resource: ExportResourceName,
  filters: Record<string, unknown>,
): string | null {
  const schema = resource === "queue" ? queueFilterQuerySchema : auditExportFilterSchema;
  if (schema.safeParse(filters).success) return null;
  return resource === "queue"
    ? "Filtros inválidos para a fila."
    : "Filtros inválidos para o histórico de logs.";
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

    const filterError = refineFilters(value.resource, value.config.filters);
    if (filterError) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["config", "filters"],
        message: filterError,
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
