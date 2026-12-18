/**
 * Identidade mínima da demanda. O timestamp em milissegundos não distingue
 * eventos confirmados no mesmo instante; o contador monotônico distingue.
 */
export async function up(knex) {
  await knex.schema.alterTable("sla_current_producer_progress", (t) => {
    t.bigInteger("demand_generation").notNullable().defaultTo(0);
  });
}

export async function down(knex) {
  await knex.schema.alterTable("sla_current_producer_progress", (t) => {
    t.dropColumn("demand_generation");
  });
}
