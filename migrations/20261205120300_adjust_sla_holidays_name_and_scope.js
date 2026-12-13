/**
 * Ajustes RF10 (#284): feriado ganha `name` obrigatório e `description`
 * opcional; `scope_value` passa a ter formato fechado por escopo — `null` no
 * nacional, UF de duas letras no estadual e código IBGE de 7 dígitos no
 * municipal. O escopo continua apenas classificatório (o feriado vale para
 * toda a política); o formato fechado prepara um filtro futuro por
 * localidade sem nova migration nos feriados.
 *
 * O CHECK de formato falha se houver linha legada em texto livre (ex.:
 * `scope_value = 'São Paulo'`): nesses bancos, saneie os valores para o
 * código IBGE antes de aplicar. A fábrica não semeia feriados.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.alterTable("sla_holidays", (table) => {
    table.text("name");
  });

  // O nome de cada feriado existente é o texto que hoje ocupa `description`.
  await knex("sla_holidays").update({ name: knex.raw("description") });

  await knex.schema.alterTable("sla_holidays", (table) => {
    table.text("name").notNullable().alter();
    table.text("description").nullable().alter();
  });

  await knex.raw(`
    ALTER TABLE "sla_holidays"
    ADD CONSTRAINT "ck_sla_holidays_scope_value"
    CHECK (
      ("scope" = 'national' AND "scope_value" IS NULL)
      OR ("scope" = 'state' AND "scope_value" ~ '^[A-Z]{2}$')
      OR ("scope" = 'municipal' AND "scope_value" ~ '^[0-9]{7}$')
    )
  `);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.raw(`ALTER TABLE "sla_holidays" DROP CONSTRAINT "ck_sla_holidays_scope_value"`);

  // Preserva o texto do feriado: sem descrição, o nome volta para `description`.
  await knex("sla_holidays")
    .whereNull("description")
    .update({ description: knex.raw("name") });

  await knex.schema.alterTable("sla_holidays", (table) => {
    table.text("description").notNullable().alter();
    table.dropColumn("name");
  });
}
