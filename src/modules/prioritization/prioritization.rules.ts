import type { CriterionRow, PrioritySuggestionSignals } from "../../shared/types/prioritization.ts";
import type {
  PrioritizationSuggestedCriterion,
  PrioritizationSuggestionSource,
} from "../DTOs/prioritization/PrioritizationResponse.dto.ts";

/**
 * Regras determinísticas v1 da Sugestão de prioridade (RF30 / issue #322).
 *
 * Este módulo é puro: não conhece HTTP, banco nem relógio. A data corrente é
 * injetada em `buildPrioritySuggestion` para que prazos sejam testáveis.
 *
 * B1 cobre apenas os Sinais estruturados. Os Sinais de texto permanecem
 * neutros (Nota 3, `isDefault: true`) até o B2 (#323), que substitui as
 * entradas neutras pelas listas fechadas de palavras.
 */

export const RULES_VERSION = "rules-v1";

const DEFAULT_SCORE = 3;
const DEFAULT_CONVERSION: { score: number; isDefault: boolean } = {
  score: DEFAULT_SCORE,
  isDefault: true,
};
const MIN_NOTE = 1;
const MAX_NOTE = 5;
const MS_PER_DAY = 86_400_000;

interface DateParts {
  year: number;
  month: number;
  day: number;
}

interface SignalRule {
  field: string;
  weight: number;
  evaluate: (
    signals: PrioritySuggestionSignals,
    today: string,
  ) => {
    score: number;
    isDefault: boolean;
  };
}

function normalizeText(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

/** Converte para "sim/não" apenas valores booleano; qualquer outra coisa é ausente. */
function convertBoolean(
  value: unknown,
  whenTrue: number,
  whenFalse: number,
): { score: number; isDefault: boolean } {
  if (value === true) return { score: whenTrue, isDefault: false };
  if (value === false) return { score: whenFalse, isDefault: false };
  return DEFAULT_CONVERSION;
}

/** Lookup de lista fechada de palavras, normalizando acentos e caixa. */
function lookupScore(
  value: unknown,
  map: Record<string, number>,
): {
  score: number;
  isDefault: boolean;
} {
  const score = map[normalizeText(value)];
  return score === undefined ? DEFAULT_CONVERSION : { score, isDefault: false };
}

export function convertImpact(value: unknown): { score: number; isDefault: boolean } {
  return lookupScore(value, {
    baixo: 1,
    baixa: 1,
    medio: 2,
    media: 2,
    alto: 4,
    alta: 4,
    critico: 5,
    critica: 5,
  });
}

export function convertManualControls(value: unknown): {
  score: number;
  isDefault: boolean;
} {
  return convertBoolean(value, 2, 5);
}

/** Converte o primeiro número do texto; aceita separador de milhar pt-BR. */
function parseFirstNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;

  const match = value.match(/\d+(?:[.,]\d+)*/);
  if (!match) return null;

  const raw = match[0];
  let normalized: string;

  if (raw.includes(",")) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(raw)) {
    normalized = raw.replace(/\./g, "");
  } else {
    normalized = raw;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Extrai ano/mês/dia de um `Date` ou de uma string ISO/`yyyy-mm-dd`. */
function parseDateParts(value: unknown): DateParts | null {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return { year: value.getFullYear(), month: value.getMonth() + 1, day: value.getDate() };
  }

  if (typeof value !== "string") return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const utc = new Date(Date.UTC(year, month - 1, day));

  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== day
  ) {
    return null;
  }

  return { year, month, day };
}

function utcDayNumber(parts: DateParts): number {
  return Math.floor(Date.UTC(parts.year, parts.month - 1, parts.day) / MS_PER_DAY);
}

/** Prazo desejado: vencido ou ≤7 dias = 5; ≤30 = 4; ≤90 = 3; ≤180 = 2; >180 = 1. */
export function convertDeadline(
  value: unknown,
  today: string | Date,
): { score: number; isDefault: boolean } {
  const deadline = parseDateParts(value);
  const current = parseDateParts(today);
  if (!deadline || !current) return DEFAULT_CONVERSION;

  const days = utcDayNumber(deadline) - utcDayNumber(current);

  if (days <= 7) return { score: 5, isDefault: false };
  if (days <= 30) return { score: 4, isDefault: false };
  if (days <= 90) return { score: 3, isDefault: false };
  if (days <= 180) return { score: 2, isDefault: false };
  return { score: 1, isDefault: false };
}

export function convertFrequency(value: unknown): { score: number; isDefault: boolean } {
  return lookupScore(value, {
    diaria: 5,
    diario: 5,
    diariamente: 5,
    semanal: 4,
    semanalmente: 4,
    "por demanda": 3,
    "sob demanda": 3,
    mensal: 2,
    mensalmente: 2,
  });
}

