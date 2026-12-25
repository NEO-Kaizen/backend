import { z } from "zod";
import { emailSchema } from "../../shared/validation/fieldSchemas.ts";

/** Validação de borda do Conector de e-mail (RF31). */

export const updateEmailConfigSchema = z
  .object({
    provider: z.literal("smtp").optional(),
    host: z.string().trim().min(1).max(255).nullable().optional(),
    port: z.number().int().min(1).max(65535).nullable().optional(),
    senderEmail: emailSchema.nullable().optional(),
    senderName: z.string().trim().min(1).max(120).nullable().optional(),
    isActive: z.boolean().optional(),
    credential: z.string().max(1024).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Informe ao menos um campo para alterar.");

export type UpdateEmailConfigBody = z.infer<typeof updateEmailConfigSchema>;

export const testEmailSchema = z.object({ to: emailSchema }).strict();

export type TestEmailBody = z.infer<typeof testEmailSchema>;

export const reprocessEmailSchema = z.object({ operationId: z.uuid().optional() }).strict();

export type ReprocessEmailBody = z.infer<typeof reprocessEmailSchema>;

export const listPendingQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
  })
  .strict();

export type ListPendingQuery = z.infer<typeof listPendingQuerySchema>;
