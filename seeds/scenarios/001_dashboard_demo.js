const DEMO_MARKER = "dashboard.demo@maat.local";
const DEMO_AUDIT_MARKER = "dashboard.demo.seed";
const REQUEST_COUNT = 48;

function addUtcDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function toDateOnly(date) {
  return date.toISOString().slice(0, 10);
}

function openedAtFor(index, now) {
  const monthsAgo = 11 - Math.floor(index / 4);
  const day = [2, 7, 12, 17][index % 4];
  const openedAt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsAgo, day, 15, 0, 0),
  );
  return openedAt > now ? new Date(now.getTime() - 60_000) : openedAt;
}

export async function seed(knex) {
  await knex.transaction(async (trx) => {
    const templates = await trx("requests")
      .whereNot({ created_by: DEMO_MARKER })
      .orderBy("request_id", "asc")
      .limit(20);

    if (templates.length === 0) {
      throw new Error(
        "O cenário de dashboard requer as seeds-base. Rode `npm run seed:run` primeiro.",
      );
    }

    const statuses = await trx("statuses")
      .select("status_id", "name", "is_terminal", "is_public")
      .orderBy("order_number", "asc");
    const categories = await trx("categories")
      .select("category_id")
      .orderBy("display_order", "asc");
    const priorities = await trx("priorities").select("priority_id").orderBy("min_score", "asc");
    const professionals = await trx("details_professional")
      .select("professional_id")
      .where({ status: "active" })
      .orderBy("professional_id", "asc");

    if (statuses.length === 0 || categories.length === 0 || priorities.length === 0) {
      throw new Error("Dados de referência ausentes. Rode as migrations e as seeds-base primeiro.");
    }

    const now = new Date();
    const pastLimit = new Date(now.getTime() - 60_000);
    const priorityIds = [null, ...priorities.map((priority) => priority.priority_id)];
    const professionalIds = [null, ...professionals.map((item) => item.professional_id)];

    const rows = Array.from({ length: REQUEST_COUNT }, (_, index) => {
      const template = templates[index % templates.length];
      const base = { ...template };
      delete base.request_id;
      const status = statuses[index % statuses.length];
      const openedAt = openedAtFor(index, pastLimit);
      const updatedAtCandidate = addUtcDays(openedAt, 3 + (index % 18));
      const updatedAt = updatedAtCandidate > now ? now : updatedAtCandidate;
      const isOverdueExample = !status.is_terminal && index % 3 === 0;
      const desiredDeadline = isOverdueExample
        ? addUtcDays(now, -(3 + (index % 45)))
        : addUtcDays(now, 15 + (index % 75));
      const sequence = String(index + 1).padStart(3, "0");

      return {
        ...base,
        protocol: `MAAT-D${sequence}-${String(1001 + index)}`,
        title: `[DEMO] ${template.title} — cenário ${sequence}`,
        category_id: categories[index % categories.length].category_id,
        status_id: status.status_id,
        priority_id: priorityIds[(index * 2 + Math.floor(index / 10)) % priorityIds.length],
        professional_id: professionalIds[(index * 3) % professionalIds.length],
        desired_deadline: toDateOnly(desiredDeadline),
        estimated_completion: toDateOnly(addUtcDays(desiredDeadline, 10)),
        meeting_scheduled_for: null,
        meeting_link: null,
        created_by: DEMO_MARKER,
        created_at: openedAt,
        updated_by: DEMO_MARKER,
        updated_at: updatedAt,
        last_external_update_at: updatedAt,
      };
    });

    await trx("requests").insert(rows).onConflict("protocol").ignore();
    const demoRequests = await trx("requests")
      .where({ created_by: DEMO_MARKER })
      .select("request_id", "protocol", "status_id", "professional_id", "created_at", "updated_at");
    const statusById = new Map(statuses.map((status) => [status.status_id, status]));
    const auditedProtocols = new Set(
      (
        await trx("audit_history")
          .where({ entity_type: "request", note: DEMO_AUDIT_MARKER })
          .select("entity_id")
      ).map((row) => row.entity_id),
    );
    const auditRows = [];

    for (const request of demoRequests) {
      const createdAt = new Date(request.created_at);
      if (createdAt > pastLimit) {
        await trx("requests")
          .where({ request_id: request.request_id })
          .update({ created_at: pastLimit });
        createdAt.setTime(pastLimit.getTime());
      }

      if (auditedProtocols.has(request.protocol)) continue;

      const initialStatus = statusById.get(1);
      const triageStatus = statusById.get(3);
      const currentStatus = statusById.get(request.status_id);
      if (!initialStatus || !triageStatus || !currentStatus) {
        throw new Error("Status core ausente. Rode as migrations e seeds-base primeiro.");
      }

      const eventAt = (hoursAfterCreation) => {
        const timestamp = new Date(createdAt.getTime() + hoursAfterCreation * 3_600_000);
        return timestamp > pastLimit ? pastLimit : timestamp;
      };
      const triageAt = eventAt(1);
      const completionAt = eventAt(2);
      const activityAt = eventAt(3);

      if (request.professional_id !== null) {
        auditRows.push({
          entity_type: "request",
          entity_id: request.protocol,
          action_type: "request.assign",
          new_value: String(request.professional_id),
          note: DEMO_AUDIT_MARKER,
          occurred_at: eventAt(0.5),
        });
      }

      auditRows.push({
        entity_type: "request",
        entity_id: request.protocol,
        action_type: "request.triage",
        previous_value: JSON.stringify({ status: initialStatus.name }),
        new_value: JSON.stringify({ status: triageStatus.name }),
        previous_status_id: initialStatus.status_id,
        status_id: triageStatus.status_id,
        note: DEMO_AUDIT_MARKER,
        occurred_at: triageAt,
      });

      if (currentStatus.status_id !== triageStatus.status_id) {
        auditRows.push({
          entity_type: "request",
          entity_id: request.protocol,
          action_type: currentStatus.is_terminal
            ? "request.status_override"
            : "request.status_change",
          previous_value: triageStatus.name,
          new_value: currentStatus.name,
          previous_status_id: triageStatus.status_id,
          status_id: currentStatus.status_id,
          note: DEMO_AUDIT_MARKER,
          occurred_at: completionAt,
        });
      }

      auditRows.push({
        entity_type: "request",
        entity_id: request.protocol,
        action_type: "request.update",
        note: DEMO_AUDIT_MARKER,
        occurred_at: activityAt,
      });
    }

    if (auditRows.length > 0) {
      await trx("audit_history").insert(auditRows);
    }

    await trx.raw(
      "UPDATE requests r SET last_public_status_id = CASE WHEN s.is_public THEN r.status_id ELSE (SELECT status_id FROM statuses WHERE is_public ORDER BY status_id LIMIT 1) END FROM statuses s WHERE s.status_id = r.status_id AND r.created_by = ?",
      [DEMO_MARKER],
    );
    await trx.raw(
      "SELECT setval('requests_request_seq', (SELECT COALESCE(MAX(request_id), 1) FROM requests))",
    );
  });
}
