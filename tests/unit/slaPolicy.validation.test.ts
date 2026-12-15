import { describe, expect, it } from "vitest";
import { SLA_PRIORITY_IDS } from "../../src/shared/types/sla.ts";
import { toSlaPolicyVersionWrite } from "../../src/modules/sla/sla.validation.ts";
import { makeSlaPolicyFreeCalendar, makeSlaPolicyPayload } from "../helpers/factories.ts";

function factoryInput() {
  return makeSlaPolicyPayload();
}

function toWrite(input: ReturnType<typeof factoryInput>) {
  return toSlaPolicyVersionWrite(input, SLA_PRIORITY_IDS);
}

function expectCode(error: unknown, code: string, statusCode = 400): void {
  expect(error).toMatchObject({ code, statusCode });
}

describe("validação da Versão da política", () => {
  it("rejeita catálogo de prioridades vazio", () => {
    try {
      toSlaPolicyVersionWrite(factoryInput(), []);
      expect.unreachable("deveria rejeitar");
    } catch (error) {
      expect(error).toMatchObject({ statusCode: 500 });
      expect((error as { code?: string }).code).toBeUndefined();
    }
  });

  it("normaliza o payload de fábrica", () => {
    const write = toWrite(factoryInput());

    expect(write.stages).toHaveLength(5);
    expect(write.targets).toHaveLength(20);
    expect(write.calendar.intervals).toHaveLength(10);
    expect(write.consumptionTriggers).toHaveLength(15);
  });

  it("rejeita etapa desconhecida", () => {
    const input = factoryInput();
    input.stages[1] = { stageKey: "revisao", slaEnabled: true };
    expect(() => toWrite(input)).toThrow(expect.objectContaining({ code: "sla_stage_unknown" }));
  });

  it("rejeita linha de meta para desenvolvimento", () => {
    const input = factoryInput();
    input.targets.push({
      stageKey: "development",
      context: null,
      priorityId: 1,
      targetMinutes: 240,
    });
    expect(() => toWrite(input)).toThrow(
      expect.objectContaining({ code: "sla_target_stage_invalid" }),
    );
  });

  it("distingue etapa duplicada e ausente de etapa desconhecida", () => {
    const duplicated = factoryInput();
    duplicated.stages[1] = { stageKey: "assignment", slaEnabled: true };
    expect(() => toWrite(duplicated)).toThrow(
      expect.objectContaining({ code: "sla_stage_duplicate" }),
    );

    const missing = factoryInput();
    missing.stages = missing.stages.filter((stage) => stage.stageKey !== "triage");
    expect(() => toWrite(missing)).toThrow(
      expect.objectContaining({ code: "sla_stage_incomplete" }),
    );
  });

  it("rejeita matriz incompleta", () => {
    const input = factoryInput();
    input.targets = input.targets.filter(
      (target) => !(target.stageKey === "triage" && target.priorityId === 4),
    );
    try {
      toWrite(input);
      expect.unreachable("deveria rejeitar");
    } catch (error) {
      expectCode(error, "sla_target_incomplete");
    }
  });

  it("rejeita contexto ausente em assignment e presente nas demais etapas", () => {
    const withoutContext = factoryInput();
    withoutContext.targets = withoutContext.targets.filter(
      (target) => target.stageKey !== "assignment",
    );
    withoutContext.stages = withoutContext.stages.map((stage) => ({
      ...stage,
      slaEnabled: stage.stageKey !== "assignment",
    }));
    expect(() =>
      toWrite({
        ...withoutContext,
        targets: [
          ...withoutContext.targets,
          { stageKey: "assignment", context: null, priorityId: 1, targetMinutes: 240 },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: "sla_target_context_invalid" }));

    const withContext = factoryInput();
    const triage = withContext.targets.find((target) => target.stageKey === "triage");
    if (triage) triage.context = "assignment_triage";
    expect(() => toWrite(withContext)).toThrow(
      expect.objectContaining({ code: "sla_target_context_invalid" }),
    );
  });

  it("rejeita meta em etapa com SLA desabilitado", () => {
    const input = factoryInput();
    input.stages = input.stages.map((stage) =>
      stage.stageKey === "mapping" ? { ...stage, slaEnabled: false } : stage,
    );
    input.targets = input.targets.filter((target) => target.stageKey !== "mapping");
    input.targets.push({
      stageKey: "mapping",
      context: null,
      priorityId: 1,
      targetMinutes: 240,
    });

    expect(() => toWrite(input)).toThrow(
      expect.objectContaining({ code: "sla_enabled_target_conflict", statusCode: 409 }),
    );
  });

  it("aceita etapa desabilitada sem metas", () => {
    const input = factoryInput();
    input.stages = input.stages.map((stage) =>
      stage.stageKey === "mapping" ? { ...stage, slaEnabled: false } : stage,
    );
    input.targets = input.targets.filter((target) => target.stageKey !== "mapping");

    expect(toWrite(input).targets).toHaveLength(16);
  });

  it("rejeita limites de desenvolvimento inconsistentes", () => {
    const input = factoryInput();
    input.development = { defaultHours: 40, minHours: 50, maxHours: 160 };
    expect(() => toWrite(input)).toThrow(
      expect.objectContaining({ code: "sla_development_bounds_invalid" }),
    );
  });

  it("rejeita limiar duplicado na mesma etapa", () => {
    const input = factoryInput();
    input.consumptionTriggers.push({ stageKey: "triage", thresholdPercent: 70 });
    expect(() => toWrite(input)).toThrow(
      expect.objectContaining({ code: "sla_threshold_invalid" }),
    );
  });

  it("rejeita feriado duplicado na mesma data e escopo", () => {
    const input = factoryInput();
    input.calendar.holidays.push(
      { date: "2026-12-25", name: "Natal", scope: "national", scopeValue: null },
      { date: "2026-12-25", name: "Natal", scope: "national", scopeValue: null },
    );
    expect(() => toWrite(input)).toThrow(
      expect.objectContaining({ code: "sla_holiday_duplicate" }),
    );
  });

  it("aceita feriado sem descrição e a normaliza para null", () => {
    const input = factoryInput();
    input.calendar.holidays.push({
      date: "2026-12-25",
      name: "Natal",
      scope: "national",
      scopeValue: null,
    });

    expect(toWrite(input).calendar.holidays[0]).toMatchObject({
      name: "Natal",
      description: null,
    });
  });

  it("rejeita fuso desconhecido já na criação da versão", () => {
    const input = factoryInput();
    input.calendar.timezone = "Marte/Olympus_Mons";

    expect(() => toWrite(input)).toThrow(expect.objectContaining({ code: "validation_error" }));
  });

  it("canonicaliza alias de fuso para a forma IANA vigente", () => {
    const input = factoryInput();
    input.calendar.timezone = "US/Eastern";

    expect(toWrite(input).calendar.timezone).toBe("America/New_York");
  });

  it("exige UF válida no feriado estadual e normaliza maiúsculas", () => {
    const valid = factoryInput();
    valid.calendar.holidays.push({
      date: "2026-07-09",
      name: "Revolução Constitucionalista",
      scope: "state",
      scopeValue: "sp",
    });
    expect(toWrite(valid).calendar.holidays[0]?.scopeValue).toBe("SP");

    for (const scopeValue of [null, "XX", "São Paulo"]) {
      const input = factoryInput();
      input.calendar.holidays.push({
        date: "2026-07-09",
        name: "Feriado estadual",
        scope: "state",
        scopeValue,
      });
      expect(() => toWrite(input)).toThrow(expect.objectContaining({ code: "validation_error" }));
    }
  });

  it("exige código IBGE de 7 dígitos com prefixo de UF no feriado municipal", () => {
    const valid = factoryInput();
    valid.calendar.holidays.push({
      date: "2027-01-25",
      name: "Aniversário da cidade de São Paulo",
      scope: "municipal",
      scopeValue: "3550308",
    });
    expect(toWrite(valid).calendar.holidays[0]?.scopeValue).toBe("3550308");

    for (const scopeValue of [null, "São Paulo", "355030", "9950308"]) {
      const input = factoryInput();
      input.calendar.holidays.push({
        date: "2027-01-25",
        name: "Aniversário da cidade",
        scope: "municipal",
        scopeValue,
      });
      expect(() => toWrite(input)).toThrow(expect.objectContaining({ code: "validation_error" }));
    }
  });

  it("rejeita abrangência informada em feriado nacional", () => {
    const input = factoryInput();
    input.calendar.holidays.push({
      date: "2026-12-25",
      name: "Natal",
      scope: "national",
      scopeValue: "SP",
    });

    expect(() => toWrite(input)).toThrow(expect.objectContaining({ code: "validation_error" }));
  });

  it("rejeita intervalo de expediente duplicado", () => {
    const input = factoryInput();
    input.calendar.intervals.push({ weekday: 1, startTime: "09:00", endTime: "12:00" });
    expect(() => toWrite(input)).toThrow(
      expect.objectContaining({ code: "sla_calendar_interval_duplicate" }),
    );
  });

  it("rejeita limites de desenvolvimento fora de 4–160h", () => {
    const aboveMax = factoryInput();
    aboveMax.development = { defaultHours: 200, minHours: 4, maxHours: 200 };
    expect(() => toWrite(aboveMax)).toThrow(
      expect.objectContaining({ code: "sla_development_bounds_invalid" }),
    );

    const belowMin = factoryInput();
    belowMin.development = { defaultHours: 40, minHours: 2, maxHours: 160 };
    expect(() => toWrite(belowMin)).toThrow(
      expect.objectContaining({ code: "sla_development_bounds_invalid" }),
    );
  });

  it("rejeita limiar de consumo fora de 1–100 com código do contrato", () => {
    for (const thresholdPercent of [0, 101]) {
      const input = factoryInput();
      input.consumptionTriggers[0] = {
        stageKey: "assignment",
        thresholdPercent,
      };
      expect(() => toWrite(input)).toThrow(
        expect.objectContaining({ code: "sla_threshold_invalid" }),
      );
    }
  });

  it("rejeita escopo de feriado desconhecido", () => {
    const input = factoryInput();
    input.calendar.holidays.push({
      date: "2026-12-25",
      name: "Natal",
      scope: "global",
      scopeValue: null,
    });
    expect(() => toWrite(input)).toThrow(expect.objectContaining({ code: "validation_error" }));
  });

  it("aceita grade livre de calendário e feriados com escopo", () => {
    const input = factoryInput();
    input.calendar = makeSlaPolicyFreeCalendar();

    const write = toWrite(input);

    expect(write.calendar).toEqual(input.calendar);
  });
});
