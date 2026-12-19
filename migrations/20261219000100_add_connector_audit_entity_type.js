/**
 * Inclui a entidade `connector` em `chk_audit_history_entity_type` para os atos
 * de configuração, credencial, ativação, teste e reprocesso do RF31.
 *
 * A lista é recriada a partir do catálogo vigente — ela e o catálogo em
 * `src/shared/audit/auditCatalog.ts` andam juntas.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const ENTITY_TYPES_WITHOUT_CONNECTOR = [
  "user",
  "prioritization",
  "settings",
  "request",
  "mapping",
  "pending_item",
  "queue",
  "reports",
  "report",
  "profile",
  "conversation",
  "conversation_message",
  "sla_policy",
  "sla_calendar",
  "sla_holiday",
  "sla_alert_rule",
  "sla_pause",
];

function sqlValues(types) {
  return types.map((type) => `'${type}'`).join(", ");
}

export async function up(knex) {
  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (
        ${sqlValues([...ENTITY_TYPES_WITHOUT_CONNECTOR, "connector"])}
      ))
  `);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  const rows = await knex("audit_history").where("entity_type", "connector").count("* as total");
  if (Number(rows[0]?.total ?? 0) > 0) {
    throw new Error(
      "Não é possível remover a entidade de auditoria `connector` que já possui eventos.",
    );
  }

  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (${sqlValues(ENTITY_TYPES_WITHOUT_CONNECTOR)}))
  `);
}
