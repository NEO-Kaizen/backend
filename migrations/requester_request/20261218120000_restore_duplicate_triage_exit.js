/**
 * Restaura o Status canônico `Duplicada` (id 19) como saída de Triagem
 * (issue de implementação #351; spec #350), convivendo com a Marcação de duplicidade do RF25
 * (issue #304).
 *
 * - `up` cria a linha 19 quando ausente e, se já existir, atualiza apenas as
 *   flags da restauração, sem renomear, reordenar, alterar o tom nem apagar a
 *   linha vigente.
 * - `down` devolve o Status 19 às flags do RF25, sem apagar a linha nem as
 *   referências de Solicitações/Triagens.
 */
const DUPLICATE_STATUS_ID = 19;

const DUPLICATE_STATUS_DEFAULTS = {
  name: "Duplicada",
  description: "Solicitação duplicada de outra demanda",
  tone: "neutral",
};

const RF25_FLAGS = {
  is_active: true,
  is_core: false,
  is_restricted: false,
  is_terminal: true,
  triage_mode: "none",
  mapping_mode: "none",
  is_public: false,
  is_paused: false,
  is_duplicate_corpus_eligible: false,
};

// `tone` é configuração visual preservada em linha existente (assim como nome,
// descrição e ordem); o valor neutro só entra na criação da linha ausente.
const RESTORATION_FLAGS = {
  ...RF25_FLAGS,
  triage_mode: "conclusion_only",
};

function buildAuditFunctionSql(status19ActionSql) {
  return `
    CREATE OR REPLACE FUNCTION enforce_request_status_audit()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    DECLARE
      target_status_name text;
      matching_audit_count integer;
    BEGIN
      IF OLD.status_id IS DISTINCT FROM NEW.status_id THEN
        SELECT s.name
          INTO target_status_name
          FROM statuses AS s
          WHERE s.status_id = NEW.status_id;

        SELECT count(*)::integer
          INTO matching_audit_count
          FROM audit_history AS audit
          WHERE audit.entity_type = 'request'
            AND audit.entity_id = NEW.protocol
            AND audit.status_id = NEW.status_id
            AND audit.transaction_id = pg_current_xact_id()
            AND (
              (
                NEW.status_id = ${DUPLICATE_STATUS_ID}
                AND ${status19ActionSql}
              )
              OR (
                NEW.status_id <> ${DUPLICATE_STATUS_ID}
                AND audit.action_type IN (
                  'request.status_change',
                  'request.override_status_admin',
                  'request.status_override',
                  'request.reopen',
                  'request.triage'
                )
              )
            )
            AND (
              audit.new_value = target_status_name
              OR (
                left(ltrim(audit.new_value), 1) IN ('{', '[')
                AND CASE
                  WHEN audit.new_value IS NULL THEN NULL
                  ELSE audit.new_value::jsonb ->> 'status'
                END = target_status_name
              )
            );

        IF matching_audit_count <> 1 THEN
          RAISE EXCEPTION
            'request status change requires exactly one matching status audit';
        END IF;
      END IF;

      RETURN NULL;
    END;
    $$;
  `;
}

const RESTORED_STATUS19_ACTION_SQL = `audit.action_type IN (
                  'request.mark_duplicate',
                  'request.triage'
                )`;

const RF25_STATUS19_ACTION_SQL = `audit.action_type = 'request.mark_duplicate'`;

/**
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  const existing = await knex("statuses")
    .where({ status_id: DUPLICATE_STATUS_ID })
    .first("status_id");

  if (existing) {
    await knex("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(RESTORATION_FLAGS);
  } else {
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
        status_id: DUPLICATE_STATUS_ID,
        order_number: orderNumber,
        ...DUPLICATE_STATUS_DEFAULTS,
        ...RESTORATION_FLAGS,
        stage_id: null,
        next_stage_id: null,
        sla_mode: "none",
      })
      .onConflict("status_id")
      .ignore();
  }

  await knex.raw(
    "SELECT setval('statuses_status_id_seq', GREATEST((SELECT MAX(status_id) FROM statuses), 1))",
  );

  await knex.raw(buildAuditFunctionSql(RESTORED_STATUS19_ACTION_SQL));
}

/**
 * Restaura as flags RF25 e a função de auditoria da migration
 * `20261215122000_add_duplicate_marking_audit`.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  await knex("statuses").where({ status_id: DUPLICATE_STATUS_ID }).update(RF25_FLAGS);

  await knex.raw(buildAuditFunctionSql(RF25_STATUS19_ACTION_SQL));
}
