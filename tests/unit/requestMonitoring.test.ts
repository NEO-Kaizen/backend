import { describe, expect, it } from "vitest";
import {
  computeRequestMonitoring,
  queueSignal,
  isStoppedRequest,
  type RequestMonitoringInput,
} from "../../src/shared/requestMonitoring.ts";

const CREATED_AT = new Date("2026-12-08T10:00:00.000Z");

function input(overrides: Partial<RequestMonitoringInput> = {}): RequestMonitoringInput {
  return {
    createdAt: CREATED_AT,
    lastActivityAt: CREATED_AT,
    isOpen: true,
    inactivityThresholdMs: 60_000,
    now: new Date(CREATED_AT.getTime() + 30_000),
    ...overrides,
  };
}

describe("requestMonitoring — idade, inatividade e limite", () => {
  it("calcula idade desde a abertura original e inatividade desde a última movimentação", () => {
    const lastActivityAt = new Date(CREATED_AT.getTime() + 10_000);
    const result = computeRequestMonitoring(
      input({
        lastActivityAt,
        now: new Date(CREATED_AT.getTime() + 45_000),
      }),
    );

    expect(result).toEqual({
      lastActivityAt: lastActivityAt.toISOString(),
      ageMilliseconds: 45_000,
      idleMilliseconds: 35_000,
      isStopped: false,
      requiresAttention: false,
    });
  });

  it("sem movimentação própria, a última movimentação é a abertura", () => {
    const result = computeRequestMonitoring(input({ now: new Date(CREATED_AT.getTime() + 5_000) }));

    expect(result.lastActivityAt).toBe(CREATED_AT.toISOString());
    expect(result.ageMilliseconds).toBe(5_000);
    expect(result.idleMilliseconds).toBe(5_000);
  });

  it("tempo corrido em que idade e inatividade podem ser zero", () => {
    const result = computeRequestMonitoring(input({ now: CREATED_AT }));

    expect(result.ageMilliseconds).toBe(0);
    expect(result.idleMilliseconds).toBe(0);
    expect(result.isStopped).toBe(false);
    expect(result.requiresAttention).toBe(false);
  });

  it("no limite exato de inatividade a solicitação ainda não está parada", () => {
    const result = computeRequestMonitoring(
      input({ now: new Date(CREATED_AT.getTime() + 60_000), inactivityThresholdMs: 60_000 }),
    );

    expect(result.idleMilliseconds).toBe(60_000);
    expect(result.isStopped).toBe(false);
    expect(result.requiresAttention).toBe(false);
  });

  it("solicitação parada quando inatividade ultrapassa estritamente o limite", () => {
    const result = computeRequestMonitoring(
      input({ now: new Date(CREATED_AT.getTime() + 60_001), inactivityThresholdMs: 60_000 }),
    );

    expect(result.idleMilliseconds).toBe(60_001);
    expect(result.isStopped).toBe(true);
    expect(result.requiresAttention).toBe(true);
  });

  it("somente solicitação aberta pode estar parada", () => {
    expect(
      isStoppedRequest({ isOpen: false, idleMilliseconds: 120_000, inactivityThresholdMs: 60_000 }),
    ).toBe(false);

    const closed = computeRequestMonitoring(
      input({ isOpen: false, now: new Date(CREATED_AT.getTime() + 120_000) }),
    );
    expect(closed.idleMilliseconds).toBe(120_000);
    expect(closed.isStopped).toBe(false);
    expect(closed.requiresAttention).toBe(false);
  });
});

describe("requestMonitoring — nova movimentação, reabertura e limite configurado", () => {
  it("nova movimentação reinicia inatividade sem reiniciar a idade", () => {
    const lastActivityAt = new Date(CREATED_AT.getTime() + 120_000);
    const result = computeRequestMonitoring(
      input({
        lastActivityAt,
        inactivityThresholdMs: 60_000,
        now: new Date(CREATED_AT.getTime() + 125_000),
      }),
    );

    expect(result.ageMilliseconds).toBe(125_000);
    expect(result.idleMilliseconds).toBe(5_000);
    expect(result.isStopped).toBe(false);
  });

  it("encerramento e reabertura: idade original permanece; inatividade conta da reabertura; encerrada não é parada", () => {
    const reopenedAt = new Date(CREATED_AT.getTime() + 600_000);
    const now = new Date(reopenedAt.getTime() + 30_000);

    const closed = computeRequestMonitoring(
      input({ isOpen: false, lastActivityAt: reopenedAt, now }),
    );
    expect(closed.isStopped).toBe(false);

    const reopened = computeRequestMonitoring(
      input({ isOpen: true, lastActivityAt: reopenedAt, now, inactivityThresholdMs: 60_000 }),
    );

    expect(reopened.ageMilliseconds).toBe(630_000);
    expect(reopened.idleMilliseconds).toBe(30_000);
    expect(reopened.isStopped).toBe(false);
  });

  it("alteração do limite configurado reclassifica a mesma inatividade", () => {
    const current = input({ now: new Date(CREATED_AT.getTime() + 120_000) });

    expect(computeRequestMonitoring({ ...current, inactivityThresholdMs: 180_000 }).isStopped).toBe(
      false,
    );
    expect(computeRequestMonitoring({ ...current, inactivityThresholdMs: 120_000 }).isStopped).toBe(
      false,
    );
    expect(computeRequestMonitoring({ ...current, inactivityThresholdMs: 119_999 }).isStopped).toBe(
      true,
    );
  });
});

it.each([true, false, undefined])(
  "mantém a conclusão oficial %s independente da parada",
  (overdue) => {
    for (const stopped of [true, false]) {
      const signal = queueSignal(input({ inactivityThresholdMs: stopped ? 1 : 60000 }), 7, overdue);
      expect(signal).toMatchObject({
        entryOrder: 7,
        isSlaOverdue: overdue ?? null,
        isStopped: stopped,
        requiresAttention: stopped || overdue === true,
      });
    }
  },
);
