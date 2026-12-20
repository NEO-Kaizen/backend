/**
 * Lease de reivindicação das Operações duráveis (RF31).
 * Um executor só pode gravar o resultado se ainda detém o lease; isso evita
 * que duas réplicas/duas varreduras sobrescrevam o mesmo resultado.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.schema.alterTable("external_operations", (table) => {
    table.uuid("claim_token");
    table.timestamp("leased_until", { useTz: true });
    table.index(["status", "leased_until"], "idx_external_operations_lease");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.alterTable("external_operations", (table) => {
    table.dropIndex(["status", "leased_until"], "idx_external_operations_lease");
    table.dropColumn("leased_until");
    table.dropColumn("claim_token");
  });
}
