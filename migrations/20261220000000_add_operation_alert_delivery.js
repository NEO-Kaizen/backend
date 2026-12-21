/**
 * Persistência independente para entrega de alertas de operação terminal.
 *
 * O estado terminal é confirmado primeiro; `alert_pending` agenda a Notificação
 * in-app em transação separada e recuperável, evitando que falha de alertas
 * reverta a entrega terminal.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.schema.alterTable("external_operations", (table) => {
    table.boolean("alert_pending").notNullable().defaultTo(false);
    table.string("alert_reason", 150);
    table.string("last_error_kind", 24);
    table.index(
      ["connector_kind", "alert_pending", "created_at"],
      "idx_external_operations_pending_alert",
    );
    table.check(
      "\"last_error_kind\" is null or \"last_error_kind\" in ('auth', 'configuration', 'provider', 'transient')",
      [],
      "ck_external_operations_last_error_kind",
    );
  });

  await knex.schema.alterTable("connector_configs", (table) => {
    table.boolean("has_tested").notNullable().defaultTo(false);
    table.timestamp("last_test_at", { useTz: true });
    table.string("last_test_result", 16);
    table.check(
      "\"last_test_result\" is null or \"last_test_result\" in ('success', 'failure')",
      [],
      "ck_connector_configs_last_test_result",
    );
  });

  await knex("external_operations")
    .whereNotNull("last_error")
    .update({ last_error_kind: "provider" });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  const pending = await knex("external_operations")
    .where("alert_pending", true)
    .count("* as total");
  if (Number(pending[0]?.total ?? 0) > 0) {
    throw new Error(
      "Não é possível remover a entrega de alertas enquanto houver alertas de operação pendentes.",
    );
  }
  await knex.raw(
    'ALTER TABLE "external_operations" DROP CONSTRAINT "ck_external_operations_last_error_kind"',
  );
  await knex.raw(
    'ALTER TABLE "connector_configs" DROP CONSTRAINT "ck_connector_configs_last_test_result"',
  );
  await knex.schema.alterTable("connector_configs", (table) => {
    table.dropColumn("last_test_result");
    table.dropColumn("last_test_at");
    table.dropColumn("has_tested");
  });
  await knex.schema.alterTable("external_operations", (table) => {
    table.dropIndex(
      ["connector_kind", "alert_pending", "created_at"],
      "idx_external_operations_pending_alert",
    );
    table.dropColumn("last_error_kind");
    table.dropColumn("alert_reason");
    table.dropColumn("alert_pending");
  });
}
