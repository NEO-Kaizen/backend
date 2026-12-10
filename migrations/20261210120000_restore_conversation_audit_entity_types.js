/**
 * Restaura `conversation` e `conversation_message` no CHECK de
 * `audit_history.entity_type` após a migration da Política de SLA
 * (`20261205120100_extend_audit_history_sla_entities.js`, RF10) recriar a
 * constraint sem as entidades da Conversa (RF21) adicionadas em
 * `20261204100000_create_request_conversations.js`.
 *
 * As listas andam juntas: este CHECK e o catálogo em
 * `src/shared/audit/auditCatalog.ts`.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (
        'user', 'prioritization', 'settings', 'request', 'mapping',
        'pending_item', 'queue', 'reports', 'profile',
        'conversation', 'conversation_message',
        'sla_policy', 'sla_calendar', 'sla_holiday', 'sla_alert_rule'
      ))
  `);
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  const rows = await knex("audit_history")
    .whereIn("entity_type", ["conversation", "conversation_message"])
    .count("* as total");
  const total = Number(rows[0]?.total ?? 0);

  if (total > 0) {
    throw new Error(
      "Não é possível remover as entidades de auditoria `conversation` e `conversation_message` que já possuem eventos.",
    );
  }

  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (
        'user', 'prioritization', 'settings', 'request', 'mapping',
        'pending_item', 'queue', 'reports', 'profile',
        'sla_policy', 'sla_calendar', 'sla_holiday', 'sla_alert_rule'
      ))
  `);
}