/** Volume aproximado: ≤10 = 1; ≤100 = 2; ≤500 = 3; ≤1.000 = 4; >1.000 = 5. */
export function convertVolume(value: unknown): { score: number; isDefault: boolean } {
  const volume = parseFirstNumber(value);
  if (volume === null) return DEFAULT_CONVERSION;

  if (volume <= 10) return { score: 1, isDefault: false };
  if (volume <= 100) return { score: 2, isDefault: false };
  if (volume <= 500) return { score: 3, isDefault: false };
  if (volume <= 1_000) return { score: 4, isDefault: false };
  return { score: 5, isDefault: false };
}

/** Pessoas envolvidas: 1 = 1; 2–5 = 2; 6–10 = 3; 11–20 = 4; >20 = 5. */
export function convertPeople(value: unknown): { score: number; isDefault: boolean } {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    return DEFAULT_CONVERSION;
  }

  if (value === 1) return { score: 1, isDefault: false };
  if (value <= 5) return { score: 2, isDefault: false };
  if (value <= 10) return { score: 3, isDefault: false };
  if (value <= 20) return { score: 4, isDefault: false };
  return { score: 5, isDefault: false };
}

/** Esforço mensal: <10h = 1; 10–40h = 2; 41–80h = 3; 81–160h = 4; >160h = 5. */
export function convertEffort(value: unknown): { score: number; isDefault: boolean } {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return DEFAULT_CONVERSION;
  }

  if (value < 10) return { score: 1, isDefault: false };
  if (value <= 40) return { score: 2, isDefault: false };
  if (value <= 80) return { score: 3, isDefault: false };
  if (value <= 160) return { score: 4, isDefault: false };
  return { score: 5, isDefault: false };
}

/** Converte duração livre ("15 minutos", "2h", "1 dia") para minutos. */
function parseDurationMinutes(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string") return null;

  const text = value.trim().toLowerCase();
  const amount = parseFirstNumber(text);
  if (amount === null) return null;

  if (/\bdias?\b/.test(text)) return amount * 1_440;
  if (/hora|h\b/.test(text)) return amount * 60;
  if (/min/.test(text)) return amount;
  return null;
}

/** Duração média: ≤15min = 1; ≤60 = 2; ≤240 = 3; ≤480 = 4; >480 = 5. */
export function convertDuration(value: unknown): { score: number; isDefault: boolean } {
  const minutes = parseDurationMinutes(value);
  if (minutes === null) return DEFAULT_CONVERSION;

  if (minutes <= 15) return { score: 1, isDefault: false };
  if (minutes <= 60) return { score: 2, isDefault: false };
  if (minutes <= 240) return { score: 3, isDefault: false };
  if (minutes <= 480) return { score: 4, isDefault: false };
  return { score: 5, isDefault: false };
}

/** Depender de outras áreas amplia o impacto; não depender reduz. */
export function convertDependsOnOtherAreas(value: unknown): {
  score: number;
  isDefault: boolean;
} {
  return convertBoolean(value, 5, 1);
}

/** Tipo de solicitação: Melhoria=4; Automação=3; Manutenção=2; desconhecido=3. */
export function convertRequestType(value: unknown): { score: number; isDefault: boolean } {
  return lookupScore(value, {
    melhoria: 4,
    automacao: 3,
    manutencao: 2,
  });
}

function neutralSignal(field: string, weight: number): SignalRule {
  return { field, weight, evaluate: () => DEFAULT_CONVERSION };
}

/**
 * Tabela v1: cada Critério tem um Sinal principal (peso 10) e um secundário
 * (peso 5). Os Sinais de texto ainda não são avaliados em B1 (#323).
 */
