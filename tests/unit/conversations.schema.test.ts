import { describe, expect, it } from "vitest";
import {
  createConversationMessageSchema,
  encodeConversationCursor,
  listConversationQuerySchema,
} from "../../src/modules/conversations/conversations.schema.ts";

describe("schema da Conversa", () => {
  it("aceita texto com quebras de linha e normaliza as bordas", () => {
    const parsed = createConversationMessageSchema.safeParse({
      content: "  Linha 1\nLinha 2  ",
    });

    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.content).toBe("Linha 1\nLinha 2");
  });

  it("rejeita texto vazio, acima de 2.000 e campos fora do contrato", () => {
    expect(createConversationMessageSchema.safeParse({ content: "   " }).success).toBe(false);
    expect(createConversationMessageSchema.safeParse({ content: "a".repeat(2001) }).success).toBe(
      false,
    );
    expect(
      createConversationMessageSchema.safeParse({ content: "ok", attachmentIds: ["1"] }).success,
    ).toBe(false);
    expect(createConversationMessageSchema.safeParse({ content: "a".repeat(2000) }).success).toBe(
      true,
    );
  });

  it("aplica o limite padrão e decodifica o cursor opaco", () => {
    const empty = listConversationQuerySchema.parse({});
    expect(empty).toEqual({ limit: 20, cursor: undefined });

    const cursor = encodeConversationCursor("42");
    const parsed = listConversationQuerySchema.parse({ limit: "2", cursor });
    expect(parsed).toEqual({ limit: 2, cursor: "42" });

    expect(listConversationQuerySchema.safeParse({ cursor: "invalido" }).success).toBe(false);
    expect(listConversationQuerySchema.safeParse({ limit: "51" }).success).toBe(false);
  });
});
