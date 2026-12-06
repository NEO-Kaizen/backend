import { AppError } from "../../shared/errors/AppError.ts";
import {
  SLA_ASSIGNMENT_CONTEXTS,
  SLA_STAGES,
  type SlaAssignmentContext,
  type SlaStageKey,
} from "../../shared/types/sla.ts";
import type {
  SlaPolicyActiveResponseDTO,
  SlaStagePolicyDTO,
  SlaTargetDTO,
} from "../DTOs/sla/SlaPolicy.dto.ts";
import type { SlaPolicySnapshot, SlaTargetRow } from "./sla.repository.ts";

const STAGE_ORDER = new Map<SlaStageKey, number>(
  SLA_STAGES.map((stageKey, index) => [stageKey, index]),
);

const CONTEXT_ORDER = new Map<SlaAssignmentContext, number>(
  SLA_ASSIGNMENT_CONTEXTS.map((context, index) => [context, index]),
);

function stageRank(stageKey: SlaStageKey): number {
  return STAGE_ORDER.get(stageKey) ?? Number.MAX_SAFE_INTEGER;
}

function contextRank(context: SlaAssignmentContext | null): number {
  return context === null ? -1 : (CONTEXT_ORDER.get(context) ?? Number.MAX_SAFE_INTEGER);
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function requireIsoString(value: Date | string | null, field: string): string {
  if (value === null) {
    throw new AppError(`Versão da Política de SLA sem ${field}.`, 500);
  }
  return toIsoString(value);
}

function requireText(value: string | null, field: string): string {
  if (value === null || value.trim() === "") {
    throw new AppError(`Versão da Política de SLA sem ${field}.`, 500);
  }
  return value;
}

/** O driver entrega `time` como `HH:mm:ss`; o contrato expõe `HH:mm`. */
function toHourMinute(value: string): string {
  return value.slice(0, 5);
}

function sortTargets(targets: readonly SlaTargetRow[]): SlaTargetRow[] {
  return [...targets].sort((left, right) => {
    const byStage = stageRank(left.stage_key) - stageRank(right.stage_key);
    if (byStage !== 0) return byStage;

    const byContext = contextRank(left.context) - contextRank(right.context);
    if (byContext !== 0) return byContext;

    return left.priority_id - right.priority_id;
  });
}

/**
 * Converte o snapshot persistido no DTO do contrato. A versão ativa é validada
 * contra os campos de ativação; uma linha incompleta é inconsistência de dados,
 * não um erro do cliente.
 */
export function toSlaPolicyActiveResponse(snapshot: SlaPolicySnapshot): SlaPolicyActiveResponseDTO {
  const { version } = snapshot;

  const stages: SlaStagePolicyDTO[] = [...snapshot.stages]
    .sort((left, right) => stageRank(left.stage_key) - stageRank(right.stage_key))
    .map((stage) => ({
      stageKey: stage.stage_key,
      slaEnabled: stage.sla_enabled,
    }));

  const targets: SlaTargetDTO[] = sortTargets(snapshot.targets).map((target) => ({
    stageKey: target.stage_key,
    context: target.context,
    priorityId: target.priority_id,
    targetMinutes: target.target_minutes,
  }));

  return {
    versionId: version.policy_version_id,
    versionNumber: version.version_number,
    state: version.state,
    justification: version.justification,
    createdBy: version.created_by,
    createdAt: toIsoString(version.created_at),
    activatedBy: requireText(version.activated_by, "autor da ativação"),
    activatedAt: requireIsoString(version.activated_at, "momento da ativação"),
    effectiveFrom: requireText(version.effective_from, "vigência"),
    cutoverAt: requireIsoString(version.cutover_at, "data de corte"),
    stages,
    targets,
    development: {
      defaultHours: snapshot.development.default_hours,
      minHours: snapshot.development.min_hours,
      maxHours: snapshot.development.max_hours,
    },
    calendar: {
      timezone: snapshot.calendar.timezone,
      intervals: [...snapshot.intervals]
        .sort(
          (left, right) =>
            left.weekday - right.weekday || left.start_time.localeCompare(right.start_time),
        )
        .map((interval) => ({
          weekday: interval.weekday,
          startTime: toHourMinute(interval.start_time),
          endTime: toHourMinute(interval.end_time),
        })),
      holidays: [...snapshot.holidays]
        .sort((left, right) => left.holiday_date.localeCompare(right.holiday_date))
        .map((holiday) => ({
          date: holiday.holiday_date,
          scope: holiday.scope,
          scopeValue: holiday.scope_value,
          description: holiday.description,
        })),
    },
    consumptionTriggers: [...snapshot.consumptionTriggers]
      .sort(
        (left, right) =>
          stageRank(left.stage_key) - stageRank(right.stage_key) ||
          left.threshold_percent - right.threshold_percent,
      )
      .map((trigger) => ({
        stageKey: trigger.stage_key,
        thresholdPercent: trigger.threshold_percent,
      })),
  };
}
