/** Progresso do produtor corrente: rotação, falhas e espera de nova tentativa. */
export async function up(knex) {
  await knex.schema.createTable("sla_current_producer_progress", (t) => {
    t.bigInteger("request_id")
      .primary()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");
    t.integer("attempts").notNullable().defaultTo(0);
    t.integer("consecutive_failures").notNullable().defaultTo(0);
    t.text("last_outcome").nullable();
    t.text("last_error").nullable();
    t.timestamp("last_attempt_at", { useTz: true }).nullable();
    t.timestamp("next_attempt_at", { useTz: true }).nullable();
    t.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });
  await knex.raw(
    'CREATE INDEX "idx_sla_current_producer_progress_next_attempt" ON "sla_current_producer_progress" ("next_attempt_at")',
  );
  // A seleção lê o resultado mais recente por solicitação.
  await knex.raw(
    'CREATE INDEX "idx_sla_current_results_request_corte" ON "sla_current_results" ("request_id", "corte" DESC)',
  );
}

export async function down(knex) {
  await knex.raw('DROP INDEX IF EXISTS "idx_sla_current_results_request_corte"');
  await knex.schema.dropTable("sla_current_producer_progress");
}
