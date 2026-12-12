/**
 * Marcadores de sistema na timeline da Conversa (RF21, issue #247).
 *
 * Liberação e bloqueio da resposta deixam um item de histórico persistido em
 * `conversation_messages`, com `author_kind = 'system'`, o ator em
 * `author_user_id` e o momento em `created_at`. O item entra na mesma paginação
 * das Mensagens e é visível ao Solicitante; a Auditoria continua guardando o
 * evento `conversation.unlock`/`conversation.lock` com estado anterior/novo.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.raw(`
    ALTER TYPE "conversation_message_author_kind"
      ADD VALUE IF NOT EXISTS 'system'
  `);
}

/**
 * Remove o valor `system` do enum. Os marcadores são projeções derivadas do
 * estado/auditoria, então são descartados antes da reconstrução do tipo; o
 * evento original permanece em `audit_history`.
 *
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex("conversation_messages").where({ author_kind: "system" }).del();

  await knex.raw(`
    ALTER TYPE "conversation_message_author_kind"
      RENAME TO "conversation_message_author_kind_old"
  `);
  await knex.raw(`
    CREATE TYPE "conversation_message_author_kind"
      AS ENUM ('responsible', 'requester')
  `);
  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ALTER COLUMN "author_kind" TYPE "conversation_message_author_kind"
      USING "author_kind"::text::"conversation_message_author_kind"
  `);
  await knex.raw(`DROP TYPE "conversation_message_author_kind_old"`);
}
