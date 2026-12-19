/**
 * Rejeição de candidata e descarte de Sinalização (RF33.2, issue #361).
 *
 * Acrescenta colunas de rastreamento permanente às tabelas de Sinalização:
 * - `duplicate_signaling.discarded_at`: quando preenchido, encerra
 *   permanentemente a Sinalização da Solicitação-fonte e impede qualquer nova
 *   Sinalização para ela (mesmo após edição ou mudança material).
 * - `duplicate_signaling_candidates.rejected_at`: quando preenchido, afasta
 *   permanentemente uma candidata específica do par fonte–candidata. A
 *   rejeição persiste para backfill, recálculo e reativação da flag.
 */
export async function up(knex) {
  await knex.schema.alterTable("duplicate_signaling", (table) => {
    table.timestamp("discarded_at", { useTz: true }).nullable();
  });

  await knex.schema.alterTable("duplicate_signaling_candidates", (table) => {
    table.timestamp("rejected_at", { useTz: true }).nullable();
  });
}

/**
 * @param { import("knex").Knex } knex
 */
export async function down(knex) {
  await knex.schema.alterTable("duplicate_signaling_candidates", (table) => {
    table.dropColumn("rejected_at");
  });

  await knex.schema.alterTable("duplicate_signaling", (table) => {
    table.dropColumn("discarded_at");
  });
}
