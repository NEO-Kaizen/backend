/**
 * Restaura o Status canônico `Duplicada` (id 19) como saída de Triagem
 * (issue #351; spec #350).
 *
 * O Motor de Status v4 reduziu o catálogo canônico aos ids 1–17; o id 18
 * permanece ausente e o id 19 volta apenas como veredito de Triagem, sem
 * vínculo persistido nem operação de Marcação de duplicidade do RF25.
 *
 * - `up` cria a linha 19 quando ela não existe. Se o id 19 já existir
 *   (ambiente customizado), atualiza apenas as flags da restauração, sem
 *   renomear nem apagar a linha vigente.
 * - `down` remove o id 19 somente se ele não estiver referenciado por
 *   Solicitações, Triagens, Mapeamentos, Auditoria ou Pausas de SLA. Com
 *   referências, falha fechado (ADR 0008) sem apagar a linha nem os vínculos.
 */
const DUPLICATE_STATUS_ID = 19;

const RESTORATION_FLAGS = {
  tone: "neutral",
  is_active: true,
  is_core: false,
  is_restricted: false,
  is_terminal: false,
  triage_mode: "conclusion_only",
  mapping_mode: "none",
  is_public: false,
  is_paused: false,
  is_duplicate_corpus_eligible: false,
};

async function hasReferences(knex) {
  const result = await knex.raw(
    `SELECT (
      EXISTS (SELECT 1 FROM requests WHERE status_id = ? OR last_public_status_id = ?)
      OR EXISTS (SELECT 1 FROM triages WHERE exit_status = ?)
      OR EXISTS (SELECT 1 FROM mappings WHERE target_status_id = ?)
      OR EXISTS (SELECT 1 FROM audit_history WHERE status_id = ? OR previous_status_id = ?)
      OR EXISTS (SELECT 1 FROM sla_pauses WHERE status_id_at_pause = ?)
    ) AS referenced`,
    Array.from({ length: 7 }, () => DUPLICATE_STATUS_ID),
  );

  return Boolean(result.rows[0]?.referenced);
}

export async function up(knex) {
  const existing = await knex("statuses")
    .where({ status_id: DUPLICATE_STATUS_ID })
    .first("status_id");

  if (existing) {
    await knex("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(RESTORATION_FLAGS);
  } else {
    await knex("statuses").insert({
      status_id: DUPLICATE_STATUS_ID,
      order_number: DUPLICATE_STATUS_ID,
      name: "Duplicada",
      description: "Solicitação duplicada de outra demanda",
      ...RESTORATION_FLAGS,
    });
  }

  await knex.raw(
    "SELECT setval('statuses_status_id_seq', GREATEST((SELECT MAX(status_id) FROM statuses), 1))",
  );
}

export async function down(knex) {
  if (await hasReferences(knex)) {
    throw new Error(
      "Não é possível reverter a restauração do Status 19 (Duplicada): há Solicitações, Triagens, Mapeamentos, Auditoria ou Pausas de SLA referenciando-o. " +
        "Preserve os vínculos e reaplique a migration; a linha e as referências não são apagadas (ADR 0008).",
    );
  }

  await knex("statuses").where({ status_id: DUPLICATE_STATUS_ID }).del();
}
