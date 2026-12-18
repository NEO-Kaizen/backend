/** Resultado corrente de SLA por solicitação e execução. */
export async function up(knex) {
  await knex.schema.createTable("sla_current_results", (t) => {
    t.uuid("current_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    t.bigInteger("request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");
    t.text("execution_ref").notNullable();
    t.text("cycle_ref").nullable();
    t.integer("policy_version_id")
      .nullable()
      .references("policy_version_id")
      .inTable("sla_policy_versions");
    t.integer("priority_id").nullable().references("priority_id").inTable("priorities");
    t.text("stage_key").nullable();
    t.text("context").nullable();
    t.text("classification").nullable();
    t.text("knowledge_state").notNullable();
    t.boolean("publicavel").notNullable().defaultTo(false);
    t.bigInteger("target_ms").nullable();
    t.bigInteger("consumed_ms").nullable();
    t.bigInteger("balance_ms").nullable();
    t.decimal("percentual", 14, 6).nullable();
    t.timestamp("corte", { useTz: true }).notNullable();
    t.timestamp("evaluated_at", { useTz: true }).notNullable();
    t.timestamp("valid_until", { useTz: true }).notNullable();
    t.jsonb("witness").notNullable();
    t.jsonb("reasons").notNullable().defaultTo(knex.raw("'[]'::jsonb"));
    t.jsonb("provenance").notNullable().defaultTo(knex.raw("'{}'::jsonb"));
    t.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.unique(["request_id", "execution_ref"], {
      indexName: "uk_sla_current_results_execution",
    });
    t.check(
      "publicavel = false OR knowledge_state = 'determinado'",
      [],
      "ck_sla_current_results_publicavel",
    );
  });
  await knex.raw(
    'CREATE INDEX "idx_sla_current_results_valid_until" ON "sla_current_results" ("valid_until")',
  );
}
export async function down(knex) {
  await knex.schema.dropTable("sla_current_results");
}
