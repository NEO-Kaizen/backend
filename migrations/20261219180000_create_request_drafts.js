/**
 * Rascunho retomável de solicitação (RF19): um rascunho por usuário autenticado.
 * O payload fica em JSONB; a identidade do usuário é a chave de retomada.
 *
 * @param { import("knex").Knex } knex
 */
export async function up(knex) {
  await knex.schema.createTable("request_drafts", (table) => {
    table.increments("request_draft_id").primary();
    table
      .integer("user_id")
      .notNullable()
      .unique({ indexName: "uk_request_drafts_user_id" })
      .references("user_id")
      .inTable("users")
      .onDelete("CASCADE");
    table.jsonb("draft").notNullable();
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
}

/**
 * @param { import("knex").Knex } knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("request_drafts");
}
