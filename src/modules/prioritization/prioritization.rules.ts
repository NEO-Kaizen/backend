import type { CriterionRow, PrioritySuggestionSignals } from "../../shared/types/prioritization.ts";
import type {
  PrioritizationSuggestedCriterion,
  PrioritizationSuggestionSource,
  SignalField,
  SuggestionNote,
} from "../DTOs/prioritization/PrioritizationResponse.dto.ts";

/**
 * Regras determinísticas v1 da Sugestão de prioridade (RF30 / issue #322).
 *
 * Este módulo é puro: não conhece HTTP, banco nem relógio. A data corrente é
 * injetada em `buildPrioritySuggestion` para que prazos sejam testáveis.
 *
 * B2 (#323) avalia os Sinais de texto por listas fechadas de palavras e
 * contagem de itens, completando os Sinais estruturados do B1.
 */

export const RULES_VERSION = "rules-v1";

const DEFAULT_SCORE: SuggestionNote = 3;
const DEFAULT_CONVERSION: SignalConversion = {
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

/** Resultado de conversão de um Sinal: nota 1–5 e se veio de default. */
export interface SignalConversion {
  score: SuggestionNote;
  isDefault: boolean;
}

interface SignalRule {
  field: SignalField;
  weight: number;
  evaluate: (signals: PrioritySuggestionSignals, today: string) => SignalConversion;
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
  whenTrue: SuggestionNote,
  whenFalse: SuggestionNote,
): SignalConversion {
  if (value === true) return { score: whenTrue, isDefault: false };
  if (value === false) return { score: whenFalse, isDefault: false };
  return DEFAULT_CONVERSION;
}

/** Lookup de lista fechada de palavras, normalizando acentos e caixa. */
function lookupScore(value: unknown, map: Record<string, SuggestionNote>): SignalConversion {
  const score = map[normalizeText(value)];
  return score === undefined ? DEFAULT_CONVERSION : { score, isDefault: false };
}

/**
 * Converte por faixas (cascata `if (value <= n)`). Usado por volume, pessoas,
 * esforço, duração e prazo — evita repetir a mesma forma cinco vezes.
 */
function rangeConversion(
  value: number | null,
  bands: Array<{ max: number; score: SuggestionNote }>,
): SignalConversion {
  if (value === null) return DEFAULT_CONVERSION;
  for (const { max, score } of bands) {
    if (value <= max) return { score, isDefault: false };
  }
  return { score: bands.at(-1)?.score ?? DEFAULT_SCORE, isDefault: false };
}

export function convertImpact(value: unknown): SignalConversion {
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

export function convertManualControls(value: unknown): SignalConversion {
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
export function convertDeadline(value: unknown, today: string | Date): SignalConversion {
  const deadline = parseDateParts(value);
  const current = parseDateParts(today);
  if (!deadline || !current) return DEFAULT_CONVERSION;

  const days = utcDayNumber(deadline) - utcDayNumber(current);

  return rangeConversion(days, [
    { max: 7, score: 5 },
    { max: 30, score: 4 },
    { max: 90, score: 3 },
    { max: 180, score: 2 },
    { max: Infinity, score: 1 },
  ]);
}

export function convertFrequency(value: unknown): SignalConversion {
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
export function convertVolume(value: unknown): SignalConversion {
  const volume = parseFirstNumber(value);
  return rangeConversion(volume, [
    { max: 10, score: 1 },
    { max: 100, score: 2 },
    { max: 500, score: 3 },
    { max: 1_000, score: 4 },
    { max: Infinity, score: 5 },
  ]);
}

/** Pessoas envolvidas: 1 = 1; 2–5 = 2; 6–10 = 3; 11–20 = 4; >20 = 5. */
export function convertPeople(value: unknown): SignalConversion {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    return DEFAULT_CONVERSION;
  }
  return rangeConversion(value, [
    { max: 1, score: 1 },
    { max: 5, score: 2 },
    { max: 10, score: 3 },
    { max: 20, score: 4 },
    { max: Infinity, score: 5 },
  ]);
}

/** Esforço mensal: <10h = 1; 10–40h = 2; 41–80h = 3; 81–160h = 4; >160h = 5. */
export function convertEffort(value: unknown): SignalConversion {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return DEFAULT_CONVERSION;
  }
  if (value < 10) return { score: 1, isDefault: false };
  return rangeConversion(value, [
    { max: 40, score: 2 },
    { max: 80, score: 3 },
    { max: 160, score: 4 },
    { max: Infinity, score: 5 },
  ]);
}

/** Converte duração livre ("15 minutos", "2h", "1 dia", "1h30min") para minutos. */
function parseDurationMinutes(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== "string") return null;

  const text = value.trim().toLowerCase();
  let totalMinutes = 0;
  let matched = false;

  // Aceita múltiplos pares número+unidade: "1h30min" → 60 + 30 = 90
  const unitRegex = /(\d+(?:[.,]\d+)?)\s*(dias?|horas?|h|minutos?|min)/g;
  for (const match of text.matchAll(unitRegex)) {
    matched = true;
    const amountGroup = match[1];
    const unitGroup = match[2];
    if (!amountGroup || !unitGroup) continue;
    const amount = Number(amountGroup.replace(",", "."));
    const unit = unitGroup;
    if (/^dias?$/.test(unit)) totalMinutes += amount * 1_440;
    else if (/^horas?|^h\b$/.test(unit)) totalMinutes += amount * 60;
    else if (/^minutos?|^min\b$/.test(unit)) totalMinutes += amount;
  }

  if (!matched) {
    const amount = parseFirstNumber(text);
    if (amount === null) return null;
    if (/\bdias?\b/.test(text)) return amount * 1_440;
    if (/hora|h\b/.test(text)) return amount * 60;
    if (/min/.test(text)) return amount;
    return null;
  }

  return totalMinutes;
}

/** Duração média: ≤15min = 1; ≤60 = 2; ≤240 = 3; ≤480 = 4; >480 = 5. */
export function convertDuration(value: unknown): SignalConversion {
  const minutes = parseDurationMinutes(value);
  return rangeConversion(minutes, [
    { max: 15, score: 1 },
    { max: 60, score: 2 },
    { max: 240, score: 3 },
    { max: 480, score: 4 },
    { max: Infinity, score: 5 },
  ]);
}

/** Depender de outras áreas amplia o impacto; não depender reduz. */
export function convertDependsOnOtherAreas(value: unknown): SignalConversion {
  return convertBoolean(value, 5, 1);
}

/** Tipo de solicitação: Melhoria=4; Automação=3; Manutenção=2; desconhecido=3. */
export function convertRequestType(value: unknown): SignalConversion {
  return lookupScore(value, {
    melhoria: 4,
    automacao: 3,
    manutencao: 2,
  });
}

/** Listas fechadas de grupos de palavras para os Sinais de texto (v1). */
const RISK_GROUPS: RegExp[] = [
  /\b(erro|falha|interrupcao|indisponibilidade|operacional)\b/,
  /\b(seguranca|vazamento|invasao|ciber|ataque)\b/,
  /\b(prejuizo|perda|custo|multa|financeiro)\b/,
  /\b(processo|acao|judicial|responsabilidade|juridico)\b/,
];

const REGULATORY_GROUPS: RegExp[] = [
  /\blgpd\b/,
  /\bcompliance\b/,
  /\bregulatori[oa]s?\b/,
  /\bregulament/,
  /\bauditori/,
  /\bnorm(?:a|as|ativa|ativo|ativas|ativos)\b/,
];

const CLIENT_GROUPS: RegExp[] = [
  /\b(colaborador|funcionario|interno|equipe|time)\b/,
  /\b(cliente|consumidor|externo|usuario)\b/,
  /\b(reputacao|marca|imagem)\b/,
  /\b(receita|venda|faturamento|lucro)\b/,
  /\b(sla|atendimento|suporte|disponibilidade)\b/,
];

const STRATEGIC_GROUPS: RegExp[] = [
  /\b(inov|novo|nova|novidade|criar|criac|desenvolv|implant)/,
  /\b(digital|automacao|sistema|plataforma|tecnologia)\b/,
  /\b(competitiv|mercado|vantagem|diferencial|lider)/,
  /\b(expansao|crescer|crescimento|escalar)\b/,
  /\b(reduzir|economia|custo|despesa|otimiza)/,
];

/**
 * Conversão genérica de Sinal de texto.
 *
 * Texto vazio → Nota padrão 3 com `isDefault: true` (sem evidência).
 * Texto não vazio → parte da Nota 3 e sobe 1 ponto por grupo distinto da lista
 * fechada, limitado a 5, com `isDefault: false` (há evidência, mesmo que sem
 * grupo reconhecido).
 */
function convertTextGroups(value: unknown, groups: RegExp[]): SignalConversion {
  const text = normalizeText(value);
  if (!text) return DEFAULT_CONVERSION;
  let distinct = 0;
  for (const group of groups) {
    if (group.test(text)) distinct += 1;
  }
  return { score: clampNote(3 + distinct), isDefault: false };
}

/**
 * Abreviações em que o ponto não separa itens ("Sr. Silva" é um item só).
 * O texto já passou por `normalizeText` (caixa baixa, sem acentos).
 */
const DOT_ABBREVIATIONS = new Set(["sr", "sra", "dr", "dra", "prof", "profa", "etc", "obs"]);

/**
 * O ponto só separa itens quando lista de fato: entre letras ("Excel.SAP"),
 * após número seguido de espaço (etapa numerada "1. coletar") ou após palavra
 * seguida de espaço ("Excel. SAP"). Não separa decimais/versões ("v1.2") nem
 * abreviações conhecidas ("Sr. Silva").
 */
function isItemSeparatorDot(text: string, index: number): boolean {
  const previous = text[index - 1];
  const next = text[index + 1];
  if (previous === undefined) return false;
  if (/\d/.test(previous)) return next !== undefined && !/\d/.test(next);
  if (!/[a-z]/.test(previous)) return false;
  if (next !== undefined && /[a-z]/.test(next)) return true;
  if (next !== undefined && /\s/.test(next)) {
    const word = /([a-z]+)$/.exec(text.slice(0, index))?.[1];
    return word === undefined || !DOT_ABBREVIATIONS.has(word);
  }
  return false;
}

/** Separa itens por vírgula, ponto e vírgula, nova linha, bullet, travessão ou ponto de lista. */
function splitCountItems(text: string): string[] {
  const items: string[] = [];
  let current = "";
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";
    if (/[,;\n\r\u2022\-–—]/.test(char) || (char === "." && isItemSeparatorDot(text, index))) {
      items.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  items.push(current);
  return items;
}

/** Conta itens distintos separados por vírgula, ponto, nova linha ou bullet. */
function countDistinctItems(value: unknown): number {
  const text = normalizeText(value);
  if (!text) return 0;
  const items = splitCountItems(text)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
  return new Set(items).size;
}

/**
 * Conversão de Sinal de texto que conta itens (`otherAreasDetail`,
 * `processSteps`, `systemsUsed`). Vazio → padrão 3; 1 item → 4; 2+ → 5.
 */
function convertCountSignal(value: unknown): SignalConversion {
  const text = normalizeText(value);
  if (!text) return DEFAULT_CONVERSION;
  const count = countDistinctItems(text);
  if (count === 0) return { score: 3, isDefault: false };
  return { score: clampNote(3 + Math.min(count, 2)), isDefault: false };
}

export function convertMainRisks(value: unknown): SignalConversion {
  return convertTextGroups(value, RISK_GROUPS);
}

export function convertRegulatoryRisks(value: unknown): SignalConversion {
  return convertTextGroups(value, REGULATORY_GROUPS);
}

export function convertClientImpact(value: unknown): SignalConversion {
  return convertTextGroups(value, CLIENT_GROUPS);
}

export function convertJustification(value: unknown): SignalConversion {
  return convertTextGroups(value, STRATEGIC_GROUPS);
}

const COMPLEXITY_SCORES: Record<string, SuggestionNote> = {
  baixa: 1,
  media: 3,
  alta: 4,
  critica: 5,
};

/**
 * O rascunho é texto livre (até 4.000 caracteres), não um enum: vale o rótulo
 * de complexidade citado como palavra inteira ("alta complexidade", "muito
 * alta"). Se vários rótulos aparecerem, vale o maior; nenhum rótulo em texto
 * não vazio vira Nota 3 com evidência (`isDefault: false`).
 */
export function convertPreliminaryComplexity(value: unknown): SignalConversion {
  const text = normalizeText(value);
  if (!text) return DEFAULT_CONVERSION;
  const scores = text
    .split(/[^a-z0-9]+/)
    .map((token) => COMPLEXITY_SCORES[token])
    .filter((score): score is SuggestionNote => score !== undefined);
  if (scores.length === 0) return { score: DEFAULT_SCORE, isDefault: false };
  return { score: clampNote(Math.max(...scores)), isDefault: false };
}

export function convertOtherAreasDetail(value: unknown): SignalConversion {
  return convertCountSignal(value);
}

export function convertProcessSteps(value: unknown): SignalConversion {
  return convertCountSignal(value);
}

export function convertSystemsUsed(value: unknown): SignalConversion {
  return convertCountSignal(value);
}

/**
 * Tabela v1: cada Critério tem um Sinal principal (peso 10) e um secundário
 * (peso 5). Os Sinais de texto são avaliados no B2 (issue #323) por listas
 * fechadas de palavras e contagem de itens.
 */
const CRITERIA_RULES: Record<string, readonly SignalRule[]> = {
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
    {
      field: "mainRisks",
      weight: 5,
      evaluate: (signals) => convertMainRisks(signals.mainRisks),
    },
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
    {
      field: "clientImpact",
      weight: 10,
      evaluate: (signals) => convertClientImpact(signals.clientImpact),
    },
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
    {
      field: "mainRisks",
      weight: 5,
      evaluate: (signals) => convertRegulatoryRisks(signals.mainRisks),
    },
  ],
  areas_impactadas: [
    {
      field: "dependsOnOtherAreas",
      weight: 10,
      evaluate: (signals) => convertDependsOnOtherAreas(signals.dependsOnOtherAreas),
    },
    {
      field: "otherAreasDetail",
      weight: 5,
      evaluate: (signals) => convertOtherAreasDetail(signals.otherAreasDetail),
    },
  ],
  alinhamento_estrategico: [
    {
      field: "justification",
      weight: 10,
      evaluate: (signals) => convertJustification(signals.justification),
    },
    {
      field: "requestType",
      weight: 5,
      evaluate: (signals) => convertRequestType(signals.requestType),
    },
  ],
  complexidade_estimada: [
    {
      field: "preliminaryComplexity",
      weight: 10,
      evaluate: (signals) => convertPreliminaryComplexity(signals.preliminaryComplexity),
    },
    {
      field: "processSteps",
      weight: 5,
      evaluate: (signals) => convertProcessSteps(signals.processSteps),
    },
    {
      field: "systemsUsed",
      weight: 5,
      evaluate: (signals) => convertSystemsUsed(signals.systemsUsed),
    },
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

function isSuggestionNote(value: number): value is SuggestionNote {
  return Number.isInteger(value) && value >= MIN_NOTE && value <= MAX_NOTE;
}

function clampNote(note: number): SuggestionNote {
  const clamped = Math.min(MAX_NOTE, Math.max(MIN_NOTE, note));
  if (!isSuggestionNote(clamped)) {
    throw new Error(`Nota fora do intervalo 1–5: ${clamped}`);
  }
  return clamped;
}

function combineSources(sources: PrioritizationSuggestionSource[]): {
  note: SuggestionNote;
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
