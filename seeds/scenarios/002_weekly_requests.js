const DEMO_MARKER = "weekly.demo@maat.local";
const REQUEST_COUNT = 20;
const DEADLINE_OFFSETS = [2, 5, 7, 10, 14, 21, 30, 45, 60];

function addUtcDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function toDateOnly(date) {
  return date.toISOString().slice(0, 10);
}

function openedAtFor(index, now) {
  const daysAgo = 6 - Math.floor((index * 7) / REQUEST_COUNT);
  const openedAt = new Date(now);
  openedAt.setUTCDate(openedAt.getUTCDate() - daysAgo);
  openedAt.setUTCHours(8 + (index % 10), (index * 17) % 60, 0, 0);
  return openedAt > now ? now : openedAt;
}

export async function seed(knex) {
  await knex.transaction(async (trx) => {
    // Os protocolos do cenário são próprios; remova seu histórico antigo para
    // que a reexecução não deixe eventos órfãos nem duplique a timeline.
    const existingRequests = await trx("requests")
      .select("protocol")
      .where({ created_by: DEMO_MARKER });
    const existingProtocols = existingRequests.map((request) => request.protocol);

    if (existingProtocols.length > 0) {
      await trx.raw(
        "ALTER TABLE audit_history DISABLE TRIGGER trg_audit_history_prevent_update_delete",
      );
      try {
        await trx("audit_history")
          .where({ entity_type: "request" })
          .whereIn("entity_id", existingProtocols)
          .del();
      } finally {
        await trx.raw(
          "ALTER TABLE audit_history ENABLE TRIGGER trg_audit_history_prevent_update_delete",
        );
      }
    }

    await trx("requests").where({ created_by: DEMO_MARKER }).del();

    const templates = await trx("requests")
      .whereNot({ created_by: DEMO_MARKER })
      .orderBy("request_id", "asc")
      .limit(20);

    if (templates.length === 0) {
      throw new Error(
        "O cenário semanal requer as seeds-base. Rode `npm run seed:run` em um banco de desenvolvimento.",
      );
    }

    const statuses = await trx("statuses")
      .select("status_id", "name", "is_public")
      .where({ is_active: true })
      .orderBy("order_number", "asc");
    const categories = await trx("categories")
      .select("category_id")
      .orderBy("display_order", "asc");
    const priorities = await trx("priorities").select("priority_id").orderBy("min_score", "asc");
    const professionals = await trx("details_professional")
      .select("professional_id")
      .where({ status: "active" })
      .orderBy("professional_id", "asc");

    if (statuses.length < 2 || categories.length === 0 || priorities.length === 0) {
      throw new Error("Dados de referência ausentes. Rode as migrations e as seeds-base primeiro.");
    }

    const now = new Date();
    const priorityIds = [null, ...priorities.map((priority) => priority.priority_id)];
    const professionalIds = [null, ...professionals.map((item) => item.professional_id)];
    const transitions = Array.from({ length: REQUEST_COUNT }, (_, index) => {
      const template = templates[index % templates.length];
      const base = { ...template };
      delete base.request_id;

      const previousStatus = statuses[index % (statuses.length - 1)];
      const status = statuses[(index % (statuses.length - 1)) + 1];
      const openedAt = openedAtFor(index, now);
      const updatedAtCandidate = new Date(
        openedAt.getTime() + (30 + ((index * 47) % 1440)) * 60_000,
      );
      const updatedAt = updatedAtCandidate > now ? now : updatedAtCandidate;
      const desiredDeadline = addUtcDays(now, DEADLINE_OFFSETS[index % DEADLINE_OFFSETS.length]);
      const sequence = String(index + 1).padStart(3, "0");

      const request = {
        ...base,
        protocol: `MAAT-W${sequence}-${String(4001 + index)}`,
        title: `[DEMO SEMANAL] ${template.title.slice(0, 125)} ${sequence}`,
        category_id: categories[index % categories.length].category_id,
        status_id: previousStatus.status_id,
        priority_id: priorityIds[(index * 2) % priorityIds.length],
        professional_id: professionalIds[index % professionalIds.length],
        desired_deadline: toDateOnly(desiredDeadline),
        estimated_completion: toDateOnly(addUtcDays(desiredDeadline, 7)),
        meeting_scheduled_for: null,
        meeting_link: null,
        created_by: DEMO_MARKER,
        created_at: openedAt,
        updated_by: DEMO_MARKER,
        updated_at: updatedAt,
        last_external_update_at: updatedAt,
      };

      return { request, previousStatus, status, updatedAt };
    });

    await trx("requests").insert(transitions.map((transition) => transition.request));
    await trx("audit_history").insert(
      transitions.map(({ request, previousStatus, status, updatedAt }) => ({
        entity_type: "request",
        entity_id: request.protocol,
        action_type: "request.status_change",
        previous_value: previousStatus.name,
        new_value: status.name,
        user_id: null,
        occurred_at: updatedAt,
        note: "Status alterado no cenário semanal de demonstração.",
        change_origin: "system",
        status_id: status.status_id,
        previous_status_id: previousStatus.status_id,
        transaction_id: trx.raw("pg_current_xact_id()"),
      })),
    );

    for (const { request, status } of transitions) {
      await trx("requests")
        .where({ protocol: request.protocol })
        .update({ status_id: status.status_id });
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
