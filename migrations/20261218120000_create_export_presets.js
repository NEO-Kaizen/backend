/**
 * Presets de exportação (por usuário + recurso).
 * config: { filters: object, fields: string[] }
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.schema.createTable("export_presets", (table) => {
    table.increments("preset_id").primary();
    table
      .integer("user_id")
      .notNullable()
      .references("user_id")
      .inTable("users")
      .onDelete("CASCADE");
    table.string("resource", 40).notNullable(); // 'queue' | 'audit_logs'
    table.string("name", 80).notNullable();
    table.jsonb("config").notNullable().defaultTo("{}");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.unique(["user_id", "resource", "name"], {
      indexName: "uk_export_presets_user_resource_name",
    });
    table.index(["user_id", "resource"], "idx_export_presets_user_resource");
  });
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("export_presets");
}
