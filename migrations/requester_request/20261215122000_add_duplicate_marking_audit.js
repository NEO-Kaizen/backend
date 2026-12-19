/**
 * RF25 (issue #304) — `enforce_request_status_audit` reconhece
 * `request.mark_duplicate` e exige esse evento, na mesma transação, ao entrar
 * no Status 19 (defesa contra `PATCH /status` ou SQL direto).
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
const DUPLICATE_STATUS_ID = 19;

export async function up(knex) {
  await knex.raw(`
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
                AND audit.action_type = 'request.mark_duplicate'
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
  `);
}

/**
 * Restaura a função anterior (sem `request.mark_duplicate` nem a regra do 19).
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  await knex.raw(`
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
            AND audit.action_type IN (
              'request.status_change',
              'request.override_status_admin',
              'request.status_override',
              'request.reopen',
              'request.triage'
            )
            AND audit.status_id = NEW.status_id
            AND audit.transaction_id = pg_current_xact_id()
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
  `);
}
