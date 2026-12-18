const STAGES = [
  { stage_id: 1, stage_key: "assignment" },
  { stage_id: 2, stage_key: "triage" },
  { stage_id: 3, stage_key: "mapping" },
  { stage_id: 4, stage_key: "development" },
  { stage_id: 5, stage_key: "homologation" },
];

const STATUSES = [
  { status_id: 1, stage_id: 1, next_stage_id: 2, sla_mode: "consume" },
  { status_id: 2, stage_id: 1, next_stage_id: 2, sla_mode: "consume" },
  { status_id: 3, stage_id: 2, next_stage_id: null, sla_mode: "consume" },
  { status_id: 4, stage_id: null, next_stage_id: null, sla_mode: "pause" },
  { status_id: 5, stage_id: 1, next_stage_id: 3, sla_mode: "consume" },
  { status_id: 6, stage_id: 3, next_stage_id: null, sla_mode: "consume" },
  { status_id: 7, stage_id: 3, next_stage_id: null, sla_mode: "consume" },
  { status_id: 8, stage_id: 3, next_stage_id: null, sla_mode: "consume" },
  { status_id: 9, stage_id: null, next_stage_id: null, sla_mode: "close_cycle_wait" },
  { status_id: 10, stage_id: null, next_stage_id: null, sla_mode: "close_cycle" },
  { status_id: 11, stage_id: null, next_stage_id: null, sla_mode: "wait" },
  { status_id: 12, stage_id: null, next_stage_id: null, sla_mode: "close_cycle_wait" },
  { status_id: 13, stage_id: null, next_stage_id: null, sla_mode: "close_cycle" },
  { status_id: 14, stage_id: 4, next_stage_id: null, sla_mode: "consume" },
  { status_id: 15, stage_id: 5, next_stage_id: null, sla_mode: "consume" },
  { status_id: 16, stage_id: null, next_stage_id: null, sla_mode: "close_terminal" },
  { status_id: 17, stage_id: null, next_stage_id: null, sla_mode: "close_terminal" },
];

export async function up(knex) {
  await knex.schema.createTable("sla_stages", (table) => {
    table.integer("stage_id").primary();
    table.string("stage_key", 32).notNullable().unique();
  });
  await knex("sla_stages").insert(STAGES);

  await knex.schema.alterTable("statuses", (table) => {
    table.integer("stage_id").nullable().references("stage_id").inTable("sla_stages");
    table.integer("next_stage_id").nullable().references("stage_id").inTable("sla_stages");
    table.string("sla_mode", 24).notNullable().defaultTo("none");
  });

  await knex.raw(`
    ALTER TABLE statuses
    ADD CONSTRAINT chk_statuses_sla_mode
    CHECK (sla_mode IN (
      'consume', 'pause', 'wait', 'close_cycle', 'close_cycle_wait',
      'close_terminal', 'none'
    ))
  `);
  await knex.raw(`
    ALTER TABLE statuses
    ADD CONSTRAINT chk_statuses_sla_stage_mode
    CHECK (
      (stage_id IS NULL AND sla_mode <> 'consume')
      OR (stage_id IS NOT NULL AND sla_mode = 'consume')
    )
  `);
  await knex.raw(`
    ALTER TABLE statuses
    ADD CONSTRAINT chk_statuses_sla_next_stage
    CHECK (
      (stage_id = 1 AND next_stage_id IN (2, 3))
      OR (stage_id IS DISTINCT FROM 1 AND next_stage_id IS NULL)
    )
  `);

  for (const status of STATUSES) {
    await knex("statuses").where({ status_id: status.status_id }).update({
      stage_id: status.stage_id,
      next_stage_id: status.next_stage_id,
      sla_mode: status.sla_mode,
    });
  }
}

export async function down(knex) {
  await knex.raw("ALTER TABLE statuses DROP CONSTRAINT chk_statuses_sla_next_stage");
  await knex.raw("ALTER TABLE statuses DROP CONSTRAINT chk_statuses_sla_stage_mode");
  await knex.raw("ALTER TABLE statuses DROP CONSTRAINT chk_statuses_sla_mode");
  await knex.schema.alterTable("statuses", (table) => {
    table.dropColumn("next_stage_id");
    table.dropColumn("stage_id");
    table.dropColumn("sla_mode");
  });
  await knex.schema.dropTable("sla_stages");
}
