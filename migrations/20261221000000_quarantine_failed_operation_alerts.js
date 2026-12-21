/**
 * Quarentena de alertas operacionais que não puderam ser entregues (RF31).
 *
 * Sem este controle, uma operação com `request_id` inválido ou payload que
 * viola a allowlist mantenha `alert_pending = true` e, por ser a mais antiga,
 * revertia o lote inteiro de alertas na mesma transação. O contador permite
 * retentativas e a quarentena tira a linha da fila após 3 falhas.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.schema.alterTable("external_operations", (table) => {
    table.integer("alert_attempts").notNullable().defaultTo(0);
    table.boolean("alert_quarantined").notNullable().defaultTo(false);
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.alterTable("external_operations", (table) => {
    table.dropColumn("alert_quarantined");
    table.dropColumn("alert_attempts");
  });
}
