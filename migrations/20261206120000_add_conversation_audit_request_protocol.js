import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { resolveAttachmentDir } from "../src/shared/storage/storagePaths.ts";

/**
 * Infraestrutura da Auditoria da Conversa (RF21, issue #262).
 *
 * - `audit_history.request_protocol` vincula o evento à solicitação mesmo
 *   quando a entidade é da Conversa (`conversation`/`conversation_message`);
 *   o índice atende o filtro por protocolo e a custódia da listagem.
 * - `attachments.content_hash` guarda o SHA-256 do binário para o snapshot
 *   canônico da Auditoria. Anexos existentes da Conversa são preenchidos
 *   quando o arquivo ainda está no armazenamento privado.
 * - Os eventos da Conversa já gravados são vinculados pelo `entity_id`; a
 *   atualização roda com o trigger de append-only desligado apenas durante o
 *   backfill e o recria na mesma transação.
 *
 * O CHECK de `entity_type` já aceita as entidades da Conversa desde a
 * migration `20261204100000_create_request_conversations.js`; esta migration
 * não o recria.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.alterTable("audit_history", (table) => {
    table.string("request_protocol", 100).nullable();
  });
  await knex.raw(
    'CREATE INDEX "idx_audit_history_request_protocol" ON "audit_history" ("request_protocol")',
  );

  await knex.schema.alterTable("attachments", (table) => {
    table.string("content_hash", 64).nullable();
  });

  await backfillConversationAttachmentHashes(knex);

  await knex.raw("DROP TRIGGER IF EXISTS trg_audit_history_prevent_update_delete ON audit_history");
  try {
    await knex.raw(`
      UPDATE audit_history AS audit
      SET request_protocol = request.protocol
      FROM request_conversations AS conversation
      JOIN requests AS request ON request.request_id = conversation.request_id
      WHERE audit.entity_type = 'conversation'
        AND audit.request_protocol IS NULL
        AND audit.entity_id = conversation.conversation_id::text
    `);

    await knex.raw(`
      UPDATE audit_history AS audit
      SET request_protocol = request.protocol
      FROM conversation_messages AS message
      JOIN request_conversations AS conversation
        ON conversation.conversation_id = message.conversation_id
      JOIN requests AS request ON request.request_id = conversation.request_id
      WHERE audit.entity_type = 'conversation_message'
        AND audit.request_protocol IS NULL
        AND audit.entity_id = message.message_id::text
    `);
  } finally {
    await knex.raw(`
      CREATE TRIGGER trg_audit_history_prevent_update_delete
      BEFORE UPDATE OR DELETE ON audit_history
      FOR EACH ROW
      EXECUTE FUNCTION prevent_audit_history_mutation();
    `);
  }
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.raw('DROP INDEX IF EXISTS "idx_audit_history_request_protocol"');
  await knex.schema.alterTable("audit_history", (table) => {
    table.dropColumn("request_protocol");
  });
  await knex.schema.alterTable("attachments", (table) => {
    table.dropColumn("content_hash");
  });
}

/**
 * Preenche o hash dos anexos de Mensagem já existentes. Arquivo ausente não
 * interrompe o backfill: o hash fica nulo e o snapshot novo o omite.
 *
 * @param {import("knex").Knex} knex
 */
async function backfillConversationAttachmentHashes(knex) {
  const rows = await knex("attachments")
    .whereNotNull("conversation_message_id")
    .whereNull("content_hash")
    .select("attachment_id", "file_path");

  if (rows.length === 0) return;

  const privateRoot = path.resolve(resolveAttachmentDir());

  for (const row of rows) {
    const storageKey = String(row.file_path).replace(/\\/g, "/").replace(/^\/+/, "");
    const filePath = path.resolve(privateRoot, storageKey);
    const relative = path.relative(privateRoot, filePath);

    if (
      storageKey === "" ||
      relative === "" ||
      relative === ".." ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      continue;
    }

    try {
      const bytes = await fs.readFile(filePath);
      await knex("attachments")
        .where({ attachment_id: row.attachment_id })
        .update({ content_hash: createHash("sha256").update(bytes).digest("hex") });
    } catch {
      // Sem o binário no armazenamento privado, o vínculo auditado omite o hash.
    }
  }
}
