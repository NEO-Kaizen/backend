import db from "../../database/conection.ts";
import { STATUS_IDS } from "../../shared/types/status.ts";

export interface DashboardIndicatorRow {
  requestId: string | number;
  createdAt: Date | string;
  currentStatusId: number | string;
  currentStatusName: string;
  currentStatusTone: string;
  currentStatusClosesRequest: boolean;
  currentStatusOrder: number | string;
  categoryId: number | string;
  categoryName: string;
  priorityId: number | string | null;
  priorityLabel: string | null;
  priorityOrder: number | string | null;
  professionalId: string | null;
  mappingProfessionalId: string | null;
  assignedAtEnd: boolean;
  statusAtStartId: number | string | null;
  statusAtStartName: string | null;
  statusAtStartTone: string | null;
  statusAtStartClosesRequest: boolean | null;
  statusAtStartOrder: number | string | null;
  statusAtEndId: number | string | null;
  statusAtEndName: string | null;
  statusAtEndTone: string | null;
  statusAtEndClosesRequest: boolean | null;
  statusAtEndOrder: number | string | null;
  statusAtEndEventAt: Date | string | null;
  firstAssignedAt: Date | string | null;
  firstResponseAt: Date | string | null;
  lastActivityAt: Date | string;
}

interface DashboardBoundsRow {
  startAt: Date | string | null;
}

interface InactivityThresholdRow {
  inactivity_threshold_ms: number | string;
}

export async function fetchDashboardOldestRequestDate(): Promise<Date | string | null> {
  const row = await db("requests").min("created_at as startAt").first<DashboardBoundsRow>();
  return row?.startAt ?? null;
}

export async function fetchDashboardInactivityThreshold(): Promise<number> {
  const row = await db("system_settings")
    .where({ settings_id: 1 })
    .first<InactivityThresholdRow>("inactivity_threshold_ms");

  if (!row) {
    throw new Error("system_settings singleton não encontrado (settings_id=1).");
  }

  const threshold = Number(row.inactivity_threshold_ms);
  if (!Number.isSafeInteger(threshold) || threshold <= 0) {
    throw new Error(
      "system_settings.inactivity_threshold_ms não contém um inteiro positivo seguro.",
    );
  }

  return threshold;
}

