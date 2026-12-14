import { z } from "zod";
import type { PauseSlaPayload, ResumeSlaPayload } from "../DTOs/sla/Sla.dto.ts";

export const slaProtocolParamsSchema = z.strictObject({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
});

export const pauseSlaSchema = z
  .strictObject({
    reason: z.enum(["requester", "third_party"], {
      error: "Motivo deve ser `requester` ou `third_party`.",
    }),
    justification: z
      .string()
      .trim()
      .min(3, "Justificativa deve ter ao menos 3 caracteres.")
      .max(1000, "Justificativa deve ter no máximo 1.000 caracteres."),
    dependencyDescription: z
      .string()
      .trim()
      .min(3, "Descrição da dependência deve ter ao menos 3 caracteres.")
      .max(1000, "Descrição da dependência deve ter no máximo 1.000 caracteres."),
    supplierName: z
      .string()
      .trim()
      .min(1, "Fornecedor é obrigatório quando o motivo é `third_party`.")
      .max(150, "Fornecedor deve ter no máximo 150 caracteres.")
      .optional(),
    externalProtocol: z
      .string()
      .trim()
      .min(1, "Protocolo externo não pode ser vazio.")
      .max(100, "Protocolo externo deve ter no máximo 100 caracteres.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.reason === "third_party" && data.supplierName === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["supplierName"],
        message: "Fornecedor é obrigatório quando o motivo é `third_party`.",
      });
    }
  }) satisfies z.ZodType<PauseSlaPayload>;

export const resumeSlaSchema = z.strictObject({
  resumeNote: z
    .string()
    .trim()
    .min(1, "Nota de retomada não pode ser vazia.")
    .max(1000, "Nota de retomada deve ter no máximo 1.000 caracteres.")
    .optional(),
}) satisfies z.ZodType<ResumeSlaPayload>;
