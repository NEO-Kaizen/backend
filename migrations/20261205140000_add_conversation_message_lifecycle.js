/**
 * Ciclo da Mensagem da Conversa (RF21, issue #248).
 *
 * A Mensagem passa a registrar edição e exclusão lógica. O texto original é
 * preservado na Auditoria; a linha da Mensagem continua existindo para exibir
 * o tombstone com autor, momento e quem removeu. `deleted_by_kind` usa o mesmo
 * enum de lado do autor (`requester`/`responsible`).
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.alterTable("conversation_messages", (table) => {
    table.timestamp("edited_at", { useTz: true });
    table.timestamp("deleted_at", { useTz: true });
    table.integer("deleted_by_user_id").references("user_id").inTable("users").onDelete("SET NULL");
  });

  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ADD COLUMN IF NOT EXISTS "deleted_by_kind" "conversation_message_author_kind"
  `);

  await knex.raw(`
    CREATE INDEX IF NOT EXISTS "idx_conversation_messages_deleted_at"
      ON "conversation_messages" ("conversation_id", "deleted_at")
  `);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.raw(`DROP INDEX IF EXISTS "idx_conversation_messages_deleted_at"`);

  await knex.schema.alterTable("conversation_messages", (table) => {
    table.dropColumn("deleted_by_kind");
    table.dropColumn("deleted_by_user_id");
    table.dropColumn("deleted_at");
    table.dropColumn("edited_at");
  });
}
