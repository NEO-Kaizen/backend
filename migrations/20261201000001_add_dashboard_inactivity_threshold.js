export async function up(knex) {
  await knex.schema.alterTable("system_settings", (table) => {
    table.bigInteger("inactivity_threshold_ms").notNullable().defaultTo(432000000);
  });
}

export async function down(knex) {
  await knex.schema.alterTable("system_settings", (table) => {
    table.dropColumn("inactivity_threshold_ms");
  });
}
