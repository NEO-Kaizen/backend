/**
 * Alinha snapshots de Status às transições persistidas e permite remover
 * Status configuráveis, preservando os valores textuais dos eventos históricos.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function up(knex) {
  await knex.raw(`
    ALTER TABLE audit_history
      DROP CONSTRAINT IF EXISTS audit_history_status_id_foreign;
    ALTER TABLE audit_history
      ADD CONSTRAINT audit_history_status_id_foreign
      FOREIGN KEY (status_id) REFERENCES statuses(status_id) ON DELETE SET NULL;

    ALTER TABLE audit_history
      DROP CONSTRAINT IF EXISTS audit_history_previous_status_id_foreign;
    ALTER TABLE audit_history
      ADD CONSTRAINT audit_history_previous_status_id_foreign
      FOREIGN KEY (previous_status_id) REFERENCES statuses(status_id) ON DELETE SET NULL;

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

  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_audit_history_mutation()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      IF TG_OP = 'UPDATE'
        AND (
          NEW.status_id IS DISTINCT FROM OLD.status_id
          OR NEW.previous_status_id IS DISTINCT FROM OLD.previous_status_id
        )
        AND (NEW.status_id IS NOT DISTINCT FROM OLD.status_id OR NEW.status_id IS NULL)
        AND (NEW.previous_status_id IS NOT DISTINCT FROM OLD.previous_status_id OR NEW.previous_status_id IS NULL)
        AND (to_jsonb(NEW) - 'status_id' - 'previous_status_id')
          = (to_jsonb(OLD) - 'status_id' - 'previous_status_id')
        AND (
          NEW.status_id IS NOT DISTINCT FROM OLD.status_id
          OR NOT EXISTS (SELECT 1 FROM statuses WHERE status_id = OLD.status_id)
        )
        AND (
          NEW.previous_status_id IS NOT DISTINCT FROM OLD.previous_status_id
          OR NOT EXISTS (SELECT 1 FROM statuses WHERE status_id = OLD.previous_status_id)
        )
      THEN
        RETURN NEW;
      END IF;

      RAISE EXCEPTION
        'audit_history is append-only: % is not allowed',
        TG_OP;
    END;
    $$;
  `);
}

/**
 * Reverte as constraints para RESTRICT.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  await knex.raw(`
    ALTER TABLE audit_history
      DROP CONSTRAINT IF EXISTS audit_history_status_id_foreign;
    ALTER TABLE audit_history
      ADD CONSTRAINT audit_history_status_id_foreign
      FOREIGN KEY (status_id) REFERENCES statuses(status_id) ON DELETE RESTRICT;

    ALTER TABLE audit_history
      DROP CONSTRAINT IF EXISTS audit_history_previous_status_id_foreign;
    ALTER TABLE audit_history
      ADD CONSTRAINT audit_history_previous_status_id_foreign
      FOREIGN KEY (previous_status_id) REFERENCES statuses(status_id) ON DELETE RESTRICT;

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

  await knex.raw(`
    CREATE OR REPLACE FUNCTION prevent_audit_history_mutation()
    RETURNS trigger
    LANGUAGE plpgsql
    AS $$
    BEGIN
      RAISE EXCEPTION
        'audit_history is append-only: % is not allowed',
        TG_OP;
    END;
    $$;
  `);
}
