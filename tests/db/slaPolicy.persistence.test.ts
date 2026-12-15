import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { recordAudit } from "../../src/shared/audit/auditLogger.ts";
import { closeTestDb, recreateFactorySlaPolicy, resetTestDb, testDb } from "../helpers/testDb.ts";

async function countRows(table: string): Promise<number> {
  const rows = await testDb(table).count("* as total");
  return Number(rows[0]?.total ?? 0);
}

async function factoryVersionId(): Promise<number> {
  const version = await testDb("sla_policy_versions")
    .where({ version_number: 1 })
    .first("policy_version_id");

  if (!version) {
    throw new Error("Versão de fábrica da Política de SLA ausente.");
  }

  return version.policy_version_id;
}

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe("persistência da Política de SLA", () => {
  it("cria a versão de fábrica ativa com todos os defaults", async () => {
    const version = await testDb("sla_policy_versions").where({ version_number: 1 }).first();

    expect(version).toMatchObject({
      state: "active",
      justification: "Versão de fábrica da Política de SLA.",
      created_by: "seed",
      activated_by: "seed",
    });
    expect(version?.effective_from).toBeTruthy();
    expect(version?.cutover_at).toBeTruthy();

    expect(await countRows("sla_stage_policies")).toBe(5);
    expect(await countRows("sla_targets")).toBe(20);
    expect(await countRows("sla_development_params")).toBe(1);
    expect(await countRows("sla_calendars")).toBe(1);
    expect(await countRows("sla_calendar_intervals")).toBe(10);
    expect(await countRows("sla_holidays")).toBe(0);
    expect(await countRows("sla_alert_rules")).toBe(15);

    const versionId = version?.policy_version_id;
    const targets = await testDb("sla_targets")
      .where({ policy_version_id: versionId })
      .select("stage_key", "context", "priority_id", "target_minutes");
    const targetMinutes = (stageKey: string, context: string | null, priorityId: number) =>
      targets.find(
        (target) =>
          target.stage_key === stageKey &&
          target.context === context &&
          target.priority_id === priorityId,
      )?.target_minutes;

    expect(targetMinutes("assignment", "assignment_triage", 4)).toBe(240);
    expect(targetMinutes("assignment", "assignment_mapping", 1)).toBe(240);
    expect(targetMinutes("triage", null, 1)).toBe(2400);
    expect(targetMinutes("triage", null, 2)).toBe(1440);
    expect(targetMinutes("triage", null, 3)).toBe(960);
    expect(targetMinutes("triage", null, 4)).toBe(480);
    expect(targetMinutes("mapping", null, 1)).toBe(4800);
    expect(targetMinutes("mapping", null, 4)).toBe(1440);
    expect(targetMinutes("homologation", null, 1)).toBe(2400);
    expect(targetMinutes("homologation", null, 4)).toBe(480);

    const development = await testDb("sla_development_params")
      .where({ policy_version_id: versionId })
      .first("default_hours", "min_hours", "max_hours");
    expect(development).toMatchObject({ default_hours: 40, min_hours: 4, max_hours: 160 });

    const calendar = await testDb("sla_calendars")
      .where({ policy_version_id: versionId })
      .first("timezone");
    expect(calendar).toMatchObject({ timezone: "America/Sao_Paulo" });

    const alertRules = await testDb("sla_alert_rules")
      .where({ policy_version_id: versionId })
      .select("stage_key", "threshold_percent");
    expect(alertRules.filter((rule) => rule.stage_key === "triage")).toHaveLength(3);
    expect(
      alertRules
        .filter((rule) => rule.stage_key === "triage")
        .map((rule) => rule.threshold_percent)
        .sort((left, right) => left - right),
    ).toEqual([70, 90, 100]);
  });

  it("audita a criação e a ativação de bootstrap como ações de sistema", async () => {
    await testDb("sla_policy_versions").del();
    await recreateFactorySlaPolicy();

    const version = await testDb("sla_policy_versions")
      .where({ version_number: 1 })
      .first("policy_version_id");
    const audits = await testDb("audit_history")
      .where({
        entity_type: "sla_policy",
        entity_id: String(version?.policy_version_id),
      })
      .orderBy("audit_id");

    expect(audits.map((audit) => audit.action_type)).toEqual([
      "sla_policy.create",
      "sla_policy.activate",
    ]);
    expect(audits[0]).toMatchObject({ user_id: null, change_origin: "system" });
  });

  it("é idempotente ao reexecutar a migration de fábrica", async () => {
    await recreateFactorySlaPolicy();

    expect(await countRows("sla_policy_versions")).toBe(1);
    expect(await countRows("sla_stage_policies")).toBe(5);
    expect(await countRows("sla_targets")).toBe(20);
    expect(await countRows("sla_calendar_intervals")).toBe(10);
    expect(await countRows("sla_alert_rules")).toBe(15);
  });

  it("não permite duas versões ativas", async () => {
    await expect(
      testDb("sla_policy_versions").insert({
        version_number: 2,
        state: "active",
        justification: "Segunda versão ativa",
        created_by: "test",
        activated_by: "test",
        activated_at: new Date(),
        effective_from: "2026-12-05",
        cutover_at: new Date(),
      }),
    ).rejects.toThrow(/uk_sla_policy_versions_active|duplicate key/);
  });

  it("rejeita metas não positivas e contexto incoerente", async () => {
    const versionId = await factoryVersionId();

    await expect(
      testDb("sla_targets").insert({
        policy_version_id: versionId,
        stage_key: "triage",
        context: null,
        priority_id: 1,
        target_minutes: 0,
      }),
    ).rejects.toThrow(/ck_sla_targets_target_minutes/);

    await expect(
      testDb("sla_targets").insert({
        policy_version_id: versionId,
        stage_key: "assignment",
        context: null,
        priority_id: 1,
        target_minutes: 240,
      }),
    ).rejects.toThrow(/ck_sla_targets_context/);

    await expect(
      testDb("sla_targets").insert({
        policy_version_id: versionId,
        stage_key: "triage",
        context: "assignment_triage",
        priority_id: 1,
        target_minutes: 240,
      }),
    ).rejects.toThrow(/ck_sla_targets_context/);
  });

  it("rejeita limites de desenvolvimento inconsistentes", async () => {
    const versionId = await factoryVersionId();

    await expect(
      testDb("sla_development_params")
        .where({ policy_version_id: versionId })
        .update({ min_hours: 50 }),
    ).rejects.toThrow(/ck_sla_development_bounds/);
  });

  it("rejeita limiar fora de 1–100 e duplicado na mesma etapa", async () => {
    const versionId = await factoryVersionId();

    await expect(
      testDb("sla_alert_rules").insert({
        policy_version_id: versionId,
        stage_key: "triage",
        threshold_percent: 0,
      }),
    ).rejects.toThrow(/ck_sla_alert_rules_threshold/);

    await expect(
      testDb("sla_alert_rules").insert({
        policy_version_id: versionId,
        stage_key: "triage",
        threshold_percent: 70,
      }),
    ).rejects.toThrow(/uk_sla_alert_rules_threshold|duplicate key/);
  });

  it("rejeita feriado duplicado na mesma data e escopo", async () => {
    const versionId = await factoryVersionId();
    const holiday = {
      calendar_version_id: versionId,
      holiday_date: "2026-12-25",
      name: "Natal",
      scope: "national",
      scope_value: null,
      description: null,
      created_by: "test",
    };

    await testDb("sla_holidays").insert(holiday);

    await expect(testDb("sla_holidays").insert(holiday)).rejects.toThrow(
      /uk_sla_holidays_date|duplicate key/,
    );
  });

  it("rejeita scope_value fora do formato do escopo direto no banco", async () => {
    const versionId = await factoryVersionId();
    const base = {
      calendar_version_id: versionId,
      holiday_date: "2026-12-25",
      name: "Feriado",
      created_by: "test",
    };

    // Nacional com abrangência, UF desconhecida, UF em caixa baixa, texto
    // livre no municipal e prefixo IBGE inexistente: todos fora do CHECK,
    // mesmo contornando a validação da aplicação.
    for (const scopeValue of [
      { scope: "national", scope_value: "SP" },
      { scope: "state", scope_value: "XX" },
      { scope: "state", scope_value: "sp" },
      { scope: "municipal", scope_value: "São Paulo" },
      { scope: "municipal", scope_value: "9950308" },
    ]) {
      await expect(testDb("sla_holidays").insert({ ...base, ...scopeValue })).rejects.toThrow(
        /ck_sla_holidays_scope_value|check constraint/,
      );
    }

    await testDb("sla_holidays").insert({
      ...base,
      scope: "municipal",
      scope_value: "3550308",
    });
  });

  it("remove os filhos em cascata ao apagar a versão", async () => {
    await testDb("sla_policy_versions").where({ version_number: 1 }).del();

    expect(await countRows("sla_policy_versions")).toBe(0);
    expect(await countRows("sla_stage_policies")).toBe(0);
    expect(await countRows("sla_targets")).toBe(0);
    expect(await countRows("sla_development_params")).toBe(0);
    expect(await countRows("sla_calendars")).toBe(0);
    expect(await countRows("sla_calendar_intervals")).toBe(0);
    expect(await countRows("sla_alert_rules")).toBe(0);
  });

  it("aceita as novas entidades e ações no CHECK de auditoria", async () => {
    await testDb.transaction(async (trx) => {
      await recordAudit(trx, {
        entityType: "sla_policy",
        entityId: "test",
        actionType: "sla_policy.create",
        userId: null,
      });
      await recordAudit(trx, {
        entityType: "sla_policy",
        entityId: "test",
        actionType: "sla_policy.activate",
        userId: null,
      });
      await recordAudit(trx, {
        entityType: "sla_calendar",
        entityId: "test",
        actionType: "sla_calendar.update",
        userId: null,
      });
      await recordAudit(trx, {
        entityType: "sla_holiday",
        entityId: "test",
        actionType: "sla_holiday.create",
        userId: null,
      });
      await recordAudit(trx, {
        entityType: "sla_holiday",
        entityId: "test",
        actionType: "sla_holiday.remove",
        userId: null,
      });
      await recordAudit(trx, {
        entityType: "sla_alert_rule",
        entityId: "test",
        actionType: "sla_alert_rule.update",
        userId: null,
      });
    });

    const rows = await testDb("audit_history").where({ entity_id: "test" });

    expect(rows).toHaveLength(6);
  });

  it("rejeita entidade desconhecida no CHECK de auditoria", async () => {
    await expect(
      testDb("audit_history").insert({
        entity_type: "sla_unknown",
        entity_id: "1",
        action_type: "sla_unknown.create",
      }),
    ).rejects.toThrow(/chk_audit_history_entity_type/);
  });
});
