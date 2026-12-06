/**
 * Schema da Política de SLA (RF10): versão imutável, habilitação por etapa,
 * matriz de metas, parâmetros de desenvolvimento, calendário, intervalos,
 * feriados e gatilhos de consumo.
 *
 * Uma única versão ativa por vez é garantida pelo índice parcial
 * `uk_sla_policy_versions_active`. Filhos da versão são removidos em cascata;
 * a versão é imutável e nunca é editada no conteúdo.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.schema.createTable("sla_policy_versions", (table) => {
    table.increments("policy_version_id").primary();
    table
      .integer("version_number")
      .notNullable()
      .unique({ indexName: "uk_sla_policy_versions_number" });
    table.text("state").notNullable();
    table.text("justification").notNullable();
    table.text("created_by").notNullable();
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
    table.text("activated_by");
    table.timestamp("activated_at", { useTz: true });
    table.date("effective_from");
    table.timestamp("cutover_at", { useTz: true });

    table.check(
      "state IN ('draft', 'active', 'superseded')",
      undefined,
      "ck_sla_policy_versions_state",
    );
    table.check(
      "state <> 'active' OR (activated_by IS NOT NULL AND activated_at IS NOT NULL AND effective_from IS NOT NULL AND cutover_at IS NOT NULL)",
      undefined,
      "ck_sla_policy_versions_active_fields",
    );
  });

  await knex.raw(`
    CREATE UNIQUE INDEX "uk_sla_policy_versions_active"
      ON "sla_policy_versions" ("state")
      WHERE "state" = 'active'
  `);

  await knex.schema.createTable("sla_stage_policies", (table) => {
    table
      .integer("policy_version_id")
      .notNullable()
      .references("policy_version_id")
      .inTable("sla_policy_versions")
      .onDelete("CASCADE");
    table.text("stage_key").notNullable();
    table.boolean("sla_enabled").notNullable().defaultTo(true);
    table.primary(["policy_version_id", "stage_key"]);

    table.check(
      "stage_key IN ('assignment', 'triage', 'mapping', 'development', 'homologation')",
      undefined,
      "ck_sla_stage_policies_stage_key",
    );
  });

  await knex.schema.createTable("sla_targets", (table) => {
    table.increments("target_id").primary();
    table
      .integer("policy_version_id")
      .notNullable()
      .references("policy_version_id")
      .inTable("sla_policy_versions")
      .onDelete("CASCADE");
    table.text("stage_key").notNullable();
    table.text("context");
    table
      .integer("priority_id")
      .notNullable()
      .references("priority_id")
      .inTable("priorities")
      .onDelete("RESTRICT");
    table.integer("target_minutes").notNullable();

    table.check(
      "stage_key IN ('assignment', 'triage', 'mapping', 'homologation')",
      undefined,
      "ck_sla_targets_stage_key",
    );
    table.check("target_minutes > 0", undefined, "ck_sla_targets_target_minutes");
    table.check(
      "(stage_key = 'assignment' AND context IS NOT NULL AND context IN ('assignment_triage', 'assignment_mapping')) OR (stage_key <> 'assignment' AND context IS NULL)",
      undefined,
      "ck_sla_targets_context",
    );
  });

  await knex.raw(`
    CREATE UNIQUE INDEX "uk_sla_targets_matrix"
      ON "sla_targets" (
        "policy_version_id",
        "stage_key",
        coalesce("context", ''),
        "priority_id"
      )
  `);

  await knex.schema.createTable("sla_development_params", (table) => {
    table
      .integer("policy_version_id")
      .primary()
      .references("policy_version_id")
      .inTable("sla_policy_versions")
      .onDelete("CASCADE");
    table.integer("default_hours").notNullable();
    table.integer("min_hours").notNullable();
    table.integer("max_hours").notNullable();

    table.check("default_hours BETWEEN 1 AND 160", undefined, "ck_sla_development_default");
    table.check("min_hours BETWEEN 1 AND 160", undefined, "ck_sla_development_min");
    table.check("max_hours BETWEEN 1 AND 160", undefined, "ck_sla_development_max");
    table.check(
      "min_hours <= default_hours AND default_hours <= max_hours",
      undefined,
      "ck_sla_development_bounds",
    );
  });

  await knex.schema.createTable("sla_calendars", (table) => {
    table
      .integer("policy_version_id")
      .primary()
      .references("policy_version_id")
      .inTable("sla_policy_versions")
      .onDelete("CASCADE");
    table.text("timezone").notNullable().defaultTo("America/Sao_Paulo");
  });

  await knex.schema.createTable("sla_calendar_intervals", (table) => {
    table.increments("interval_id").primary();
    table
      .integer("calendar_version_id")
      .notNullable()
      .references("policy_version_id")
      .inTable("sla_calendars")
      .onDelete("CASCADE");
    table.smallint("weekday").notNullable();
    table.time("start_time").notNullable();
    table.time("end_time").notNullable();

    table.check("weekday BETWEEN 1 AND 7", undefined, "ck_sla_calendar_intervals_weekday");
    table.check("start_time < end_time", undefined, "ck_sla_calendar_intervals_order");
    table.unique(["calendar_version_id", "weekday", "start_time"], {
      indexName: "uk_sla_calendar_intervals_slot",
    });
  });

  await knex.schema.createTable("sla_holidays", (table) => {
    table.increments("holiday_id").primary();
    table
      .integer("calendar_version_id")
      .notNullable()
      .references("policy_version_id")
      .inTable("sla_calendars")
      .onDelete("CASCADE");
    table.date("holiday_date").notNullable();
    table.text("scope").notNullable();
    table.text("scope_value");
    table.text("description").notNullable();
    table.text("created_by").notNullable();
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());

    table.check("scope IN ('national', 'state', 'municipal')", undefined, "ck_sla_holidays_scope");
  });

  await knex.raw(`
    CREATE UNIQUE INDEX "uk_sla_holidays_date"
      ON "sla_holidays" (
        "calendar_version_id",
        "holiday_date",
        "scope",
        coalesce("scope_value", '')
      )
  `);

  await knex.schema.createTable("sla_alert_rules", (table) => {
    table.increments("alert_rule_id").primary();
    table
      .integer("policy_version_id")
      .notNullable()
      .references("policy_version_id")
      .inTable("sla_policy_versions")
      .onDelete("CASCADE");
    table.text("stage_key").notNullable();
    table.integer("threshold_percent").notNullable();

    table.check(
      "stage_key IN ('assignment', 'triage', 'mapping', 'development', 'homologation')",
      undefined,
      "ck_sla_alert_rules_stage_key",
    );
    table.check("threshold_percent BETWEEN 1 AND 100", undefined, "ck_sla_alert_rules_threshold");
    table.unique(["policy_version_id", "stage_key", "threshold_percent"], {
      indexName: "uk_sla_alert_rules_threshold",
    });
  });
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  await knex.schema.dropTableIfExists("sla_alert_rules");
  await knex.schema.dropTableIfExists("sla_holidays");
  await knex.schema.dropTableIfExists("sla_calendar_intervals");
  await knex.schema.dropTableIfExists("sla_calendars");
  await knex.schema.dropTableIfExists("sla_development_params");
  await knex.schema.dropTableIfExists("sla_targets");
  await knex.schema.dropTableIfExists("sla_stage_policies");
  await knex.schema.dropTableIfExists("sla_policy_versions");
}
