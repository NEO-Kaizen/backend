/**
 * Ciclo de vida dos agendamentos de reunião de mapeamento (RF06 / issue #263).
 *
 * - `mappings.appointment_status` diferencia o agendamento (mapeamento
 *   concluído para o Status `Mapeamento agendado`, id 6) do rascunho e do
 *   mapeamento concluído para outros destinos.
 * - `mapping_appointment_events` é o histórico append-only das ações de
 *   agendamento (criação, confirmação, cancelamento e reagendamento), exposto
 *   ao front-end em `GET /queue/requests/:protocol/mapping/appointments`.
 *
 * A invariante "no máximo um agendamento vigente (`SCHEDULED`/`CONFIRMED`) por
 * solicitação" é aplicada na camada de serviço, sob o lock da linha de
 * `requests`: a reabertura preserva os agendamentos antigos como histórico e
 * eles não podem bloquear um novo ciclo. Por isso não há índice único parcial.
 *
 * @param {import("knex").Knex} knex
 */
export async function up(knex) {
  await knex.raw(`
    CREATE TYPE mapping_appointment_status AS ENUM (
      'SCHEDULED', 'CONFIRMED', 'CANCELLED', 'RESCHEDULED'
    )
  `);
  await knex.raw(`
    CREATE TYPE mapping_appointment_event_action AS ENUM (
      'CREATED', 'CONFIRMED', 'CANCELLED', 'RESCHEDULED'
    )
  `);

  await knex.schema.alterTable("mappings", (table) => {
    table.specificType("appointment_status", "mapping_appointment_status");
    table.timestamp("confirmed_at", { useTz: true });
    table.timestamp("cancelled_at", { useTz: true });
    table.string("cancellation_reason", 2000);
    table.timestamp("rescheduled_at", { useTz: true });
    table.string("reschedule_reason", 2000);
    table.uuid("rescheduled_from_id").nullable();
  });

  await knex.schema.alterTable("mappings", (table) => {
    table
      .foreign("rescheduled_from_id", "fk_mappings_rescheduled_from")
      .references("mapping_id")
      .inTable("mappings")
      .onDelete("SET NULL");
    table.index(["request_id", "appointment_status"], "idx_mappings_request_appointment_status");
  });

  await knex.raw(`
    ALTER TABLE mappings
      ADD CONSTRAINT ck_mappings_appointment_concluded
      CHECK (
        appointment_status IS NULL
        OR (
          is_concluded = true
          AND target_status_id = 6
          AND scheduled_for IS NOT NULL
          AND duration_minutes IS NOT NULL
          AND modality IS NOT NULL
        )
      )
  `);
  await knex.raw(`
    ALTER TABLE mappings
      ADD CONSTRAINT ck_mappings_appointment_confirmed
      CHECK (
        (appointment_status = 'CONFIRMED' AND confirmed_at IS NOT NULL)
        OR appointment_status IS DISTINCT FROM 'CONFIRMED'
      )
  `);
  await knex.raw(`
    ALTER TABLE mappings
      ADD CONSTRAINT ck_mappings_appointment_cancelled
      CHECK (
        (
          appointment_status = 'CANCELLED'
          AND cancelled_at IS NOT NULL
          AND cancellation_reason IS NOT NULL
        )
        OR (
          appointment_status IS DISTINCT FROM 'CANCELLED'
          AND cancelled_at IS NULL
          AND cancellation_reason IS NULL
        )
      )
  `);
  await knex.raw(`
    ALTER TABLE mappings
      ADD CONSTRAINT ck_mappings_appointment_rescheduled
      CHECK (
        (appointment_status = 'RESCHEDULED' AND rescheduled_at IS NOT NULL)
        OR appointment_status IS DISTINCT FROM 'RESCHEDULED'
      )
  `);

  await knex.schema.createTable("mapping_appointment_events", (table) => {
    table.uuid("event_id").primary().defaultTo(knex.raw("gen_random_uuid()"));
    table
      .uuid("mapping_id")
      .notNullable()
      .references("mapping_id")
      .inTable("mappings")
      .onDelete("CASCADE");
    table.specificType("action", "mapping_appointment_event_action").notNullable();
    table.timestamp("scheduled_for", { useTz: true });
    table.string("reason", 2000);
    table
      .integer("actor_user_id")
      .nullable()
      .references("user_id")
      .inTable("users")
      .onDelete("SET NULL");
    table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(knex.fn.now());
  });

  await knex.schema.alterTable("mapping_appointment_events", (table) => {
    table.index(["mapping_id", "created_at"], "idx_mapping_appointment_events_mapping");
  });

  // Agendamentos legados do ciclo atual: toda conclusão para o Status 6 vira
  // agendamento. O mais recente de cada solicitação fica vigente; os anteriores
  // viram reagendados, encadeados por `rescheduled_from_id`. Mapeamentos de
  // ciclos encerrados pela reabertura permanecem históricos e não são inferidos.
  await knex.raw(`
    WITH ranked AS (
      SELECT
        m.mapping_id,
        lag(m.mapping_id) OVER (
          PARTITION BY m.request_id ORDER BY m.created_at ASC, m.mapping_id ASC
        ) AS previous_id,
        lead(m.created_at) OVER (
          PARTITION BY m.request_id ORDER BY m.created_at ASC, m.mapping_id ASC
        ) AS next_created_at
      FROM mappings AS m
      JOIN requests AS r ON r.request_id = m.request_id
      WHERE m.is_concluded = true
        AND m.target_status_id = 6
        AND m.scheduled_for IS NOT NULL
        AND m.duration_minutes IS NOT NULL
        AND m.modality IS NOT NULL
        AND (r.last_reopened_at IS NULL OR m.created_at >= r.last_reopened_at)
    )
    UPDATE mappings AS m
    SET
      appointment_status = CASE
        WHEN r.next_created_at IS NULL THEN 'SCHEDULED'::mapping_appointment_status
        ELSE 'RESCHEDULED'::mapping_appointment_status
      END,
      -- Cada linha aponta para a que substituiu, como no reagendamento em
      -- runtime (o primeiro agendamento do ciclo não tem antecessor).
      rescheduled_from_id = r.previous_id,
      rescheduled_at = r.next_created_at
    FROM ranked AS r
    WHERE m.mapping_id = r.mapping_id
  `);

  await knex.raw(`
    INSERT INTO mapping_appointment_events (
      mapping_id, action, scheduled_for, reason, actor_user_id, created_at
    )
    SELECT
      m.mapping_id,
      'CREATED'::mapping_appointment_event_action,
      m.scheduled_for,
      NULL,
      u.user_id,
      m.created_at
    FROM mappings AS m
    LEFT JOIN users AS u ON lower(u.email) = lower(m.created_by)
    WHERE m.appointment_status IS NOT NULL
  `);

  await knex.raw(`
    INSERT INTO mapping_appointment_events (
      mapping_id, action, scheduled_for, reason, actor_user_id, created_at
    )
    SELECT
      m.mapping_id,
      'RESCHEDULED'::mapping_appointment_event_action,
      m.scheduled_for,
      m.reschedule_reason,
      NULL,
      -- 1µs antes do agendamento que o substituiu: o histórico do ciclo fica
      -- determinístico mesmo com empates de timestamp entre as duas linhas.
      m.rescheduled_at - interval '1 microsecond'
    FROM mappings AS m
    WHERE m.appointment_status = 'RESCHEDULED'
      AND m.rescheduled_at IS NOT NULL
  `);
}

