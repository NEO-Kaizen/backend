/**
 * RF25 (issue #304) — reserva o Status 19 como `Duplicada`.
 *
 * Cria a linha canônica quando ausente (banco fora da cadeia ou customizado)
 * e, quando já existe, ajusta apenas as flags da Marcação de duplicidade — sem
 * renomear, reordenar nem alterar descrição/tom vigentes. O `down` falha
 * fechado quando há referências ao Status (ADR 0008).
 */
const DUPLICATE_STATUS_ID = 19;

const DUPLICATE_STATUS_DEFAULTS = {
  status_id: DUPLICATE_STATUS_ID,
  order_number: DUPLICATE_STATUS_ID,
  name: "Duplicada",
  description: "Solicitação duplicada de outra demanda",
  tone: "neutral",
};

const RF25_FLAGS = {
  is_active: true,
  is_core: false,
  is_restricted: false,
  is_terminal: true,
  is_public: false,
  is_paused: false,
  triage_mode: "none",
  mapping_mode: "none",
  is_duplicate_corpus_eligible: false,
};

/** Referências que impedem remover o Status 19 no `down`. */
const REFERENCE_CHECKS = [
  {
    label: "Solicitações (status_id)",
    sql: "SELECT EXISTS (SELECT 1 FROM requests WHERE status_id = ?) AS found",
  },
  {
    label: "Solicitações (last_public_status_id)",
    sql: "SELECT EXISTS (SELECT 1 FROM requests WHERE last_public_status_id = ?) AS found",
  },
  {
    label: "Triagens (exit_status)",
    sql: "SELECT EXISTS (SELECT 1 FROM triages WHERE exit_status = ?) AS found",
  },
  {
    label: "Mapeamentos (target_status_id)",
    sql: "SELECT EXISTS (SELECT 1 FROM mappings WHERE target_status_id = ?) AS found",
  },
  {
    label: "Auditoria (status_id)",
    sql: "SELECT EXISTS (SELECT 1 FROM audit_history WHERE status_id = ?) AS found",
  },
  {
    label: "Auditoria (previous_status_id)",
    sql: "SELECT EXISTS (SELECT 1 FROM audit_history WHERE previous_status_id = ?) AS found",
  },
  {
    label: "Pausas de SLA (status_id_at_pause)",
    sql: "SELECT EXISTS (SELECT 1 FROM sla_pauses WHERE status_id_at_pause = ?) AS found",
  },
];

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  const existing = await knex("statuses")
    .where({ status_id: DUPLICATE_STATUS_ID })
    .first("status_id");

  if (!existing) {
    let orderNumber = DUPLICATE_STATUS_ID;
    const orderConflict = await knex("statuses")
      .where({ order_number: DUPLICATE_STATUS_ID })
      .first("status_id");

    if (orderConflict) {
      const maxOrder = await knex("statuses").max({ orderNumber: "order_number" }).first();
      orderNumber = Number(maxOrder?.orderNumber ?? 0) + 1;
    }

    await knex("statuses")
      .insert({
        ...DUPLICATE_STATUS_DEFAULTS,
        order_number: orderNumber,
        ...RF25_FLAGS,
        stage_id: null,
        next_stage_id: null,
        sla_mode: "none",
      })
      .onConflict("status_id")
      .ignore();
  }

  await knex("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(RF25_FLAGS);

  await knex.raw(
    "SELECT setval('statuses_status_id_seq', GREATEST((SELECT MAX(status_id) FROM statuses), 1))",
  );
}

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  for (const check of REFERENCE_CHECKS) {
    const result = await knex.raw(check.sql, [DUPLICATE_STATUS_ID]);
    const found = result.rows[0]?.found === true;
    if (found) {
      throw new Error(
        `Não é possível remover o Status 19 (Duplicada): há referências em ${check.label}. ` +
          "Corrija os vínculos antes de reverter esta migration.",
      );
    }
  }

  await knex("statuses").where({ status_id: DUPLICATE_STATUS_ID }).del();
}
