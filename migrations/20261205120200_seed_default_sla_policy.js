/**
 * Versão de fábrica da Política de SLA (RN-SLA-04).
 *
 * Dados de configuração padrão, não mutação de esquema: a versão 1 nasce ativa
 * com a matriz de metas, a habilitação de etapa, os parâmetros de
 * desenvolvimento, o Calendário oficial e os gatilhos. É idempotente: se a
 * versão 1 já existe ou já há uma versão ativa, não altera nada nem duplica
 * auditoria.
 *
 * A migration é auto-contida de propósito: migrations registram o snapshot da
 * configuração naquele ponto do tempo e não importam `src/` (o artefato de
 * produção não inclui `src/`). Os valores abaixo são a fonte de fábrica; os
 * testes de persistência conferem o que chega ao banco.
 *
 * A matriz referencia `priorities`. Em banco limpo as prioridades ainda não
 * foram semeadas (o seed 003 roda depois das migrations), então a migration
 * garante as quatro linhas canônicas de forma não destrutiva antes de inserir
 * as metas. Em ambiente já existente, o `onConflict` não altera nada.
 *
 * O bootstrap é auditado como ação de sistema (`sla_policy.create` e
 * `sla_policy.activate`, autor nulo, origem `system`), conforme RN-SLA-09.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */

const PRIORITIES = [
  {
    priority_id: 1,
    level: "Baixa",
    min_score: 10.0,
    max_score: 20.0,
    default_weight: 0.25,
    color_code: "#90EE90",
    description: "Baixa urgência, impacto reduzido",
  },
  {
    priority_id: 2,
    level: "Média",
    min_score: 20.1,
    max_score: 30.0,
    default_weight: 0.5,
    color_code: "#FFD700",
    description: "Média urgência, impacto moderado",
  },
  {
    priority_id: 3,
    level: "Alta",
    min_score: 30.1,
    max_score: 40.0,
    default_weight: 0.75,
    color_code: "#FF8C00",
    description: "Alta urgência, impacto significativo",
  },
  {
    priority_id: 4,
    level: "Crítica",
    min_score: 40.1,
    max_score: 50.0,
    default_weight: 1.0,
    color_code: "#FF0000",
    description: "Crítica, impacto crítico no negócio",
  },
];

const STAGES = ["assignment", "triage", "mapping", "development", "homologation"];

const TARGETS = [
  // Distribuição/atribuição: 4h para todas as prioridades nos dois contextos.
  { stage_key: "assignment", context: "assignment_triage", priority_id: 1, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_triage", priority_id: 2, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_triage", priority_id: 3, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_triage", priority_id: 4, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_mapping", priority_id: 1, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_mapping", priority_id: 2, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_mapping", priority_id: 3, target_minutes: 240 },
  { stage_key: "assignment", context: "assignment_mapping", priority_id: 4, target_minutes: 240 },
  // Triagem: Baixa 40h, Média 24h, Alta 16h, Crítica 8h.
  { stage_key: "triage", context: null, priority_id: 1, target_minutes: 2400 },
  { stage_key: "triage", context: null, priority_id: 2, target_minutes: 1440 },
  { stage_key: "triage", context: null, priority_id: 3, target_minutes: 960 },
  { stage_key: "triage", context: null, priority_id: 4, target_minutes: 480 },
  // Mapeamento: Baixa 80h, Média 56h, Alta 40h, Crítica 24h.
  { stage_key: "mapping", context: null, priority_id: 1, target_minutes: 4800 },
  { stage_key: "mapping", context: null, priority_id: 2, target_minutes: 3360 },
  { stage_key: "mapping", context: null, priority_id: 3, target_minutes: 2400 },
  { stage_key: "mapping", context: null, priority_id: 4, target_minutes: 1440 },
  // Homologação: Baixa 40h, Média 24h, Alta 16h, Crítica 8h.
  { stage_key: "homologation", context: null, priority_id: 1, target_minutes: 2400 },
  { stage_key: "homologation", context: null, priority_id: 2, target_minutes: 1440 },
  { stage_key: "homologation", context: null, priority_id: 3, target_minutes: 960 },
  { stage_key: "homologation", context: null, priority_id: 4, target_minutes: 480 },
];

const DEVELOPMENT = { default_hours: 40, min_hours: 4, max_hours: 160 };

const CALENDAR = { timezone: "America/Sao_Paulo" };

const INTERVALS = [1, 2, 3, 4, 5].flatMap((weekday) => [
  { weekday, start_time: "09:00", end_time: "12:00" },
  { weekday, start_time: "13:00", end_time: "18:00" },
]);

const ALERT_RULES = STAGES.flatMap((stageKey) =>
  [70, 90, 100].map((thresholdPercent) => ({
    stage_key: stageKey,
    threshold_percent: thresholdPercent,
  })),
);

const FACTORY_JUSTIFICATION = "Versão de fábrica da Política de SLA.";

