import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { resolveAttachmentDir } from "../../src/shared/storage/storagePaths.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261206120000_add_conversation_audit_protocol_and_hash.js" };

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

it("faz backfill do content_hash dos anexos da Conversa", async () => {
  const author = await insertUser({ profileName: "analista", email: "hash@example.invalid" });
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
      content: "Com anexo",
    })
    .returning("message_id");

  const presentId = randomUUID();
  const missingId = randomUUID();
  const storageKey = `${presentId}.pdf`;
  const bytes = Buffer.from("%PDF-1.4 conteudo do hash");
  const privateRoot = resolveAttachmentDir();
  const filePath = path.join(privateRoot, storageKey);

  await fs.mkdir(privateRoot, { recursive: true });
  await fs.writeFile(filePath, bytes);

  try {
    await testDb("attachments").insert([
      {
        attachment_id: presentId,
        request_id: request.request_id,
        conversation_message_id: message.message_id,
        file_name: "presente.pdf",
        file_path: storageKey,
        content_type: "application/pdf",
        size_bytes: bytes.length,
      },
      {
        attachment_id: missingId,
        request_id: request.request_id,
        conversation_message_id: message.message_id,
        file_name: "ausente.pdf",
        file_path: `${missingId}.pdf`,
        content_type: "application/pdf",
        size_bytes: 10,
      },
    ]);

    let migrationIsDown = false;
    try {
      await testDb.migrate.down(MIGRATION);
      migrationIsDown = true;

      await testDb.migrate.up(MIGRATION);
      migrationIsDown = false;
    } finally {
      if (migrationIsDown) await testDb.migrate.up(MIGRATION);
    }

    const rows = await testDb("attachments")
      .whereIn("attachment_id", [presentId, missingId])
      .select("attachment_id", "content_hash");
    const present = rows.find((row) => row.attachment_id === presentId);
    const missing = rows.find((row) => row.attachment_id === missingId);

    expect(present?.content_hash).toBe(createHash("sha256").update(bytes).digest("hex"));
    expect(missing?.content_hash).toBeNull();
  } finally {
    await fs.rm(filePath, { force: true });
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
