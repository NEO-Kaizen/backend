import { isDeepStrictEqual } from "node:util";

export type CurrentResult = Readonly<{
  currentId: string;
  requestId: number;
  executionRef: string;
  cycleRef: string | null;
  policyVersionId: number | null;
  priorityId: number | null;
  stageKey: string | null;
  context: string | null;
  classification: string | null;
  knowledgeState: "determinado" | "ausente" | "insuficiente" | "divergente" | "parcial";
  publicavel: boolean;
  targetMs: number | null;
  consumedMs: number | null;
  balanceMs: number | null;
  percentual: number | null;
  corte: number;
  evaluatedAt: number;
  validUntil: number;
  witness: Readonly<Record<string, unknown>>;
  reasons: readonly unknown[];
  provenance: Readonly<Record<string, unknown>>;
}>;

export type CurrentCondition =
  | "valid-determined"
  | "valid-indeterminate"
  | "missing"
  | "expired"
  | "invalid";

export type CurrentLookup =
  | Readonly<{ condition: "missing" }>
  | Readonly<{
      condition: "expired" | "invalid";
      result: CurrentResult;
      changed: readonly string[];
    }>
  | Readonly<{
      condition: "valid-determined" | "valid-indeterminate";
      result: CurrentResult;
    }>;

/** Igualdade estrutural do testemunho; JSONB é comparado após leitura canônica. */
export function sameWitness(
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>,
): boolean {
  return isDeepStrictEqual(a, b);
}

/** Chaves de topo que divergiram, para diagnóstico sem expor valores internos. */
export function changedWitnessKeys(
  a: Readonly<Record<string, unknown>>,
  b: Readonly<Record<string, unknown>>,
): string[] {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].filter((k) => !isDeepStrictEqual(a[k], b[k])).sort();
}

/**
 * Condição pura do resultado: validade temporal e testemunho antes de
 * qualquer interpretação de conhecimento/publicação.
 */
export function evaluateCurrentCondition(input: {
  result: CurrentResult | undefined;
  now: number;
  witness: Readonly<Record<string, unknown>>;
}): CurrentCondition {
  const { result, now, witness } = input;
  if (!result) return "missing";
  if (!Number.isSafeInteger(now) || now <= 0) return "invalid";
  if (result.validUntil <= now) return "expired";
  if (!sameWitness(result.witness, witness)) return "invalid";
  if (result.knowledgeState !== "determinado" || !result.publicavel) return "valid-indeterminate";
  return "valid-determined";
}

/** Resultado pode ser reutilizado como atual somente nestas condições. */
export function isCurrentUsable(condition: CurrentCondition): boolean {
  return condition === "valid-determined" || condition === "valid-indeterminate";
}
