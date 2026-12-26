/**
 * Reduz sla_current_results para no máximo um resultado corrente por solicitação.
 *
 * Irreversível quanto aos dados: resultados excedentes por request_id são
 * eliminados antes da nova unicidade. O rollback restaura apenas a estrutura
 * anterior (unicidade por request_id+execution_ref), sem recuperar linhas
 * removidas.
 */
export async function up(knex) {
  // Mantém, por solicitação, o resultado de maior corte; desempate explícito:
  // evaluated_at mais recente e, por fim, current_id lexicograficamente maior.
  await knex.raw(`
    DELETE FROM sla_current_results old
    USING (
      SELECT current_id
      FROM (
        SELECT
          current_id,
          row_number() OVER (
            PARTITION BY request_id
            ORDER BY corte DESC, evaluated_at DESC, current_id DESC
          ) AS rn
        FROM sla_current_results
      ) ranked
      WHERE ranked.rn > 1
    ) dup
    WHERE old.current_id = dup.current_id
  `);

  await knex.schema.alterTable("sla_current_results", (t) => {
    t.dropUnique(["request_id", "execution_ref"], "uk_sla_current_results_execution");
    t.unique(["request_id"], { indexName: "uk_sla_current_results_request" });
  });
}

export async function down(knex) {
  await knex.schema.alterTable("sla_current_results", (t) => {
    t.dropUnique(["request_id"], "uk_sla_current_results_request");
    t.unique(["request_id", "execution_ref"], {
      indexName: "uk_sla_current_results_execution",
    });
  });
}
