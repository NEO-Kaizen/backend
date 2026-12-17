/** Persistência das avaliações qualificadas do Motor de SLA. */
export const up = async (knex) => {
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
};
export const down = async (knex) => {
  await knex.schema.dropTable("sla_evaluations");
};