export async function fetchDashboardIndicatorRows(
  startAt: Date,
  endAt: Date,
): Promise<DashboardIndicatorRow[]> {
  const result = await db.raw(
    `
      WITH parameters AS (
        SELECT ?::timestamptz AS start_at, ?::timestamptz AS end_at
      ),
      status_events AS (
        SELECT
          a.entity_id AS protocol,
          a.audit_id,
          a.occurred_at,
          COALESCE(a.previous_status_id, previous_status.status_id) AS previous_status_id,
          COALESCE(a.status_id, new_status.status_id) AS new_status_id
        FROM audit_history AS a
        LEFT JOIN statuses AS previous_status
          ON previous_status.name = CASE
            WHEN left(ltrim(a.previous_value), 1) IN ('{', '[')
              THEN a.previous_value::jsonb ->> 'status'
            ELSE a.previous_value
          END
        LEFT JOIN statuses AS new_status
          ON new_status.name = CASE
            WHEN left(ltrim(a.new_value), 1) IN ('{', '[')
              THEN a.new_value::jsonb ->> 'status'
            ELSE a.new_value
          END
        WHERE a.entity_type = 'request'
          AND a.action_type IN (
            'request.status_change',
            'request.override_status_admin',
            'request.triage',
            'request.status_override',
            'request.reopen',
            'request.mark_duplicate'
          )
      ),
      assignment_events AS (
        SELECT
          a.entity_id AS protocol,
          a.audit_id,
          a.occurred_at,
          a.action_type,
          a.previous_value,
          a.new_value
        FROM audit_history AS a
        WHERE a.entity_type = 'request'
          AND a.action_type IN ('request.assign', 'request.reassign', 'request.unassign')
        UNION ALL
        SELECT
          r.protocol,
          a.audit_id,
          a.occurred_at,
          a.action_type,
          a.previous_value,
          a.new_value
        FROM audit_history AS a
        JOIN mappings AS m ON a.entity_id = m.mapping_id::text
        JOIN requests AS r ON r.request_id = m.request_id
        WHERE a.entity_type = 'mapping'
          AND a.action_type = 'mapping.assign'
      ),
      assignment_groups AS (
        SELECT
          protocol,
          occurred_at,
          MAX(audit_id) AS audit_id,
          BOOL_OR(action_type <> 'request.unassign') AS assigned_after,
          BOOL_OR(previous_value IS NOT NULL) AS assigned_before
        FROM assignment_events
        GROUP BY protocol, occurred_at
      )
      SELECT
        r.protocol AS "requestId",
        r.created_at AS "createdAt",
        current_status.status_id AS "currentStatusId",
        current_status.name AS "currentStatusName",
        current_status.tone AS "currentStatusTone",
        current_status.is_terminal AS "currentStatusClosesRequest",
        current_status.order_number AS "currentStatusOrder",
        category.category_id AS "categoryId",
        category.name AS "categoryName",
        priority.priority_id AS "priorityId",
        priority.level AS "priorityLabel",
        priority.min_score AS "priorityOrder",
        r.professional_id AS "professionalId",
        r.mapping_professional_id AS "mappingProfessionalId",
        CASE
          WHEN r.created_at < parameters.start_at
          THEN start_status.status_id
          ELSE NULL
        END AS "statusAtStartId",
        CASE
          WHEN r.created_at < parameters.start_at
          THEN start_status.name
          ELSE NULL
        END AS "statusAtStartName",
        CASE
          WHEN r.created_at < parameters.start_at
          THEN start_status.tone
          ELSE NULL
        END AS "statusAtStartTone",
        CASE
          WHEN r.created_at < parameters.start_at
          THEN start_status.is_terminal
          ELSE NULL
        END AS "statusAtStartClosesRequest",
        CASE
          WHEN r.created_at < parameters.start_at
          THEN start_status.order_number
          ELSE NULL
        END AS "statusAtStartOrder",
        end_status.status_id AS "statusAtEndId",
        end_status.name AS "statusAtEndName",
        end_status.tone AS "statusAtEndTone",
        end_status.is_terminal AS "statusAtEndClosesRequest",
        end_status.order_number AS "statusAtEndOrder",
        CASE
          WHEN end_status.status_id <> ?
            AND end_status.is_terminal
          THEN end_event.occurred_at
          ELSE NULL
        END AS "statusAtEndEventAt",
        COALESCE(
          assignment_before.assigned_after,
          assignment_after.assigned_before,
          (r.professional_id IS NOT NULL OR r.mapping_professional_id IS NOT NULL)
        ) AS "assignedAtEnd",
        first_assignment.occurred_at AS "firstAssignedAt",
        first_triage.occurred_at AS "firstResponseAt",
        GREATEST(
          r.created_at,
          COALESCE(last_activity.occurred_at, r.created_at)
        ) AS "lastActivityAt"
      FROM requests AS r
      JOIN statuses AS current_status ON current_status.status_id = r.status_id
      JOIN categories AS category ON category.category_id = r.category_id
      LEFT JOIN priorities AS priority ON priority.priority_id = r.priority_id
      CROSS JOIN parameters
      LEFT JOIN LATERAL (
        SELECT e.audit_id, e.new_status_id, e.occurred_at
        FROM status_events AS e
        WHERE e.protocol = r.protocol
          AND e.occurred_at <= parameters.start_at
        ORDER BY e.occurred_at DESC, e.audit_id DESC
        LIMIT 1
      ) AS start_before ON TRUE
      LEFT JOIN LATERAL (
        SELECT e.audit_id, e.previous_status_id
        FROM status_events AS e
        WHERE e.protocol = r.protocol
          AND e.occurred_at > parameters.start_at
        ORDER BY e.occurred_at ASC, e.audit_id ASC
        LIMIT 1
      ) AS start_after ON TRUE
      LEFT JOIN statuses AS start_status
        ON start_status.status_id = COALESCE(
          start_before.new_status_id,
          start_after.previous_status_id,
          CASE
            WHEN start_before.audit_id IS NULL
              AND start_after.audit_id IS NULL
              AND r.created_at < parameters.start_at
              AND current_status.status_id = ?
            THEN current_status.status_id
            ELSE NULL
          END
        )
      LEFT JOIN LATERAL (
        SELECT e.audit_id, e.new_status_id, e.occurred_at
        FROM status_events AS e
        WHERE e.protocol = r.protocol
          AND e.occurred_at <= parameters.end_at
        ORDER BY e.occurred_at DESC, e.audit_id DESC
        LIMIT 1
      ) AS end_event ON TRUE
      LEFT JOIN LATERAL (
        SELECT e.audit_id, e.previous_status_id
        FROM status_events AS e
        WHERE e.protocol = r.protocol
          AND e.occurred_at > parameters.end_at
        ORDER BY e.occurred_at ASC, e.audit_id ASC
        LIMIT 1
      ) AS end_after ON TRUE
      LEFT JOIN statuses AS end_status
        ON end_status.status_id = COALESCE(
          end_event.new_status_id,
          end_after.previous_status_id,
          CASE
            WHEN end_event.audit_id IS NULL
              AND end_after.audit_id IS NULL
              AND current_status.status_id = ?
            THEN current_status.status_id
            ELSE NULL
          END
        )
      LEFT JOIN LATERAL (
        SELECT e.assigned_after
        FROM assignment_groups AS e
        WHERE e.protocol = r.protocol
          AND e.occurred_at <= parameters.end_at
        ORDER BY e.occurred_at DESC, e.audit_id DESC
        LIMIT 1
      ) AS assignment_before ON TRUE
      LEFT JOIN LATERAL (
        SELECT e.assigned_before
        FROM assignment_groups AS e
        WHERE e.protocol = r.protocol
          AND e.occurred_at > parameters.end_at
        ORDER BY e.occurred_at ASC, e.audit_id ASC
        LIMIT 1
      ) AS assignment_after ON TRUE
      LEFT JOIN LATERAL (
        SELECT MIN(a.occurred_at) AS occurred_at
        FROM audit_history AS a
        LEFT JOIN mappings AS m
          ON a.entity_type = 'mapping'
          AND a.entity_id = m.mapping_id::text
        WHERE (
            a.entity_type = 'request'
            AND a.entity_id = r.protocol
            AND a.action_type IN ('request.assign', 'request.reassign')
            AND a.new_value IS NOT NULL
          )
          OR (
            a.entity_type = 'mapping'
            AND a.action_type = 'mapping.assign'
            AND m.request_id = r.request_id
            AND a.new_value IS NOT NULL
          )
      ) AS first_assignment ON TRUE
      LEFT JOIN LATERAL (
        SELECT MIN(a.occurred_at) AS occurred_at
        FROM audit_history AS a
        WHERE a.entity_type = 'request'
          AND a.entity_id = r.protocol
          AND a.action_type = 'request.triage'
      ) AS first_triage ON TRUE
      LEFT JOIN LATERAL (
        SELECT MAX(activity.occurred_at) AS occurred_at
        FROM (
          SELECT a.occurred_at
          FROM audit_history AS a
          WHERE a.entity_type = 'request'
            AND a.entity_id = r.protocol
            AND a.action_type <> 'request.access_denied'
          UNION ALL
          SELECT a.occurred_at
          FROM audit_history AS a
          JOIN mappings AS m ON a.entity_id = m.mapping_id::text
          WHERE a.entity_type = 'mapping'
            AND m.request_id = r.request_id
          UNION ALL
          SELECT a.occurred_at
          FROM audit_history AS a
          JOIN pending_items AS pi ON a.entity_id = pi.pending_item_id::text
          WHERE a.entity_type = 'pending_item'
            AND pi.request_id = r.request_id
          UNION ALL
          SELECT n.created_at AS occurred_at
          FROM request_internal_notes AS n
          WHERE n.request_id = r.request_id
        ) AS activity
        WHERE activity.occurred_at <= parameters.end_at
      ) AS last_activity ON TRUE
      WHERE r.created_at <= parameters.end_at
    `,
    [startAt, endAt, STATUS_IDS.canceled, STATUS_IDS.requestSent, STATUS_IDS.requestSent],
  );

  return result.rows as DashboardIndicatorRow[];
}
