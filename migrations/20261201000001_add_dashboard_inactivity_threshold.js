export async function up(knex) {
  await knex.schema.alterTable("system_settings", (table) => {
    table.bigInteger("inactivity_threshold_ms").notNullable().defaultTo(432000000);
    table.check(
      "inactivity_threshold_ms > 0 AND inactivity_threshold_ms <= 9007199254740991",
      undefined,
      "ck_system_settings_inactivity_threshold_range",
    );
  });
}

export async function down(knex) {
  await knex.raw(
    'ALTER TABLE "system_settings" DROP CONSTRAINT "ck_system_settings_inactivity_threshold_range"',
  );
  await knex.schema.alterTable("system_settings", (table) => {
    table.dropColumn("inactivity_threshold_ms");
  });
}
