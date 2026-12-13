import { describe, expect, it } from "vitest";
import { summarizePauses, type SlaPauseInterval } from "../../src/modules/sla/slaPause.ts";

const NOW = new Date("2026-12-04T12:00:00.000Z");

function interval(startedAt: string, endedAt: string | null): SlaPauseInterval {
  return { startedAt: new Date(startedAt), endedAt: endedAt === null ? null : new Date(endedAt) };
}

describe("summarizePauses", () => {
  it("devolve zero e nenhuma pausa para lista vazia", () => {
    expect(summarizePauses(NOW, [])).toEqual({
      pausedMilliseconds: 0,
      currentPause: null,
    });
  });

  it("soma uma pausa encerrada", () => {
    const paused = interval("2026-12-01T10:00:00.000Z", "2026-12-01T18:00:00.000Z");

    const summary = summarizePauses(NOW, [paused]);

    expect(summary.pausedMilliseconds).toBe(8 * 60 * 60 * 1000);
    expect(summary.currentPause).toBeNull();
  });

  it("conta a pausa aberta até o instante injetado", () => {
    const opened = interval("2026-12-04T11:00:00.000Z", null);

    const summary = summarizePauses(NOW, [opened]);

    expect(summary.pausedMilliseconds).toBe(60 * 60 * 1000);
    expect(summary.currentPause).toBe(opened);
  });

  it("une pausas sobrepostas e não cobra o tempo em dobro", () => {
    const first = interval("2026-12-01T10:00:00.000Z", "2026-12-01T14:00:00.000Z");
    const second = interval("2026-12-01T12:00:00.000Z", "2026-12-01T16:00:00.000Z");

    const summary = summarizePauses(NOW, [first, second]);

    expect(summary.pausedMilliseconds).toBe(6 * 60 * 60 * 1000);
  });

  it("une intervalos que apenas se tocam", () => {
    const first = interval("2026-12-01T10:00:00.000Z", "2026-12-01T12:00:00.000Z");
    const second = interval("2026-12-01T12:00:00.000Z", "2026-12-01T13:00:00.000Z");

    const summary = summarizePauses(NOW, [second, first]);

    expect(summary.pausedMilliseconds).toBe(3 * 60 * 60 * 1000);
  });

  it("mantém intervalos separados como soma independente", () => {
    const first = interval("2026-12-01T10:00:00.000Z", "2026-12-01T11:00:00.000Z");
    const second = interval("2026-12-02T10:00:00.000Z", "2026-12-02T13:00:00.000Z");

    const summary = summarizePauses(NOW, [first, second]);

    expect(summary.pausedMilliseconds).toBe(4 * 60 * 60 * 1000);
  });

  it("trata pausa que começa depois do instante injetado como zero", () => {
    const future = interval("2026-12-05T10:00:00.000Z", null);

    const summary = summarizePauses(NOW, [future]);

    expect(summary.pausedMilliseconds).toBe(0);
    expect(summary.currentPause).toBe(future);
  });

  it("devolve a pausa aberta mais recente quando há mais de uma", () => {
    const older = interval("2026-12-01T10:00:00.000Z", null);
    const newer = interval("2026-12-03T10:00:00.000Z", null);

    expect(summarizePauses(NOW, [older, newer]).currentPause).toBe(newer);
  });

  it("ignora datas inválidas na soma mas preserva a pausa aberta", () => {
    const invalid = interval("not-a-date", null);
    const valid = interval("2026-12-04T11:00:00.000Z", null);

    const summary = summarizePauses(NOW, [invalid, valid]);

    expect(summary.pausedMilliseconds).toBe(60 * 60 * 1000);
    expect(summary.currentPause).toBe(valid);
  });
});
