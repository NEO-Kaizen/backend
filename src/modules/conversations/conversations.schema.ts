import { z } from "zod";

export const protocolParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
});

export const conversationMessageParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
  messageId: z.string().regex(/^[1-9]\d*$/, "Mensagem inválida."),
});

const cursorPayloadSchema = z.object({
  id: z.string().regex(/^[1-9]\d*$/, "Cursor inválido."),
});

/**
 * Cursor opaco para o histórico. O histórico é lido do mais novo para o mais
 * antigo; o cursor aponta para a Mensagem mais antiga da página anterior.
 */
export const listConversationQuerySchema = z.object({
  limit: z.coerce
    .number("limit inválido.")
    .int("limit inválido.")
    .min(1, "limit deve estar entre 1 e 50.")
    .max(50, "limit deve estar entre 1 e 50.")
    .default(20),
  cursor: z
    .string()
    .trim()
    .optional()
    .transform((raw, ctx): string | undefined => {
      if (raw === undefined) {
        return undefined;
      }

      let decoded: unknown;
      try {
        decoded = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
      } catch {
        ctx.addIssue({ code: "custom", message: "Cursor inválido." });
        return z.NEVER;
      }

      const payload = cursorPayloadSchema.safeParse(decoded);
      if (!payload.success) {
        ctx.addIssue({ code: "custom", message: "Cursor inválido." });
        return z.NEVER;
      }

      const idNum = Number(payload.data.id);
      if (!Number.isSafeInteger(idNum)) {
        ctx.addIssue({ code: "custom", message: "Cursor inválido." });
        return z.NEVER;
      }

      return payload.data.id;
    }),
});

export const createConversationMessageSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "A mensagem não pode estar vazia.")
      .max(2000, "A mensagem deve ter no máximo 2.000 caracteres."),
  })
  .strict();

export const updateConversationMessageSchema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "A mensagem não pode estar vazia.")
      .max(2000, "A mensagem deve ter no máximo 2.000 caracteres."),
  })
  .strict();

export const updateConversationResponseSchema = z
  .object({
    unlocked: z.boolean("Informe unlocked (true ou false)."),
  })
  .strict();

export type ListConversationQuery = z.infer<typeof listConversationQuerySchema>;

/** Codifica o cursor opaco a partir da Mensagem mais antiga de uma página. */
export function encodeConversationCursor(messageId: string): string {
  return Buffer.from(JSON.stringify({ id: messageId }), "utf8").toString("base64url");
}
