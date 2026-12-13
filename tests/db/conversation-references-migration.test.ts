import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261205160000_create_conversation_message_references.js" };

beforeEach(resetTestDb);
afterAll(closeTestDb);

async function createMessage(requestId: string, authorUserId: number): Promise<string> {
  const conversation = await testDb("request_conversations")
    .where({ request_id: requestId })
    .first("conversation_id");
  if (!conversation) throw new Error("Conversa não encontrada.");

  const [message] = (await testDb("conversation_messages")
    .insert({
      conversation_id: conversation.conversation_id,
      author_user_id: authorUserId,
      author_kind: "responsible",
      content: "Mensagem com Referência",
    })
    .returning("message_id")) as Array<{ message_id: string | number }>;

  if (!message) throw new Error("Mensagem não criada.");
  return String(message.message_id);
}

it("reverte e reaplica a migration de Referências da Conversa", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;
    expect(await testDb.schema.hasTable("conversation_message_references")).toBe(false);

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;
    expect(await testDb.schema.hasTable("conversation_message_references")).toBe(true);
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});

it("garante o CHECK no caminho idempotente com a tabela já existente", async () => {
  await testDb.raw(
    'ALTER TABLE "conversation_message_references" DROP CONSTRAINT "ck_conversation_message_references_type"',
  );
  await testDb("knex_migrations").where({ name: MIGRATION.name }).del();

  await testDb.migrate.up(MIGRATION);

  const constraint = await testDb.raw(
    `SELECT 1 FROM pg_constraint WHERE conname = 'ck_conversation_message_references_type'`,
  );
  expect(constraint.rowCount).toBe(1);

  const uniqueIndex = await testDb.raw(
    `SELECT 1 FROM pg_indexes WHERE indexname = 'uk_conversation_message_references_target'`,
  );
  expect(uniqueIndex.rowCount).toBe(1);
});

it("recusa o rollback com Referências sem apagar as linhas", async () => {
  const author = await insertUser({
    profileName: "analista",
    email: "rollback.ref@example.invalid",
  });
  const { protocol } = await registerRequest(makeRequestPayload(), [], author.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Solicitação não criada.");
  const messageId = await createMessage(String(request.request_id), author.user_id);

  await testDb("conversation_message_references").insert({
    message_id: messageId,
    reference_type: "field",
    target_id: "demand.category",
  });

  await expect(testDb.migrate.down(MIGRATION)).rejects.toThrow(/Referências/);
  await expect(
    testDb("conversation_message_references").where({ message_id: messageId }).first(),
  ).resolves.toBeTruthy();
});

it("mantém o vínculo por Mensagem e recusa Referência duplicada", async () => {
  const author = await insertUser({ profileName: "analista", email: "autor.ref@example.invalid" });
  const { protocol } = await registerRequest(makeRequestPayload(), [], author.user_id);
  const request = await testDb("requests").where({ protocol }).first("request_id");
  if (!request) throw new Error("Solicitação não criada.");
  const messageId = await createMessage(String(request.request_id), author.user_id);

  const reference = {
    message_id: messageId,
    reference_type: "field",
    target_id: "demand.category",
  };
  await testDb("conversation_message_references").insert(reference);

  await expect(testDb("conversation_message_references").insert(reference)).rejects.toThrow(
    /duplicate key/i,
  );

  await expect(
    testDb("conversation_message_references").insert({
      message_id: messageId,
      reference_type: "internal",
      target_id: "internal.screening",
    }),
  ).rejects.toThrow(/ck_conversation_message_references_type/);

  await testDb("conversation_messages").where({ message_id: messageId }).del();
  await expect(testDb("conversation_message_references")).resolves.toHaveLength(0);
});
