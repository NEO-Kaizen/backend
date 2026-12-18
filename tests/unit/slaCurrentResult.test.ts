import { expect, it } from "vitest";
import {
  changedWitnessKeys,
  computeCurrentValidUntil,
  evaluateCurrentCondition,
  isCurrentUsable,
  sameWitness,
  type CurrentResult,
} from "../../src/modules/sla/slaCurrentResult.ts";

const result = (over: Partial<CurrentResult> = {}): CurrentResult => ({
  currentId: "c",
  requestId: 1,
  executionRef: "e",
  cycleRef: "c1",
  policyVersionId: 7,
  priorityId: 1,
  stageKey: "triage",
  context: null,
  classification: "em-curso",
  knowledgeState: "determinado",
  publicavel: true,
  targetMs: 100,
  consumedMs: 10,
  balanceMs: 90,
  percentual: 10,
  corte: 100,
  evaluatedAt: 100,
  validUntil: 200,
  witness: { request: { statusId: 1 } },
  reasons: [],
  provenance: {},
  ...over,
});

it("distingue ausente, expirado, inválido, indeterminado e determinado", () => {
  const witness = { request: { statusId: 1 } };
  expect(evaluateCurrentCondition({ result: undefined, now: 150, witness })).toBe("missing");
  expect(evaluateCurrentCondition({ result: result({ validUntil: 150 }), now: 150, witness })).toBe(
    "expired",
  );
  expect(
    evaluateCurrentCondition({
      result: result(),
      now: 150,
      witness: { request: { statusId: 2 } },
    }),
  ).toBe("invalid");
  expect(
    evaluateCurrentCondition({
      result: result({ knowledgeState: "insuficiente", publicavel: false }),
      now: 150,
      witness,
    }),
  ).toBe("valid-indeterminate");
  expect(evaluateCurrentCondition({ result: result(), now: 150, witness })).toBe(
    "valid-determined",
  );
});

it("compara testemunhos e identifica chaves divergentes sem expor valores", () => {
  expect(sameWitness({ a: 1, b: { c: 2 } }, { b: { c: 2 }, a: 1 })).toBe(true);
  expect(sameWitness({ a: 1 }, { a: 2 })).toBe(false);
  expect(changedWitnessKeys({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 })).toEqual(["b", "c"]);
});

it("somente resultado válido, determinado ou indeterminado, é consumível", () => {
  expect(isCurrentUsable("valid-determined")).toBe(true);
  expect(isCurrentUsable("valid-indeterminate")).toBe(true);
  expect(isCurrentUsable("expired")).toBe(false);
  expect(isCurrentUsable("invalid")).toBe(false);
  expect(isCurrentUsable("missing")).toBe(false);
});

it("limita a validade pelo TTL e pela próxima mudança temporal conhecida", () => {
  const policy = { baseTtlMs: 60_000, indeterminateTtlMs: 120_000 };
  expect(computeCurrentValidUntil({ now: 1000, knowledgeState: "determinado", policy })).toBe(
    61_000,
  );
  expect(
    computeCurrentValidUntil({
      now: 1000,
      knowledgeState: "determinado",
      nextTemporalChange: 30_000,
      policy,
    }),
  ).toBe(30_000);
  expect(computeCurrentValidUntil({ now: 1000, knowledgeState: "insuficiente", policy })).toBe(
    121_000,
  );
  expect(() => computeCurrentValidUntil({ now: 0, knowledgeState: "determinado" })).toThrow();
});
