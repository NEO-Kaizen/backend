import type {
  SlaAssignmentContext,
  SlaHolidayScope,
  SlaPolicyState,
  SlaStageKey,
  SlaTargetStageKey,
} from "../../../shared/types/sla.ts";

export interface SlaStagePolicyDTO {
  readonly stageKey: SlaStageKey;
  readonly slaEnabled: boolean;
}

export interface SlaTargetDTO {
  readonly stageKey: SlaTargetStageKey;
  readonly context: SlaAssignmentContext | null;
  readonly priorityId: number;
  readonly targetMinutes: number;
}

export interface SlaDevelopmentParamsDTO {
  readonly defaultHours: number;
  readonly minHours: number;
  readonly maxHours: number;
}

export interface SlaCalendarIntervalDTO {
  readonly weekday: number;
  readonly startTime: string;
  readonly endTime: string;
}

export interface SlaHolidayDTO {
  readonly date: string;
  readonly name: string;
  readonly scope: SlaHolidayScope;
  readonly scopeValue: string | null;
  readonly description: string | null;
}

/** Lista de fusos IANA aceitos no calendário, para montar o seletor da UI. */
export interface SlaTimezoneListResponseDTO {
  readonly data: readonly string[];
}

export interface SlaCalendarDTO {
  readonly timezone: string;
  readonly intervals: SlaCalendarIntervalDTO[];
  readonly holidays: SlaHolidayDTO[];
}

export interface SlaConsumptionTriggerDTO {
  readonly stageKey: SlaStageKey;
  readonly thresholdPercent: number;
}

export interface SlaPolicyVersionSummaryDTO {
  readonly versionId: number;
  readonly versionNumber: number;
  readonly state: SlaPolicyState;
  readonly justification: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly activatedBy: string | null;
  readonly activatedAt: string | null;
  readonly effectiveFrom: string | null;
  readonly cutoverAt: string | null;
}

export interface SlaPolicyVersionDTO extends SlaPolicyVersionSummaryDTO {
  readonly stages: SlaStagePolicyDTO[];
  readonly targets: SlaTargetDTO[];
  readonly development: SlaDevelopmentParamsDTO;
  readonly calendar: SlaCalendarDTO;
  readonly consumptionTriggers: SlaConsumptionTriggerDTO[];
}

export interface SlaPolicyActiveResponseDTO extends SlaPolicyVersionDTO {
  readonly state: "active";
  readonly activatedBy: string;
  readonly activatedAt: string;
  readonly effectiveFrom: string;
  readonly cutoverAt: string;
}
