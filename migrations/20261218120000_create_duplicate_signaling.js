/**
 * Tabela de Sinalização de duplicidade (RF33, issue #360).
 *
 * Uma linha por Solicitação-fonte (a mais nova de um par suspeito), com até
 * três Solicitações candidatas anteriores. O Status `pending` indica que a
 * revisão ainda não foi encerrada (nenhuma Marcação RF25 nem rejeição total);
 * `resolved` indica que a Sinalização foi encerrada.
 *
 * @param { import("knex").Knex } knex
 */
export async function up(knex) {
  await knex.schema.createTable("duplicate_signaling", (table) => {
    table.uuid("signaling_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .bigInteger("request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");
    table.unique("request_id");
    table.enum("status", ["pending", "resolved"]).notNullable().defaultTo("pending");
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at").notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.createTable("duplicate_signaling_candidates", (table) => {
    table
      .uuid("signaling_id")
      .notNullable()
      .references("signaling_id")
      .inTable("duplicate_signaling")
      .onDelete("CASCADE");
    table
      .bigInteger("candidate_request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");
    table.integer("position").notNullable().defaultTo(0);
    table.timestamp("created_at").notNullable().defaultTo(knex.fn.now());
    table.primary(["signaling_id", "candidate_request_id"]);
  });

  await knex.schema.alterTable("duplicate_signaling", (table) => {
    table.index("status", "idx_duplicate_signaling_status");
    table.index("created_at", "idx_duplicate_signaling_created_at");
  });
}

/**
 * @param { import("knex").Knex } knex
 */
export async function down(knex) {
  await knex.schema.dropTable("duplicate_signaling_candidates");
  await knex.schema.dropTable("duplicate_signaling");
}
