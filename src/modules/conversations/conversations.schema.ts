import { z } from "zod";

export const protocolParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
});

export const conversationMessageParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
  messageId: z.string().regex(/^[1-9]\d*$/, "Mensagem inválida."),
});

export const conversationAttachmentParamsSchema = z.object({
  protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
  attachmentId: z.string().uuid("Anexo inválido."),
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

/**
 * Texto da Mensagem. Opcional porque a Mensagem pode ser só anexo; o service
 * recusa texto vazio sem anexo. O multipart entrega o campo `content` como
 * string e o JSON como string também.
 */
const messageContentSchema = z
  .string()
  .trim()
  .max(2000, "A mensagem deve ter no máximo 2.000 caracteres.");

const requiredMessageContentSchema = messageContentSchema.min(
  1,
  "A mensagem não pode estar vazia.",
);

export const createConversationMessageSchema = z
  .object({
    content: requiredMessageContentSchema.optional(),
  })
  .strict();

/**
 * Lista de anexos a remover na edição. No JSON vem como array; no multipart o
 * cliente envia `removeAttachmentIds` como JSON serializado em um campo de
 * texto (`["<uuid>"]`).
 */
const removeAttachmentIdsSchema = z
  .union([z.array(z.string().uuid("Identificador de anexo inválido.")), z.string()])
  .optional()
  .transform((value, ctx): string[] => {
    if (value === undefined) return [];
    if (Array.isArray(value)) return value;

    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "removeAttachmentIds inválido." });
      return z.NEVER;
    }

    const ids = z.array(z.string().uuid("Identificador de anexo inválido.")).safeParse(parsed);
    if (!ids.success) {
      ctx.addIssue({ code: "custom", message: "removeAttachmentIds inválido." });
      return z.NEVER;
    }

    return ids.data;
  });

export const updateConversationMessageSchema = z
  .object({
    content: messageContentSchema.optional(),
    removeAttachmentIds: removeAttachmentIdsSchema,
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
