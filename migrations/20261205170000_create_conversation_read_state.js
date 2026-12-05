/**
 * Leitura e recibos da Conversa (RF21, issue #251).
 *
 * `conversation_read_states` guarda o checkpoint de leitura por participante
 * autenticado (Solicitante ou Responsável corrente). `conversation_message_receipts`
 * guarda entrega/leitura por Mensagem e destinatário atual; os dois são
 * projeções da Conversa e não entram na Auditoria.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("conversation_message_receipts", (table) => {
    table.bigIncrements("receipt_id");
    table
      .bigInteger("message_id")
      .notNullable()
      .references("message_id")
      .inTable("conversation_messages")
      .onDelete("CASCADE");
    table
      .integer("recipient_user_id")
      .notNullable()
      .references("user_id")
      .inTable("users")
      .onDelete("RESTRICT");
    table.timestamp("delivered_at", { useTz: true });
    table.timestamp("read_at", { useTz: true });
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(["message_id", "recipient_user_id"], {
      indexName: "uk_conversation_message_receipts_message_recipient",
    });
    table.index(["recipient_user_id", "read_at"], "idx_conversation_receipts_recipient_read");
  });

  await knex.schema.createTable("conversation_read_states", (table) => {
    table
      .bigInteger("conversation_id")
      .notNullable()
      .references("conversation_id")
      .inTable("request_conversations")
      .onDelete("CASCADE");
    table
      .integer("user_id")
      .notNullable()
      .references("user_id")
      .inTable("users")
      .onDelete("RESTRICT");
    table
      .bigInteger("last_read_message_id")
      .notNullable()
      .references("message_id")
      .inTable("conversation_messages")
      .onDelete("CASCADE");
    table.timestamp("read_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.primary(["conversation_id", "user_id"], {
      constraintName: "pk_conversation_read_states",
    });
    table.index("last_read_message_id", "idx_conversation_read_states_last_message");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTable("conversation_read_states");
  await knex.schema.dropTable("conversation_message_receipts");
}
