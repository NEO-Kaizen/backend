import { AppError } from "../../shared/errors/AppError.ts";
import { canonicalizeTimezone } from "../../shared/datetime/timezones.ts";
import {
  SLA_ASSIGNMENT_CONTEXTS,
  SLA_FEDERATION_UNITS,
  SLA_HOLIDAY_SCOPES,
  SLA_IBGE_UF_PREFIXES,
  SLA_STAGES,
  SLA_TARGET_STAGES,
  type SlaAssignmentContext,
  type SlaFederationUnit,
  type SlaHolidayScope,
  type SlaStageKey,
  type SlaTargetStageKey,
} from "../../shared/types/sla.ts";
import type {
  SlaCalendarDTO,
  SlaConsumptionTriggerDTO,
  SlaDevelopmentParamsDTO,
  SlaStagePolicyDTO,
  SlaTargetDTO,
} from "../DTOs/sla/SlaPolicy.dto.ts";
import type { CreateSlaPolicyVersionInput } from "./sla.schema.ts";
import { slaHolidayKey } from "./sla.holiday.ts";

const MIN_DEVELOPMENT_HOURS = 4;
const MAX_DEVELOPMENT_HOURS = 160;
const MIN_THRESHOLD_PERCENT = 1;
const MAX_THRESHOLD_PERCENT = 100;

/** Modelo normalizado da versão: só tipos de domínio, pronto para persistência. */
export interface SlaPolicyVersionWrite {
  readonly justification: string;
  readonly stages: SlaStagePolicyDTO[];
  readonly targets: SlaTargetDTO[];
  readonly development: SlaDevelopmentParamsDTO;
  readonly calendar: SlaCalendarDTO;
  readonly consumptionTriggers: SlaConsumptionTriggerDTO[];
}

function reject(message: string, code: string, statusCode = 400): never {
  throw new AppError(message, statusCode, code);
}

function isStage(value: string): value is SlaStageKey {
  return (SLA_STAGES as readonly string[]).includes(value);
}

function isTargetStage(value: string): value is SlaTargetStageKey {
  return (SLA_TARGET_STAGES as readonly string[]).includes(value);
}

function isContext(value: string): value is SlaAssignmentContext {
  return (SLA_ASSIGNMENT_CONTEXTS as readonly string[]).includes(value);
}

function isHolidayScope(value: string): value is SlaHolidayScope {
  return (SLA_HOLIDAY_SCOPES as readonly string[]).includes(value);
}

function requireHolidayScope(value: string): SlaHolidayScope {
  if (!isHolidayScope(value)) {
    reject(`Escopo de feriado desconhecido: ${value}.`, "validation_error");
  }
  return value;
}

function isFederationUnit(value: string): value is SlaFederationUnit {
  return Object.hasOwn(SLA_FEDERATION_UNITS, value);
}

/**
 * Normaliza e valida o valor da abrangência conforme o escopo: `null` no
 * nacional, UF de duas letras no estadual e código IBGE de 7 dígitos (com
 * prefixo de UF) no municipal. O escopo é hoje classificatório — o feriado
 * vale para toda a política —, mas o formato fechado é o que permite a um
 * filtro futuro por localidade casar sem ambiguidade.
 */
function normalizeHolidayScopeValue(
  scope: SlaHolidayScope,
  scopeValue: string | null,
): string | null {
  if (scope === "national") {
    if (scopeValue !== null) {
      reject("Feriado nacional não deve informar a abrangência.", "validation_error");
    }
    return null;
  }

  if (scopeValue === null) {
    reject(
      scope === "state"
        ? "Feriado estadual exige a UF (ex.: SP)."
        : "Feriado municipal exige o código IBGE do município (7 dígitos).",
      "validation_error",
    );
  }

  if (scope === "state") {
    const uf = scopeValue.toUpperCase();
    if (!isFederationUnit(uf)) {
      reject(`UF de feriado estadual desconhecida: ${scopeValue}.`, "validation_error");
    }
    return uf;
  }

  if (!/^\d{7}$/.test(scopeValue) || !SLA_IBGE_UF_PREFIXES.has(scopeValue.slice(0, 2))) {
    reject("Feriado municipal exige o código IBGE do município (7 dígitos).", "validation_error");
  }
  return scopeValue;
}

