/**
 * Domínio puro da pausa de SLA (issue #264, RF14).
 *
 * A pausa é um intervalo `[startedAt, endedAt ?? now]`. O resumo abaixo une
 * intervalos sobrepostos antes de somar, para que duas pausas concorrentes no
 * mesmo instante não contem em dobro. Não há calendário nem horas úteis aqui:
 * `pausedMilliseconds` é tempo corrido; o motor oficial de SLA aplica a
 * política de calendário sobre os mesmos intervalos.
 */

export interface SlaPauseInterval {
  readonly startedAt: Date;
  readonly endedAt: Date | null;
}

export interface SlaPauseSummary {
  /** Soma dos intervalos efetivos, já unidos por sobreposição. */
  readonly pausedMilliseconds: number;
  /** Pausa aberta mais recente, ou `null` quando não há pausa em andamento. */
  readonly currentPause: SlaPauseInterval | null;
}

interface MillisecondsInterval {
  start: number;
  end: number;
}

function latestOpenPause(pauses: readonly SlaPauseInterval[]): SlaPauseInterval | null {
  let latest: SlaPauseInterval | null = null;

  for (const pause of pauses) {
    if (pause.endedAt !== null) continue;
    const startedAt = pause.startedAt.getTime();
    if (!Number.isFinite(startedAt)) continue;

    if (latest === null || startedAt >= latest.startedAt.getTime()) {
      latest = pause;
    }
  }

  return latest;
}

/**
 * Resolve os intervalos efetivos. `now` é injetado para manter a função
 * determinística; uma pausa que começa no futuro (relógio adiantado) conta
 * zero e não quebra a união.
 */
function effectiveIntervals(
  now: Date,
  pauses: readonly SlaPauseInterval[],
): MillisecondsInterval[] {
  const nowMillis = now.getTime();

  return pauses
    .map((pause) => {
      const start = pause.startedAt.getTime();
      const rawEnd = pause.endedAt === null ? nowMillis : pause.endedAt.getTime();

      if (!Number.isFinite(start) || !Number.isFinite(rawEnd)) {
        return null;
      }

      return { start, end: Math.max(start, rawEnd) };
    })
    .filter((interval): interval is MillisecondsInterval => interval !== null)
    .sort((left, right) => left.start - right.start);
}

function mergeIntervals(intervals: readonly MillisecondsInterval[]): MillisecondsInterval[] {
  const merged: MillisecondsInterval[] = [];

  for (const interval of intervals) {
    const last = merged.at(-1);

    if (last && interval.start <= last.end) {
      last.end = Math.max(last.end, interval.end);
      continue;
    }

    merged.push({ ...interval });
  }

  return merged;
}

/**
 * Resume as pausas de uma solicitação. Intervalos que se tocam ou se sobrepõem
 * são contados uma única vez.
 */
export function summarizePauses(now: Date, pauses: readonly SlaPauseInterval[]): SlaPauseSummary {
  const merged = mergeIntervals(effectiveIntervals(now, pauses));
  const pausedMilliseconds = merged.reduce(
    (total, interval) => total + (interval.end - interval.start),
    0,
  );

  return {
    pausedMilliseconds,
    currentPause: latestOpenPause(pauses),
  };
}
