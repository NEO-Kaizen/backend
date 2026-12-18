/**
 * Amplia `chk_audit_history_entity_type` com a entidade `report`, usada pelas
 * ações `report.export_queue` e `report.export_audit_logs` da exportação XLSX.
 *
 * O CHECK é recriado a partir da lista completa de tipos vigente — inclusive
 * `conversation`, `conversation_message`, as entidades da Política de SLA e
 * `sla_pause`. As duas listas andam juntas: este CHECK e o catálogo em
 * `src/shared/audit/auditCatalog.ts`.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const ENTITY_TYPES_WITHOUT_REPORT = [
  "user",
  "prioritization",
  "settings",
  "request",
  "mapping",
  "pending_item",
  "queue",
  "reports",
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
        ${sqlValues([...ENTITY_TYPES_WITHOUT_REPORT, "report"])}
      ))
  `);
}

/**
 * @param {import("knex").Knex} knex
 */
export async function down(knex) {
  const rows = await knex("audit_history").where("entity_type", "report").count("* as total");
  const total = Number(rows[0]?.total ?? 0);

  if (total > 0) {
    throw new Error(
      "Não é possível remover a entidade de auditoria `report` que já possui eventos.",
    );
  }

  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (${sqlValues(ENTITY_TYPES_WITHOUT_REPORT)}))
  `);
}