function validateStages(input: CreateSlaPolicyVersionInput): SlaStagePolicyDTO[] {
  const seen = new Set<string>();

  for (const stage of input.stages) {
    if (!isStage(stage.stageKey)) {
      reject(`Etapa de SLA desconhecida: ${stage.stageKey}.`, "sla_stage_unknown");
    }
    if (seen.has(stage.stageKey)) {
      reject(`Etapa de SLA duplicada: ${stage.stageKey}.`, "sla_stage_duplicate");
    }
    seen.add(stage.stageKey);
  }

  for (const stageKey of SLA_STAGES) {
    if (!seen.has(stageKey)) {
      reject(`Etapa de SLA ausente: ${stageKey}.`, "sla_stage_incomplete");
    }
  }

  return input.stages.map((stage) => ({
    stageKey: stage.stageKey as SlaStageKey,
    slaEnabled: stage.slaEnabled,
  }));
}

function enabledStageKeys(stages: readonly SlaStagePolicyDTO[]): ReadonlySet<SlaStageKey> {
  return new Set(stages.filter((stage) => stage.slaEnabled).map((stage) => stage.stageKey));
}

function validateTargets(
  input: CreateSlaPolicyVersionInput,
  enabledStages: ReadonlySet<SlaStageKey>,
  priorityIds: readonly number[],
): SlaTargetDTO[] {
  const targets: SlaTargetDTO[] = input.targets.map((target) => {
    if (!isTargetStage(target.stageKey)) {
      reject(`Etapa de SLA sem linha de meta: ${target.stageKey}.`, "sla_target_stage_invalid");
    }
    if (target.context !== null && !isContext(target.context)) {
      reject(`Contexto de distribuição inválido: ${target.context}.`, "sla_target_context_invalid");
    }
    if (target.stageKey === "assignment" && target.context === null) {
      reject("Distribuição/atribuição exige um dos dois contextos.", "sla_target_context_invalid");
    }
    if (target.stageKey !== "assignment" && target.context !== null) {
      reject(
        `Contexto de distribuição não se aplica a ${target.stageKey}.`,
        "sla_target_context_invalid",
      );
    }
    if (!priorityIds.some((priorityId) => priorityId === target.priorityId)) {
      reject(`Prioridade desconhecida: ${target.priorityId}.`, "sla_target_incomplete");
    }

    return {
      stageKey: target.stageKey as SlaTargetStageKey,
      context: target.context as SlaAssignmentContext | null,
      priorityId: target.priorityId,
      targetMinutes: target.targetMinutes,
    };
  });

  const conflicts = targets.filter((target) => !enabledStages.has(target.stageKey));
  if (conflicts.length > 0) {
    reject(
      "Etapa com SLA desabilitado não pode ter meta ativa.",
      "sla_enabled_target_conflict",
      409,
    );
  }

  for (const stageKey of SLA_TARGET_STAGES) {
    if (!enabledStages.has(stageKey)) continue;

    const contexts: readonly (SlaAssignmentContext | null)[] =
      stageKey === "assignment" ? SLA_ASSIGNMENT_CONTEXTS : [null];

    for (const context of contexts) {
      for (const priorityId of priorityIds) {
        const present = targets.some(
          (target) =>
            target.stageKey === stageKey &&
            target.context === context &&
            target.priorityId === priorityId,
        );
        if (!present) {
          reject(
            `Matriz incompleta: falta meta de ${stageKey}/${context ?? "—"}/${priorityId}.`,
            "sla_target_incomplete",
          );
        }
      }
    }
  }

  const expectedCount =
    [...SLA_TARGET_STAGES].filter((stageKey) => enabledStages.has(stageKey)).length *
      priorityIds.length +
    (enabledStages.has("assignment") ? priorityIds.length : 0);

  if (targets.length !== expectedCount) {
    reject("Matriz incompleta ou com metas duplicadas.", "sla_target_incomplete");
  }

  return targets;
}