/** JSON canônico local: a migration não depende de utilitários de `src/`. */
function canonicalJson(value) {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  if (value !== null && typeof value === "object") {
    const entries = Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${entries.join(",")}}`;
  }

  return JSON.stringify(value);
}

export async function up(knex) {
  // A FK de `sla_targets.priority_id` exige as prioridades já no banco limpo.
  // `ignore` preserva valores existentes; o seed 003 continua sendo a fonte
  // idempotente de referência nos ambientes de desenvolvimento.
  await knex("priorities").insert(PRIORITIES).onConflict("priority_id").ignore();

  const factoryVersion = await knex("sla_policy_versions")
    .where({ version_number: 1 })
    .first("policy_version_id");

  if (factoryVersion) {
    return;
  }

  const activeVersion = await knex("sla_policy_versions")
    .where({ state: "active" })
    .first("policy_version_id");

  if (activeVersion) {
    return;
  }

  const [version] = await knex("sla_policy_versions")
    .insert({
      version_number: 1,
      state: "active",
      justification: FACTORY_JUSTIFICATION,
      created_by: "seed",
      activated_by: "seed",
      activated_at: knex.fn.now(),
      effective_from: knex.raw("(now() AT TIME ZONE 'America/Sao_Paulo')::date"),
      cutover_at: knex.fn.now(),
    })
    .returning("policy_version_id");

  const versionId = version.policy_version_id;
  const versionDates = await knex("sla_policy_versions")
    .where({ policy_version_id: versionId })
    .first(knex.raw("to_char(effective_from, 'YYYY-MM-DD') as effective_from"), "cutover_at");

  if (!versionDates?.effective_from) {
    throw new Error("Versão de fábrica da Política de SLA sem vigência.");
  }

  const cutoverAt =
    versionDates.cutover_at instanceof Date
      ? versionDates.cutover_at.toISOString()
      : versionDates.cutover_at;

  await knex("sla_stage_policies").insert(
    STAGES.map((stageKey) => ({
      policy_version_id: versionId,
      stage_key: stageKey,
      sla_enabled: true,
    })),
  );

  await knex("sla_targets").insert(
    TARGETS.map((target) => ({
      policy_version_id: versionId,
      ...target,
    })),
  );

  await knex("sla_development_params").insert({
    policy_version_id: versionId,
    ...DEVELOPMENT,
  });

  await knex("sla_calendars").insert({
    policy_version_id: versionId,
    ...CALENDAR,
  });

  await knex("sla_calendar_intervals").insert(
    INTERVALS.map((interval) => ({
      calendar_version_id: versionId,
      ...interval,
    })),
  );

  await knex("sla_alert_rules").insert(
    ALERT_RULES.map((rule) => ({
      policy_version_id: versionId,
      ...rule,
    })),
  );

  await knex("audit_history").insert([
    {
      entity_type: "sla_policy",
      entity_id: String(versionId),
      action_type: "sla_policy.create",
      user_id: null,
      previous_value: null,
      new_value: canonicalJson({
        versionNumber: 1,
        state: "active",
        justification: FACTORY_JUSTIFICATION,
        effectiveFrom: versionDates.effective_from,
        cutoverAt,
      }),
      note: FACTORY_JUSTIFICATION,
      change_origin: "system",
    },
    {
      entity_type: "sla_policy",
      entity_id: String(versionId),
      action_type: "sla_policy.activate",
      user_id: null,
      previous_value: canonicalJson({ state: "draft" }),
      new_value: canonicalJson({
        state: "active",
        effectiveFrom: versionDates.effective_from,
      }),
      note: "Ativação de bootstrap da versão de fábrica.",
      change_origin: "system",
    },
  ]);
}

/**
 * Remove a versão de fábrica e os dois eventos de bootstrap. As prioridades
 * inseridas ficam: são dados de referência e a migration que cria a tabela é
 * quem as remove no rollback completo.
 *
 * O `session_replication_role = replica` é o bypass controlado do trigger
 * append-only para remover os eventos que esta própria migration criou; sem
 * isso, o rollback do CHECK de `entity_type` falharia no CI.
 *
 * @param {import("knex").Knex} knex
 * @returns {Promise<void>}
 */
export async function down(knex) {
  const version = await knex("sla_policy_versions")
    .where({ version_number: 1 })
    .first("policy_version_id");

  if (!version) {
    return;
  }

  await knex.raw("SET LOCAL session_replication_role = replica");
  await knex("audit_history")
    .where({
      entity_type: "sla_policy",
      entity_id: String(version.policy_version_id),
    })
    .whereIn("action_type", ["sla_policy.create", "sla_policy.activate"])
    .whereIn("note", [FACTORY_JUSTIFICATION, "Ativação de bootstrap da versão de fábrica."])
    .del();

  await knex("sla_policy_versions").where({ policy_version_id: version.policy_version_id }).del();
}
