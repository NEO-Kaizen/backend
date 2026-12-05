/**
 * Referências `#` da Mensagem da Conversa (RF21, issue #250).
 *
 * A Referência é um vínculo estruturado da Mensagem com um detalhe visível da
 * própria solicitação: um campo do acompanhamento, um anexo ou uma Pendência.
 * Guardamos apenas a identidade do alvo (`reference_type` + `target_id`); o
 * nome e o valor atual são resolvidos na projeção, sem snapshot na Conversa.
 * O alvo removido continua vinculado e vira “Indisponível” na leitura.
 *
 * O snapshot de Auditoria de `conversation_message.create/edit` inclui as
 * Referências como identidade, sem congelar o valor do alvo (ADR 0011).
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  const exists = await knex.schema.hasTable("conversation_message_references");

  if (!exists) {
    await knex.schema.createTable("conversation_message_references", (table) => {
      table.bigIncrements("reference_id");
      table
        .bigInteger("message_id")
        .notNullable()
        .references("message_id")
        .inTable("conversation_messages")
        .onDelete("CASCADE");
      table.string("reference_type", 20).notNullable();
      table.string("target_id", 255).notNullable();
      table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    });
  }

  // Garante os objetos mesmo no caminho idempotente de uma tabela parcial.
  await knex.raw(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uk_conversation_message_references_target"
    ON "conversation_message_references" ("message_id", "reference_type", "target_id")
  `);
  await knex.raw(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'ck_conversation_message_references_type'
      ) THEN
        ALTER TABLE "conversation_message_references"
          ADD CONSTRAINT "ck_conversation_message_references_type"
          CHECK ("reference_type" IN ('field', 'attachment', 'pendency'));
      END IF;
    END $$;
  `);
}

/**
 * Rollback fail-closed: as Referências da Conversa não são apagadas
 * automaticamente. A Auditoria preserva a identidade no snapshot, mas a
 * Conversa perde os chips; com dados da feature, o `down` recusa e orienta
 * remover as Referências antes (ADR 0008).
 *
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  const exists = await knex.schema.hasTable("conversation_message_references");
  if (!exists) return;

  const rows = await knex("conversation_message_references").count("* as total");
  const total = Number(rows[0]?.total ?? 0);

  if (total > 0) {
    throw new Error(
      "Não é possível remover as Referências da Conversa que já possuem dados. " +
        "Remova as Referências antes de desfazer esta migration.",
    );
  }

  await knex.schema.dropTable("conversation_message_references");
}
