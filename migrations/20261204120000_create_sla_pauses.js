/**
 * Ledger de pausas de SLA (issue #264, RF14).
 *
 * A pausa é registrada por solicitação e por intervalo. A pausa aberta é
 * única por solicitação (índice parcial `uk_sla_pauses_open`), o que equivale
 * a uma por ciclo ativo enquanto houver um único ciclo por vez. Não há
 * calendário nem motor de consumo aqui: o motor oficial recorta estes
 * intervalos pela janela do ciclo.
 *
 * `status_id_at_pause`/`status_name_at_pause` guardam o Status vigente na
 * abertura; o nome é snapshot e não muda quando o Status é renomeado.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.raw(`CREATE TYPE "sla_pause_reason" AS ENUM ('requester', 'third_party')`);

  await knex.schema.createTable("sla_pauses", (table) => {
    table.uuid("pause_id").primary().defaultTo(knex.raw("gen_random_uuid()"));

    table
      .bigInteger("request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");

    table.specificType("reason", "sla_pause_reason").notNullable();
    table.text("justification").notNullable();
    table.text("dependency_description").notNullable();
    table.string("supplier_name", 150);
    table.string("external_protocol", 100);

    table
      .integer("status_id_at_pause")
      .references("status_id")
      .inTable("statuses")
      .onDelete("SET NULL");
    table.string("status_name_at_pause", 100);

    table.timestamp("started_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.timestamp("ended_at", { useTz: true });

    table.integer("created_by_user_id").references("user_id").inTable("users").onDelete("SET NULL");
    table.integer("ended_by_user_id").references("user_id").inTable("users").onDelete("SET NULL");

    table.text("resume_note");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.check("ended_at IS NULL OR ended_at > started_at", [], "ck_sla_pauses_period");
    table.check(
      "reason <> 'third_party' OR (supplier_name IS NOT NULL AND btrim(supplier_name) <> '')",
      [],
      "ck_sla_pauses_third_party_supplier",
    );
    table.check("resume_note IS NULL OR ended_at IS NOT NULL", [], "ck_sla_pauses_resume_note");
    table.check(
      "status_id_at_pause IS NULL OR status_name_at_pause IS NOT NULL",
      [],
      "ck_sla_pauses_status_snapshot",
    );
  });

  await knex.raw(
    `CREATE UNIQUE INDEX "uk_sla_pauses_open" ON "sla_pauses" ("request_id") WHERE "ended_at" IS NULL`,
  );
  await knex.raw(
    `CREATE INDEX "idx_sla_pauses_request_started" ON "sla_pauses" ("request_id", "started_at" DESC)`,
  );
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  await knex.schema.dropTable("sla_pauses");
  await knex.raw(`DROP TYPE IF EXISTS "sla_pause_reason"`);
}
