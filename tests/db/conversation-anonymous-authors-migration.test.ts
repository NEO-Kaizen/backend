import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261205180000_allow_anonymous_conversation_authors.js" };

beforeEach(resetTestDb);
afterAll(closeTestDb);

it("reverte e reaplica a migration de autor anônimo", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    const column = await testDb("information_schema.columns")
      .where({ table_name: "conversation_messages", column_name: "author_user_id" })
      .first("is_nullable");
    expect(column?.is_nullable).toBe("NO");

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    const reopened = await testDb("information_schema.columns")
      .where({ table_name: "conversation_messages", column_name: "author_user_id" })
      .first("is_nullable");
    expect(reopened?.is_nullable).toBe("YES");
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});

it("recusa o rollback com Mensagem anônima sem apagar a linha", async () => {
  const { protocol } = await registerRequest(makeRequestPayload(), []);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Solicitação não criada.");

  const conversation = await testDb("request_conversations")
    .where({ request_id: request.request_id })
    .first("conversation_id");
  if (!conversation) throw new Error("Conversa não encontrada.");

  const [message] = await testDb("conversation_messages")
    .insert({
      conversation_id: conversation.conversation_id,
      author_user_id: null,
      author_kind: "requester",
      content: "Mensagem anônima",
    })
    .returning("message_id");

  await expect(testDb.migrate.down(MIGRATION)).rejects.toThrow(/Mensagem\(ns\) anônima/);

  await expect(
    testDb("conversation_messages").where({ message_id: message.message_id }).first(),
  ).resolves.toBeTruthy();
});
