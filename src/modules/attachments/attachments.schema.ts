import { z } from "zod";

export const attachmentParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório"),
  // `guid` (e não `uuid`): aceita qualquer UUID do banco, inclusive os ids de
  // seed que não seguem a variante RFC 9562.
  attachmentId: z.guid("Identificador de anexo inválido."),
});

export const archiveParamsSchema = attachmentParamsSchema.pick({ protocol: true });

export const attachmentQuerySchema = z.object({
  disposition: z
    .enum(["inline", "attachment"], {
      error: "Valor inválido para 'disposition'. Use 'inline' ou 'attachment'.",
    })
    .default("attachment"),
});
