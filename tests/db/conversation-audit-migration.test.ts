import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261206120000_add_conversation_audit_request_protocol.js" };

beforeEach(resetTestDb);
afterAll(closeTestDb);

it("reverte e reaplica as colunas da Auditoria da Conversa", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    expect(await testDb.schema.hasColumn("audit_history", "request_protocol")).toBe(false);
    expect(await testDb.schema.hasColumn("attachments", "content_hash")).toBe(false);

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    expect(await testDb.schema.hasColumn("audit_history", "request_protocol")).toBe(true);
    expect(await testDb.schema.hasColumn("attachments", "content_hash")).toBe(true);
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});

it("faz backfill do protocolo dos eventos da Conversa já existentes", async () => {
  const author = await insertUser({ profileName: "analista", email: "autor@example.invalid" });
  const { protocol } = await registerRequest(makeRequestPayload(), [], author.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Solicitação não criada.");

  const conversation = await testDb("request_conversations")
    .where({ request_id: request.request_id })
    .first("conversation_id");
  if (!conversation) throw new Error("Conversa não criada.");

  const [message] = await testDb("conversation_messages")
    .insert({
      conversation_id: conversation.conversation_id,
      author_user_id: author.user_id,
      author_kind: "responsible",
      content: "Mensagem pré-migration",
    })
    .returning("message_id");

  let migrationIsDown = false;
  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    await testDb("audit_history").insert([
      {
        entity_type: "conversation",
        entity_id: String(conversation.conversation_id),
        action_type: "conversation.unlock",
      },
      {
        entity_type: "conversation_message",
        entity_id: String(message.message_id),
        action_type: "conversation_message.create",
      },
    ]);

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    const rows = await testDb("audit_history")
      .whereIn("entity_type", ["conversation", "conversation_message"])
      .orderBy("audit_id", "asc")
      .select("entity_type", "request_protocol");

    expect(rows).toEqual([
      { entity_type: "conversation", request_protocol: protocol },
      { entity_type: "conversation_message", request_protocol: protocol },
    ]);
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});
