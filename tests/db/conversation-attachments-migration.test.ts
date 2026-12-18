import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261205150000_add_conversation_message_attachments.js" };

beforeEach(resetTestDb);
afterAll(closeTestDb);

it("reverte e reaplica a migration de anexos da Conversa", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    expect(await testDb.schema.hasColumn("attachments", "conversation_message_id")).toBe(false);
    expect(await testDb.schema.hasColumn("attachments", "removed_at")).toBe(false);

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    expect(await testDb.schema.hasColumn("attachments", "conversation_message_id")).toBe(true);
    expect(await testDb.schema.hasColumn("attachments", "removed_at")).toBe(true);
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});

it("recusa o rollback com dados da feature sem apagar as linhas", async () => {
  const author = await insertUser({ profileName: "analista", email: "autor@example.invalid" });
  const { protocol } = await registerRequest(makeRequestPayload(), []);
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
      content: "Com anexo",
    })
    .returning("message_id");
  const attachmentId = randomUUID();
  await testDb("attachments").insert({
    attachment_id: attachmentId,
    request_id: request.request_id,
    conversation_message_id: message.message_id,
    file_name: "arquivo.pdf",
    file_path: "arquivo.pdf",
    content_type: "application/pdf",
    size_bytes: 10,
    uploaded_by: "autor@example.invalid",
  });

  await expect(testDb.migrate.down(MIGRATION)).rejects.toThrow(/dados da feature/);

  await expect(
    testDb("attachments").where({ attachment_id: attachmentId }).first(),
  ).resolves.toBeTruthy();
  await expect(testDb.schema.hasColumn("attachments", "conversation_message_id")).resolves.toBe(
    true,
  );
});

it("recusa o rollback quando só há Mensagem com texto vazio", async () => {
  const author = await insertUser({ profileName: "analista", email: "vazio@example.invalid" });
  const { protocol } = await registerRequest(makeRequestPayload(), []);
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
      content: "",
    })
    .returning("message_id");

  await expect(testDb.migrate.down(MIGRATION)).rejects.toThrow(/Mensagem\(ns\) só-anexo/);

  await expect(
    testDb("conversation_messages").where({ message_id: message.message_id }).first(),
  ).resolves.toBeTruthy();
});