/** @param {import("knex").Knex} knex */
export async function down(knex) {
  await knex.schema.dropTable("mapping_appointment_events");

  await knex.raw(
    "ALTER TABLE mappings DROP CONSTRAINT IF EXISTS ck_mappings_appointment_rescheduled",
  );
  await knex.raw(
    "ALTER TABLE mappings DROP CONSTRAINT IF EXISTS ck_mappings_appointment_cancelled",
  );
  await knex.raw(
    "ALTER TABLE mappings DROP CONSTRAINT IF EXISTS ck_mappings_appointment_confirmed",
  );
  await knex.raw(
    "ALTER TABLE mappings DROP CONSTRAINT IF EXISTS ck_mappings_appointment_concluded",
  );

  await knex.schema.alterTable("mappings", (table) => {
    table.dropForeign("rescheduled_from_id", "fk_mappings_rescheduled_from");
    table.dropIndex(
      ["request_id", "appointment_status"],
      "idx_mappings_request_appointment_status",
    );
    table.dropColumn("rescheduled_from_id");
    table.dropColumn("reschedule_reason");
    table.dropColumn("rescheduled_at");
    table.dropColumn("cancellation_reason");
    table.dropColumn("cancelled_at");
    table.dropColumn("confirmed_at");
    table.dropColumn("appointment_status");
  });

  await knex.raw("DROP TYPE IF EXISTS mapping_appointment_event_action");
  await knex.raw("DROP TYPE IF EXISTS mapping_appointment_status");
}
