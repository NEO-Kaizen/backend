/**
 * Ajustes RF10 (#284): feriado ganha `name` obrigatório e `description`
 * opcional; `scope_value` passa a ter formato fechado por escopo — `null` no
 * nacional, UF de duas letras no estadual e código IBGE de 7 dígitos no
 * municipal. O escopo continua apenas classificatório (o feriado vale para
 * toda a política); o formato fechado prepara um filtro futuro por
 * localidade sem nova migration nos feriados.
 *
 * Antes do CHECK, a migration normaliza o que é sanável sem tabela externa
 * (UF em caixa/espaço divergentes, código municipal com espaços). Linha
 * legada em texto livre (ex.: `scope_value = 'São Paulo'`) não tem conversão
 * automática — nesses bancos, mapeie manualmente para o código IBGE antes de
 * aplicar; o CHECK então falha nomeando a constraint. A fábrica não semeia
 * feriados.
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

  const federationUnits = [
    "RO",
    "AC",
    "AM",
    "RR",
    "PA",
    "AP",
    "TO",
    "MA",
    "PI",
    "CE",
    "RN",
    "PB",
    "PE",
    "AL",
    "SE",
    "BA",
    "MG",
    "ES",
    "RJ",
    "SP",
    "PR",
    "SC",
    "RS",
    "MS",
    "MT",
    "GO",
    "DF",
  ]
    .map((uf) => `'${uf}'`)
    .join(", ");
  const ibgePrefixes = [
    "11",
    "12",
    "13",
    "14",
    "15",
    "16",
    "17",
    "21",
    "22",
    "23",
    "24",
    "25",
    "26",
    "27",
    "28",
    "29",
    "31",
    "32",
    "33",
    "35",
    "41",
    "42",
    "43",
    "50",
    "51",
    "52",
    "53",
  ]
    .map((prefix) => `'${prefix}'`)
    .join(", ");

  // Saneamento do que é normalizável sem tabela externa, antes do CHECK:
  // UF em caixa/espaços divergentes e código municipal com espaços.
  await knex.raw(`
    UPDATE "sla_holidays"
    SET "scope_value" = upper(btrim("scope_value"))
    WHERE "scope" = 'state' AND upper(btrim("scope_value")) IN (${federationUnits})
  `);
  await knex.raw(`
    UPDATE "sla_holidays"
    SET "scope_value" = btrim("scope_value")
    WHERE "scope" = 'municipal' AND btrim("scope_value") ~ '^[0-9]{7}$'
  `);

  // O CHECK espelha a validação da aplicação: UF conhecida no estadual e,
  // no municipal, 7 dígitos com prefixo de UF do IBGE. A existência do
  // município não é conferida em nenhuma das duas camadas.
  await knex.raw(`
    ALTER TABLE "sla_holidays"
    ADD CONSTRAINT "ck_sla_holidays_scope_value"
    CHECK (
      ("scope" = 'national' AND "scope_value" IS NULL)
      OR ("scope" = 'state' AND "scope_value" IN (${federationUnits}))
      OR (
        "scope" = 'municipal'
        AND "scope_value" ~ '^[0-9]{7}$'
        AND substring("scope_value", 1, 2) IN (${ibgePrefixes})
      )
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
