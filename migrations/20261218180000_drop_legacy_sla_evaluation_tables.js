/**
 * Remove a persistência e a fila históricas substituídas pelo resultado
 * corrente e pelo produtor único. A reversão recria o esquema original.
 */
export async function up(knex) {
  await knex.schema.dropTable("sla_evaluation_receipts");
  await knex.schema.dropTable("sla_evaluation_work");
  await knex.schema.dropTable("sla_evaluation_dispatch");
  await knex.schema.dropTable("sla_evaluations");
}

export async function down(knex) {
  await knex.schema.createTable("sla_evaluations", (t) => {
    t.uuid("evaluation_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    t.bigInteger("request_id")
      .notNullable()
      .references("request_id")
      .inTable("requests")
      .onDelete("CASCADE");
    t.text("ciclo_ref").nullable();
    t.text("execucao_ref").notNullable();
    t.integer("policy_version_id")
      .nullable()
      .references("policy_version_id")
      .inTable("sla_policy_versions");
    t.integer("priority_id").nullable().references("priority_id").inTable("priorities");
    t.text("stage_key").nullable();
    t.text("context").nullable();
    t.bigInteger("target_ms").nullable();
    t.bigInteger("consumed_ms").nullable();
    t.bigInteger("balance_ms").nullable();
    t.decimal("percentual", 14, 6).nullable();
    t.text("classification").nullable();
    t.text("knowledge_state").notNullable();
    t.boolean("publicavel").notNullable().defaultTo(false);
    t.timestamp("instante_avaliacao", { useTz: true }).notNullable();
    t.timestamp("corte", { useTz: true }).notNullable();
    t.jsonb("proveniencia").notNullable().defaultTo(knex.raw("'{}'::jsonb"));
    t.jsonb("payload").nullable();
    t.timestamp("computed_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    t.uuid("superseded_by").nullable().references("evaluation_id").inTable("sla_evaluations");
    t.timestamp("consolidado_em", { useTz: true }).nullable();
    t.check(
      "publicavel = false OR knowledge_state = 'determinado'",
      [],
      "ck_sla_evaluations_publicavel",
    );
  });
  await knex.raw(
    'CREATE UNIQUE INDEX "uk_sla_evaluations_corrente" ON "sla_evaluations" ("request_id","execucao_ref") WHERE "superseded_by" IS NULL',
  );
  await knex.raw(
    'CREATE INDEX "idx_sla_evaluations_historico" ON "sla_evaluations" ("request_id","instante_avaliacao" DESC)',
  );

  await knex.schema.createTable("sla_evaluation_dispatch", (t) => {
    t.boolean("singleton").primary();
    t.check("singleton");
    t.bigInteger("next_batch_ms");
    t.boolean("aging_turn").notNullable();
    t.integer("capacity");
  });
  await knex("sla_evaluation_dispatch").insert({ singleton: true, aging_turn: false });
  await knex.schema.createTable("sla_evaluation_work", (t) => {
    t.uuid("work_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    t.bigInteger("request_id").notNullable().references("requests.request_id").onDelete("CASCADE");
    t.text("protocol").notNullable();
    t.text("cycle_ref").notNullable();
    t.text("execution_ref").notNullable();
    t.unique(["request_id", "cycle_ref", "execution_ref"]);
    t.bigInteger("generation").notNullable();
    t.bigInteger("completed_generation").notNullable();
    t.boolean("pending").notNullable();
    t.bigInteger("queued_ms").notNullable();
    t.bigInteger("evidence_ms").notNullable();
    t.bigInteger("priority").notNullable();
    t.boolean("interactive").notNullable();
    t.text("mode").notNullable();
    t.check("mode in ('recuperacao','transicao-prevista','recalculo')");
    t.uuid("lease_token");
    t.text("worker");
    t.bigInteger("lease_until_ms");
    t.bigInteger("leased_generation");
    t.check("num_nonnulls(lease_token,worker,lease_until_ms,leased_generation) IN (0,4)");
    t.check("lease_token IS NULL OR (pending AND leased_generation <= generation)");
    t.uuid("evaluation_id").references("sla_evaluations.evaluation_id").onDelete("SET NULL");
  });
  await knex.raw(
    "CREATE INDEX idx_sla_work_pending ON sla_evaluation_work (interactive, priority DESC, queued_ms) WHERE pending",
  );
  await knex.raw(
    "CREATE INDEX idx_sla_work_leases ON sla_evaluation_work (lease_until_ms) WHERE lease_token IS NOT NULL",
  );
  await knex.schema.createTable("sla_evaluation_receipts", (t) => {
    t.uuid("work_id").notNullable().references("sla_evaluation_work.work_id").onDelete("CASCADE");
    t.text("source_id").notNullable();
    t.jsonb("source").notNullable();
    t.bigInteger("generation").notNullable();
    t.primary(["work_id", "source_id"]);
  });
}
