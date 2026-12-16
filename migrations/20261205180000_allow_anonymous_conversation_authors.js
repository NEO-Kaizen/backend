/**
 * Autor anônimo na Conversa (issue #253).
 *
 * O Solicitante sem conta não tem `users.user_id`; a Mensagem guarda
 * `author_user_id` nulo e `author_kind = 'requester'`, com a identidade exibida
 * resolvida pelo snapshot do Solicitante. O autor interno continua com FK.
 */
export async function up(knex) {
  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ALTER COLUMN "author_user_id" DROP NOT NULL
  `);

  await knex.raw(`
    ALTER TABLE "conversation_messages"
      DROP CONSTRAINT IF EXISTS "ck_conversation_messages_anonymous_author"
  `);
  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ADD CONSTRAINT "ck_conversation_messages_anonymous_author"
      CHECK ("author_user_id" IS NOT NULL OR "author_kind" = 'requester')
  `);
}

/**
 * Rollback fail-closed (ADR 0008): com Mensagens anônimas gravadas, restaurar o
 * NOT NULL exigiria apagar o autor; recusa e orienta tratar os dados antes.
 */
export async function down(knex) {
  const rows = await knex("conversation_messages").whereNull("author_user_id").count("* as total");
  const total = Number(rows[0]?.total ?? 0);

  if (total > 0) {
    throw new Error(
      `Não é possível restaurar author_user_id NOT NULL com ${total} Mensagem(ns) anônima(s). ` +
        "Trate os dados antes do rollback (ADR 0008).",
    );
  }

  await knex.raw(`
    ALTER TABLE "conversation_messages"
      DROP CONSTRAINT IF EXISTS "ck_conversation_messages_anonymous_author"
  `);
  await knex.raw(`
    ALTER TABLE "conversation_messages"
      ALTER COLUMN "author_user_id" SET NOT NULL
  `);
}
