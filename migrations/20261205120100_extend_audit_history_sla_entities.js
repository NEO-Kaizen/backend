/**
 * Amplia `chk_audit_history_entity_type` para as entidades da Política de SLA
 * (RF10, issue #293): `sla_policy`, `sla_calendar`, `sla_holiday` e
 * `sla_alert_rule`.
 *
 * O CHECK é recriado a partir da união com os tipos já presentes no banco —
 * inclusive `conversation` e `conversation_message`, adicionados pela RF21 em
 * `20261204100000_create_request_conversations.js`. Recriar o constraint com
 * lista fixa e mais curta faria o `ADD CONSTRAINT` falhar em qualquer banco
 * com eventos de Conversa.
 *
 * As duas listas andam juntas: este CHECK e o catálogo em
 * `src/shared/audit/auditCatalog.ts`.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const ENTITY_TYPES_BEFORE_SLA = [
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
];

const SLA_ENTITY_TYPES = ["sla_policy", "sla_calendar", "sla_holiday", "sla_alert_rule"];

function sqlValues(types) {
  return types.map((type) => `'${type}'`).join(", ");
}

export async function up(knex) {
  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (
        ${sqlValues([...ENTITY_TYPES_BEFORE_SLA, ...SLA_ENTITY_TYPES])}
      ))
  `);
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  const rows = await knex("audit_history")
    .whereIn("entity_type", SLA_ENTITY_TYPES)
    .count("* as total");
  const total = Number(rows[0]?.total ?? 0);

  if (total > 0) {
    throw new Error("Não é possível remover entidades de auditoria que já possuem eventos.");
  }

  await knex.raw('ALTER TABLE "audit_history" DROP CONSTRAINT "chk_audit_history_entity_type"');
  await knex.raw(`
    ALTER TABLE "audit_history"
      ADD CONSTRAINT "chk_audit_history_entity_type"
      CHECK ("entity_type" IN (${sqlValues(ENTITY_TYPES_BEFORE_SLA)}))
  `);
}
