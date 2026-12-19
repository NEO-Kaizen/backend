/**
 * Toda Operação durável nasce de um Evento de Solicitação: o vínculo é
 * obrigatório. A coluna passa a NOT NULL para casar com o tipo do domínio e
 * garantir que o alerta `connector_failed` sempre tenha uma Solicitação alvo.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  // Linhas órfãs não têm destinatário de alerta nem Evento de origem: não devem
  // existir, mas a limpeza é explícita antes de reforçar a constraint.
  await knex("external_operations").whereNull("request_id").del();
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
