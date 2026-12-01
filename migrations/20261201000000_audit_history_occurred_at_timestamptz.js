const LEGACY_TIME_ZONE = "INTERVAL '-03:00'";

export async function up(knex) {
  await knex.raw('ALTER TABLE "audit_history" ALTER COLUMN "occurred_at" DROP DEFAULT');
  await knex.raw(`
    ALTER TABLE "audit_history"
    ALTER COLUMN "occurred_at" TYPE timestamptz
    USING "occurred_at" AT TIME ZONE ${LEGACY_TIME_ZONE}
  `);
  await knex.raw(
    'ALTER TABLE "audit_history" ALTER COLUMN "occurred_at" SET DEFAULT CURRENT_TIMESTAMP',
  );
}

export async function down(knex) {
  await knex.raw('ALTER TABLE "audit_history" ALTER COLUMN "occurred_at" DROP DEFAULT');
  await knex.raw(`
    ALTER TABLE "audit_history"
    ALTER COLUMN "occurred_at" TYPE timestamp without time zone
    USING "occurred_at" AT TIME ZONE ${LEGACY_TIME_ZONE}
  `);
  await knex.raw(
    'ALTER TABLE "audit_history" ALTER COLUMN "occurred_at" SET DEFAULT CURRENT_TIMESTAMP',
  );
}
