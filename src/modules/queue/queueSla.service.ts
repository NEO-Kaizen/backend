import type { Express } from "express";
import { openQueuePublication } from "./queueMonitoring.repository.ts";
import {
  readCandidates,
  type EvidenceSource,
  type SelectionSettings,
} from "./queueSla.repository.ts";

type Publication = ReturnType<typeof openQueuePublication>;
type Clock = Parameters<typeof openQueuePublication>[1];
export type QueueSlaOptions = {
  clock: Pick<Clock, "agora" | "agendar">;
  notify: (userId: number, notice: Parameters<Clock["comunicar"]>[0]) => Promise<void>;
  report: (error: unknown) => void;
  intervalMs: number;
  selection: SelectionSettings;
  evidence: EvidenceSource;
};

/**
 * Mantém a borda de publicação da fila: observadores por usuário, sincronização
 * e comunicação. Não produz avaliações; o produtor corrente é a única
 * autoridade operacional.
 */
export function connectQueueSla(app: Express, options: QueueSlaOptions) {
  const { clock, selection, evidence, intervalMs } = options;
  if (
    app.locals.queuePublication ||
    !Number.isSafeInteger(intervalMs) ||
    intervalMs <= 0 ||
    intervalMs > 2147483647 ||
    !Number.isSafeInteger(selection.horizonteEmMs) ||
    selection.horizonteEmMs <= 0 ||
    ![selection.janelaDeConsolidacaoEmMs, selection.limiteDeEsperaEmMs].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    )
  )
    throw new Error("Ligação RF01 inválida ou já instalada");
  const observers = new Map<number, Publication>();
  let closed = false;
  function watch(userId: number): Publication {
    if (closed) throw new Error("Ligação encerrada");
    const current = observers.get(userId);
    if (current) return current;
    const publication = openQueuePublication(
      userId,
      {
        agora: clock.agora,
        agendar: clock.agendar,
        comunicar: (notice) => options.notify(userId, notice),
      },
      async (trx, allowed, now) =>
        readCandidates(trx, now, evidence, selection, allowed),
    );
    observers.set(userId, publication);
    return publication;
  }
  function release(userId: number) {
    observers.get(userId)?.close();
    observers.delete(userId);
  }
  async function refresh() {
    for (const observer of observers.values()) {
      try {
        await observer.refresh();
      } catch (error) {
        options.report(error);
      }
    }
  }
  let cancel: () => void;
  function schedule() {
    cancel = clock.agendar(intervalMs, async () => {
      if (closed) return;
      try {
        await refresh();
      } catch (error) {
        options.report(error);
      } finally {
        if (!closed) schedule();
      }
    });
  }
  schedule();
  app.locals.queuePublication = watch;
  return {
    release,
    resume: (userId: number) => watch(userId).resume(),
    confirm: (userId: number, receipt: string) => watch(userId).confirm(receipt),
    refresh,
    close() {
      closed = true;
      cancel();
      if (app.locals.queuePublication === watch) delete app.locals.queuePublication;
      for (const id of observers.keys()) release(id);
    },
  };
}

export type QueueSlaRuntime = ReturnType<typeof connectQueueSla>;
