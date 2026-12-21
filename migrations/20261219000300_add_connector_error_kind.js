/**
 * Classificação estruturada do último erro do Conector de e-mail (RF31).
 * O domínio deriva o estado (`invalid`/`error`) desta coluna, não de substring
 * de texto livre em `last_error`.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const ERROR_KINDS = ["auth", "configuration", "provider", "transient"];

export async function up(knex) {
  await knex.schema.alterTable("connector_configs", (table) => {
    table.string("last_error_kind", 24);
    table.check(
      `"last_error_kind" is null or "last_error_kind" in (${ERROR_KINDS.map((kind) => `'${kind}'`).join(", ")})`,
      [],
      "ck_connector_configs_last_error_kind",
    );
  });
  // Registros legados com texto de erro livre não permitem inferir `auth` com
  // segurança; classificamos genericamente e preservamos o texto histórico.
  await knex("connector_configs")
    .whereNotNull("last_error")
    .update({ last_error_kind: "provider" });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  // Knex 3 não expõe `dropCheck` no TableBuilder: use DDL explícito.
  await knex.raw(
    'ALTER TABLE "connector_configs" DROP CONSTRAINT "ck_connector_configs_last_error_kind"',
  );
  await knex.schema.alterTable("connector_configs", (table) => {
    table.dropColumn("last_error_kind");
  });
}