const CRITERIA_RULES: Record<string, readonly [SignalRule, SignalRule]> = {
  impacto_operacional: [
    {
      field: "operationalImpact",
      weight: 10,
      evaluate: (signals) => convertImpact(signals.operationalImpact),
    },
    {
      field: "perceivedCriticality",
      weight: 5,
      evaluate: (signals) => convertImpact(signals.perceivedCriticality),
    },
  ],
  risco_operacional: [
    {
      field: "hasManualControls",
      weight: 10,
      evaluate: (signals) => convertManualControls(signals.hasManualControls),
    },
    neutralSignal("mainRisks", 5),
  ],
  urgencia: [
    {
      field: "desiredDeadline",
      weight: 10,
      evaluate: (signals, today) => convertDeadline(signals.desiredDeadline, today),
    },
    {
      field: "executionFrequency",
      weight: 5,
      evaluate: (signals) => convertFrequency(signals.executionFrequency),
    },
  ],
  volumetria: [
    {
      field: "approximateVolume",
      weight: 10,
      evaluate: (signals) => convertVolume(signals.approximateVolume),
    },
    {
      field: "peopleInvolved",
      weight: 5,
      evaluate: (signals) => convertPeople(signals.peopleInvolved),
    },
  ],
  esforco_manual: [
    {
      field: "estimatedMonthlyEffort",
      weight: 10,
      evaluate: (signals) => convertEffort(signals.estimatedMonthlyEffort),
    },
    {
      field: "averageDuration",
      weight: 5,
      evaluate: (signals) => convertDuration(signals.averageDuration),
    },
  ],
  impacto_cliente: [
    neutralSignal("clientImpact", 10),
    {
      field: "operationalImpact",
      weight: 5,
      evaluate: (signals) => convertImpact(signals.operationalImpact),
    },
  ],
  prazo_regulatorio: [
    {
      field: "desiredDeadline",
      weight: 10,
      evaluate: (signals, today) => convertDeadline(signals.desiredDeadline, today),
    },
    neutralSignal("mainRisks", 5),
  ],
  areas_impactadas: [
    {
      field: "dependsOnOtherAreas",
      weight: 10,
      evaluate: (signals) => convertDependsOnOtherAreas(signals.dependsOnOtherAreas),
    },
    neutralSignal("otherAreasDetail", 5),
  ],
  alinhamento_estrategico: [
    neutralSignal("justification", 10),
    {
      field: "requestType",
      weight: 5,
      evaluate: (signals) => convertRequestType(signals.requestType),
    },
  ],
  complexidade_estimada: [
    neutralSignal("preliminaryComplexity", 10),
    neutralSignal("processSteps", 5),
  ],
};

/**
 * Justificativa fixa da v1. É gerada a partir da mesma tabela de regras
 * (`CRITERIA_RULES`), nunca digitada à mão, para não divergir do cálculo.
 * Cabe no limite de 1.000 caracteres do campo `justification` da avaliação
 * salva.
 */
export function buildJustification(): string {
  const partes = Object.entries(CRITERIA_RULES).map(([criterio, regras]) => {
    const sinais = regras.map(({ field, weight }) => `${field} (${weight})`).join(" + ");
    return `${criterio} = ${sinais}`;
  });
  return partes.join("; ");
}

/** Justificativa fixa da v1, gerada da tabela de regras acima. */
export const JUSTIFICATION = buildJustification();

export function hasSuggestionRule(criterionId: string): boolean {
  return Object.hasOwn(CRITERIA_RULES, criterionId);
}

function clampNote(note: number): number {
  return Math.min(MAX_NOTE, Math.max(MIN_NOTE, note));
}

function combineSources(sources: PrioritizationSuggestionSource[]): {
  note: number;
  isDefault: boolean;
} {
  const available = sources.filter((source) => !source.isDefault);

  if (available.length === 0) {
    return { note: DEFAULT_SCORE, isDefault: true };
  }

  const weighted = available.reduce((total, source) => total + source.score * source.weight, 0);
  const weights = available.reduce((total, source) => total + source.weight, 0);

  return { note: clampNote(Math.round(weighted / weights)), isDefault: false };
}

interface BuiltPrioritySuggestion {
  notes: Record<string, number>;
  justification: string;
  rulesVersion: string;
  criteria: PrioritizationSuggestedCriterion[];
}

/**
 * Monta as Notas de critério, os Sinais usados e a justificativa fixa.
 * O score e a classificação não são responsabilidade desta função pura.
 */
export function buildPrioritySuggestion(
  signals: PrioritySuggestionSignals,
  criteria: CriterionRow[],
  today: string,
): BuiltPrioritySuggestion {
  const notes: Record<string, number> = {};
  const suggestedCriteria: PrioritizationSuggestedCriterion[] = criteria.map((criterion) => {
    const entry = Object.entries(CRITERIA_RULES).find(([id]) => id === criterion.criterion_id);
    const rules = entry ? entry[1] : undefined;

    if (!rules) {
      throw new Error(`Regra de sugestão ausente para o critério "${criterion.criterion_id}".`);
    }

    const sources: PrioritizationSuggestionSource[] = rules.map((rule) => {
      const conversion = rule.evaluate(signals, today);
      return {
        field: rule.field,
        weight: rule.weight,
        score: conversion.score,
        isDefault: conversion.isDefault,
      };
    });
    const combined = combineSources(sources);

    notes[criterion.criterion_id] = combined.note;

    return {
      id: criterion.criterion_id,
      name: criterion.name,
      weight: criterion.weight,
      note: combined.note,
      isDefault: combined.isDefault,
      sources,
    };
  });

  return {
    notes,
    justification: JUSTIFICATION,
    rulesVersion: RULES_VERSION,
    criteria: suggestedCriteria,
  };
}
