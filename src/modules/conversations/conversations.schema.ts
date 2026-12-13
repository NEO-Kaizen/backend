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

function decodeConversationCursor(
  raw: string | undefined,
  ctx: z.RefinementCtx,
): string | undefined {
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
}

/**
 * Cursor opaco para o histórico. O histórico é lido do mais novo para o mais
 * antigo; o cursor aponta para a Mensagem mais antiga da página anterior.
 * `after` é o cursor de polling: devolve só as Mensagens posteriores, em ordem
 * cronológica. Os dois não podem ser combinados.
 */
export const listConversationQuerySchema = z
  .object({
    limit: z.coerce
      .number("limit inválido.")
      .int("limit inválido.")
      .min(1, "limit deve estar entre 1 e 50.")
      .max(50, "limit deve estar entre 1 e 50.")
      .default(20),
    cursor: z.string().trim().optional().transform(decodeConversationCursor),
    after: z.string().trim().optional().transform(decodeConversationCursor),
  })
  .superRefine((query, ctx) => {
    if (query.cursor !== undefined && query.after !== undefined) {
      ctx.addIssue({
        code: "custom",
        message: "Use `cursor` ou `after`, não os dois.",
        path: ["after"],
      });
    }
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

export const MAX_CONVERSATION_REFERENCES_PER_MESSAGE = 20;

const conversationReferenceSchema = z
  .object({
    type: z.enum(["field", "attachment", "pendency"], "Tipo de Referência inválido."),
    targetId: z
      .string()
      .trim()
      .min(1, "Identificador da Referência é obrigatório.")
      .max(255, "Identificador da Referência inválido."),
  })
  .strict();

const conversationReferencesArraySchema = z
  .array(conversationReferenceSchema)
  .max(
    MAX_CONVERSATION_REFERENCES_PER_MESSAGE,
    `Uma Mensagem aceita no máximo ${MAX_CONVERSATION_REFERENCES_PER_MESSAGE} Referências.`,
  );

/**
 * Referências no JSON vêm como array; no multipart, como JSON serializado em um
 * campo de texto (`[{"type":"field","targetId":"demand.category"}]`).
 */
const conversationReferencesSchema = z
  .unknown()
  .optional()
  .transform((value, ctx): z.infer<typeof conversationReferencesArraySchema> | undefined => {
    if (value === undefined) return undefined;

    let parsed: unknown = value;
    if (typeof value === "string") {
      try {
        parsed = JSON.parse(value);
      } catch {
        ctx.addIssue({ code: "custom", message: "Referências inválidas." });
        return z.NEVER;
      }
    }

    const references = conversationReferencesArraySchema.safeParse(parsed);
    if (!references.success) {
      ctx.addIssue({
        code: "custom",
        message: references.error.issues[0]?.message ?? "Referências inválidas.",
      });
      return z.NEVER;
    }

    return references.data;
  });

export const createConversationMessageSchema = z
  .object({
    content: requiredMessageContentSchema.optional(),
    references: conversationReferencesSchema,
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
    references: conversationReferencesSchema,
  })
  .strict();

export const updateConversationResponseSchema = z
  .object({
    unlocked: z.boolean("Informe unlocked (true ou false)."),
  })
  .strict();

export const markConversationReadSchema = z
  .object({
    lastMessageId: z
      .string()
      .trim()
      .regex(/^[1-9]\d*$/, "lastMessageId deve identificar uma Mensagem da Conversa.")
      .refine((value) => Number.isSafeInteger(Number(value)), "lastMessageId inválido."),
  })
  .strict();

/**
 * Mensagens cliente→servidor do WebSocket da Conversa. O envio de Mensagem
 * continua por HTTP; o socket só assina a solicitação e propaga “digitando”.
 */
export const conversationSocketClientMessageSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("subscribe"),
      protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
    })
    .strict(),
  z
    .object({
      type: z.literal("unsubscribe"),
      protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
    })
    .strict(),
  z
    .object({
      type: z.literal("typing"),
      protocol: z.string().trim().min(1, "Protocolo é obrigatório."),
    })
    .strict(),
]);

export type ConversationSocketClientMessage = z.infer<typeof conversationSocketClientMessageSchema>;

export type MarkConversationReadInput = z.infer<typeof markConversationReadSchema>;

export type ListConversationQuery = z.infer<typeof listConversationQuerySchema>;

/** Codifica o cursor opaco a partir da Mensagem mais antiga de uma página. */
export function encodeConversationCursor(messageId: string): string {
  return Buffer.from(JSON.stringify({ id: messageId }), "utf8").toString("base64url");
}
