/** Demanda explícita de atualização vinda de eventos de negócio confirmados. */
export async function up(knex) {
  await knex.schema.alterTable("sla_current_producer_progress", (t) => {
    t.timestamp("requested_at", { useTz: true }).nullable();
  });
  await knex.raw(
    'CREATE INDEX "idx_sla_current_producer_progress_requested" ON "sla_current_producer_progress" ("requested_at")',
  );
}

export async function down(knex) {
  await knex.raw('DROP INDEX IF EXISTS "idx_sla_current_producer_progress_requested"');
  await knex.schema.alterTable("sla_current_producer_progress", (t) => {
    t.dropColumn("requested_at");
  });
}
