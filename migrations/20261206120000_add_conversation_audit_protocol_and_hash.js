import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// A migration roda a partir do artefato de release, que não inclui `src/`.
// Estes helpers são o snapshot de `src/shared/storage/storagePaths.ts` que esta
// migration usa; mantenha-os locais em vez de importar a aplicação.
function resolveUploadDir(env = process.env) {
  return env.UPLOAD_DIR ?? "uploads";
}

function resolveAttachmentDir(env = process.env) {
  return env.ATTACHMENT_DIR ?? path.join(resolveUploadDir(env), "private");
}

function resolvePrivateStoragePath(root, storageKey) {
  const privateRoot = path.resolve(root);
  const normalizedKey = storageKey.replace(/\\/g, "/").replace(/^\/+/, "");
  const resolved = path.resolve(privateRoot, normalizedKey);
  const relative = path.relative(privateRoot, resolved);

  if (
    normalizedKey === "" ||
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    return null;
  }

  return resolved;
}

/**
 * Infraestrutura da Auditoria da Conversa (RF21, issue #262).
 *
 * - `audit_history.request_protocol` vincula o evento à solicitação mesmo
 *   quando a entidade é da Conversa (`conversation`/`conversation_message`);
 *   o índice atende o filtro por protocolo e a custódia da listagem.
 * - `attachments.content_hash` guarda o SHA-256 do binário para o snapshot
 *   canônico da Auditoria. Apenas os uploads da Conversa persistem o hash;
 *   os anexos existentes são preenchidos quando o arquivo ainda está no
 *   armazenamento privado.
 * - Os eventos da Conversa já gravados são vinculados pelo `entity_id`.
 *
 * Exceção one-time registrada (ADR 0008): o backfill acima faz `UPDATE` em
 * `audit_history` com o trigger append-only desligado durante esta transação.
 * A linha só recebe o vínculo derivado `request_protocol`; nenhum valor de
 * conteúdo é reescrito. O trigger é recriado no `finally` e esta exceção não é
 * padrão para migrations novas — qualquer correção futura deve ser um evento
 * novo, não reabrir a trilha.
 *
 * A leitura dos arquivos acontece uma vez, fora do caminho de requisição, e só
 * para anexos de Mensagem que ainda não têm hash. Arquivo ausente é ignorado;
 * erro do `UPDATE` não é.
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
 * interrompe o backfill: o hash fica nulo e o snapshot novo grava `hash: null`.
 * Falha de escrita não é engolida: o erro aborta a migration.
 *
 * @param {import("knex").Knex} knex
 */
async function backfillConversationAttachmentHashes(knex) {
  const rows = await knex("attachments")
    .whereNotNull("conversation_message_id")
    .whereNull("content_hash")
    .select("attachment_id", "file_path");

  if (rows.length === 0) return;

  const privateRoot = resolveAttachmentDir();

  for (const row of rows) {
    const filePath = resolvePrivateStoragePath(privateRoot, String(row.file_path));
    if (filePath === null) continue;

    let bytes;
    try {
      bytes = await fs.readFile(filePath);
    } catch {
      // Sem o binário no armazenamento privado, o vínculo auditado fica sem hash.
      continue;
    }

    await knex("attachments")
      .where({ attachment_id: row.attachment_id })
      .update({ content_hash: createHash("sha256").update(bytes).digest("hex") });
  }
}
