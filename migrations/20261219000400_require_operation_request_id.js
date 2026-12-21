/**
 * Toda Operação durável nasce de um Evento de Solicitação: o vínculo é
 * obrigatório. A coluna passa a NOT NULL para casar com o tipo do domínio e
 * garantir que o alerta `connector_failed` sempre tenha uma Solicitação alvo.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  const rows = await knex("external_operations").whereNull("request_id").select("operation_id");
  if (rows.length > 0) {
    throw new Error(
      `Migration interrompida: ${rows.length} Operação(ões) durável(is) sem request_id ` +
        `(${rows
          .slice(0, 10)
          .map((row) => row.operation_id)
          .join(
            ", ",
          )}). Faça backfill preservando tentativas e payloads; nenhum dado foi alterado.`,
    );
  }

  await knex.schema.alterTable("external_operations", (table) => {
    table.string("request_id", 32).notNullable().alter();
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.alterTable("external_operations", (table) => {
    table.string("request_id", 32).nullable().alter();
  });
}