function validateDevelopment(input: CreateSlaPolicyVersionInput): SlaDevelopmentParamsDTO {
  const { minHours, defaultHours, maxHours } = input.development;

  if (
    minHours < MIN_DEVELOPMENT_HOURS ||
    minHours > defaultHours ||
    defaultHours > maxHours ||
    maxHours > MAX_DEVELOPMENT_HOURS
  ) {
    reject("Limites de desenvolvimento inconsistentes.", "sla_development_bounds_invalid");
  }

  return { defaultHours, minHours, maxHours };
}

function validateCalendar(input: CreateSlaPolicyVersionInput): SlaCalendarDTO {
  const intervals = input.calendar.intervals.map((interval) => {
    if (interval.startTime >= interval.endTime) {
      reject("Intervalo de expediente inválido.", "validation_error");
    }
    return {
      weekday: interval.weekday,
      startTime: interval.startTime,
      endTime: interval.endTime,
    };
  });

  const holidays = input.calendar.holidays.map((holiday) => {
    const scope = requireHolidayScope(holiday.scope);
    return {
      date: holiday.date,
      name: holiday.name,
      scope,
      scopeValue: normalizeHolidayScopeValue(scope, holiday.scopeValue),
      description: holiday.description ?? null,
    };
  });

  const slots = new Set(intervals.map((interval) => `${interval.weekday}:${interval.startTime}`));
  if (slots.size !== intervals.length) {
    reject("Intervalo de expediente duplicado.", "sla_calendar_interval_duplicate");
  }

  const holidayKeys = new Set(holidays.map((holiday) => slaHolidayKey(holiday)));
  if (holidayKeys.size !== holidays.length) {
    reject("Feriado duplicado na mesma data e escopo.", "sla_holiday_duplicate");
  }

  // Fuso inválido é rejeitado na criação (400), nunca descoberto na ativação,
  // quando o Postgres o passaria a `AT TIME ZONE`. Grava-se a forma canônica
  // IANA para aliases não criarem diferenças falsas na auditoria.
  const timezone = canonicalizeTimezone(input.calendar.timezone);
  if (timezone === null) {
    reject(`Fuso horário inválido: ${input.calendar.timezone}.`, "validation_error");
  }

  return { timezone, intervals, holidays };
}

function validateConsumptionTriggers(
  input: CreateSlaPolicyVersionInput,
): SlaConsumptionTriggerDTO[] {
  const seen = new Set<string>();

  return input.consumptionTriggers.map((trigger) => {
    if (!isStage(trigger.stageKey)) {
      reject(`Etapa de SLA desconhecida: ${trigger.stageKey}.`, "sla_stage_unknown");
    }
    if (
      trigger.thresholdPercent < MIN_THRESHOLD_PERCENT ||
      trigger.thresholdPercent > MAX_THRESHOLD_PERCENT
    ) {
      reject("Limiar de consumo deve estar entre 1 e 100.", "sla_threshold_invalid");
    }
    const key = `${trigger.stageKey}:${trigger.thresholdPercent}`;
    if (seen.has(key)) {
      reject("Limiar de consumo duplicado na mesma etapa.", "sla_threshold_invalid");
    }
    seen.add(key);

    return {
      stageKey: trigger.stageKey as SlaStageKey,
      thresholdPercent: trigger.thresholdPercent,
    };
  });
}

/**
 * Valida o payload atômico e devolve o modelo normalizado da versão. `priorityIds`
 * vem do catálogo no banco e é sempre explícito, inclusive nos testes.
 */
export function toSlaPolicyVersionWrite(
  input: CreateSlaPolicyVersionInput,
  priorityIds: readonly number[],
): SlaPolicyVersionWrite {
  if (priorityIds.length === 0) {
    // Falha de integridade de dados: 500 genérico, sem `code` (padrão do repo).
    throw new AppError("Catálogo de prioridades vazio.", 500);
  }

  const stages = validateStages(input);
  const enabledStages = enabledStageKeys(stages);

  return {
    justification: input.justification,
    stages,
    targets: validateTargets(input, enabledStages, priorityIds),
    development: validateDevelopment(input),
    calendar: validateCalendar(input),
    consumptionTriggers: validateConsumptionTriggers(input),
  };
}
