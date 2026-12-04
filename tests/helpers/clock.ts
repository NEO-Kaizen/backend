import { vi } from "vitest";

/**
 * Executa o caso com apenas `Date` congelado no instante informado. Timers
 * reais continuam funcionando (HTTP, SSE, AbortSignal), e o relógio é
 * restaurado mesmo quando o caso falha.
 */
export async function withFakeDate<T>(instant: Date, run: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(instant);

  try {
    return await run();
  } finally {
    vi.useRealTimers();
  }
}
