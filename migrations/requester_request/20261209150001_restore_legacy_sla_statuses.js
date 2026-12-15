const LEGACY_STATUSES = [
  {
    status_id: 18,
    order_number: 18,
    name: "Fora do escopo",
    description: "Solicitação fora do escopo do NEO",
    is_active: true,
    is_terminal: false,
  },
  {
    status_id: 19,
    order_number: 19,
    name: "Duplicada",
    description: "Solicitação duplicada de outra demanda",
    is_active: true,
    is_terminal: true,
  },
  {
    status_id: 20,
    order_number: 20,
    name: "Direcionada para outra área",
    description: "Encaminhada para outra área de negócio ou suporte",
    is_active: false,
    is_terminal: true,
  },
  {
    status_id: 21,
    order_number: 21,
    name: "Duplicada legado",
    description: "Solicitação duplicada de outra demanda",
    is_active: false,
    is_terminal: true,
  },
  {
    status_id: 22,
    order_number: 22,
    name: "Cancelada legado",
    description: "Solicitação cancelada durante a triagem",
    is_active: false,
    is_terminal: true,
  },
];

export async function up(knex) {
  for (const status of LEGACY_STATUSES) {
    await knex("statuses")
      .insert({
        ...status,
        is_core: false,
        is_restricted: false,
        triage_mode: "conclusion_only",
        mapping_mode: "none",
        tone: "neutral",
        is_public: false,
        is_duplicate_corpus_eligible: status.status_id !== 19,
        stage_id: null,
        next_stage_id: null,
        sla_mode: "none",
      })
      .onConflict("status_id")
      .ignore();
  }

  await knex("statuses")
    .whereIn(
      "status_id",
      LEGACY_STATUSES.map((status) => status.status_id),
    )
    .update({
      stage_id: null,
      next_stage_id: null,
      sla_mode: "none",
    });

  await knex.raw(
    "SELECT setval('statuses_status_id_seq', GREATEST((SELECT MAX(status_id) FROM statuses), 1))",
  );
}

export async function down(knex) {
  await knex("statuses")
    .whereIn(
      "status_id",
      LEGACY_STATUSES.map((status) => status.status_id),
    )
    .del();
}
