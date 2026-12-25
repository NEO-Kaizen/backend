/**
 * Constraints explícitas do modelo v1 (somente e-mail) e contadores.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.schema.alterTable("connector_configs", (table) => {
    table.check("\"provider\" = 'smtp'", [], "ck_connector_configs_provider");
  });
  await knex.schema.alterTable("external_operations", (table) => {
    table.check("\"connector_kind\" = 'email'", [], "ck_external_operations_connector_kind");
    table.check('"attempts" >= 0', [], "ck_external_operations_attempts_nonnegative");
    table.check("\"dedup_key\" like 'email:%'", [], "ck_external_operations_email_dedup_prefix");
  });
  await knex.schema.alterTable("delivery_attempts", (table) => {
    table.check('"attempt_number" > 0', [], "ck_delivery_attempts_attempt_number_positive");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  for (const [tableName, constraintName] of [
    ["delivery_attempts", "ck_delivery_attempts_attempt_number_positive"],
    ["external_operations", "ck_external_operations_email_dedup_prefix"],
    ["external_operations", "ck_external_operations_attempts_nonnegative"],
    ["external_operations", "ck_external_operations_connector_kind"],
    ["connector_configs", "ck_connector_configs_provider"],
  ]) {
    await knex.raw(`ALTER TABLE "${tableName}" DROP CONSTRAINT "${constraintName}"`);
  }
}
