import { AsyncLocalStorage } from "node:async_hooks";
import type { Express } from "express";
import db from "../../database/conection.ts";
import type { Lease, Limites } from "../sla/slaEvaluationQueue.ts";
import type { EntradaOperacional } from "../sla/slaOperationalEvaluation.ts";
import {
  processarAtualizacoes,
  solicitarAtualizacoes,
  type Estrategias,
  type Item,
} from "../sla/slaEvaluationStrategies.ts";
import { coordenarTrabalho } from "../sla/engine/domain/coordinateEvaluationWork.ts";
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
  strategies: Estrategias;
  selection: SelectionSettings;
  limits: Limites;
  worker: string;
  // Recorte fornecido pela integração da visão, nunca inferido pela ordem em PER.
  pages?: (userId: number) => Item["selecao"]["pagina"];
  evidence: EvidenceSource;
  prepare: (lease: Lease, verified: Item) => Promise<EntradaOperacional>;
  yieldResources: (lease: Lease) => boolean;
  /**
   * Quando `false`, o runtime mantém somente observadores e publicação; não
   * enfileira nem avalia. A autoridade de produção passa a ser o produtor do
   * resultado corrente.
   */
  produce?: boolean;
  /** Fronteira interna consultada pela publicação. */
  publication?: "avaliacoes" | "correntes";
};

// Somente assinaturas vivas. Resultados, alterações e trabalho pertencem a PER/PUB/OPS.
export function connectQueueSla(app: Express, options: QueueSlaOptions) {
  const { clock, strategies, selection, evidence, intervalMs } = options;
  const bounds = coordenarTrabalho({
    parametros: { ...options.limits, agora: clock.agora() },
    trabalhos: [],
  });
  if (
    !bounds.ok ||
    !Number.isSafeInteger(options.limits.duracaoLeaseEmMs) ||
    options.limits.duracaoLeaseEmMs <= 0 ||
    ![selection.janelaDeConsolidacaoEmMs, selection.limiteDeEsperaEmMs].every(
      (x) => Number.isSafeInteger(x) && x >= 0,
    ) ||
    app.locals.queuePublication ||
    !options.worker.trim() ||
    !Number.isSafeInteger(intervalMs) ||
    intervalMs <= 0 ||
    intervalMs > 2147483647 ||
    !Number.isSafeInteger(selection.horizonteEmMs) ||
    selection.horizonteEmMs <= 0
  )
    throw new Error("Ligação RF01 inválida ou já instalada");
  const produce = options.produce ?? true;
  const publicationSource = options.publication ?? "avaliacoes";
  const observers = new Map<number, Publication>();
  const reads = new AsyncLocalStorage<Item[]>();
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
      strategies,
      async (trx, allowed, now) => {
        const candidates = await readCandidates(trx, now, evidence, selection, allowed);
        const demand = reads.getStore();
        if (demand) for (const candidate of candidates) demand.push(candidate);
        return candidates;
      },
      publicationSource,
    );
    const observer: Publication = {
      ...publication,
      async read(capture) {
        // Cada GET guarda só suas próprias candidaturas durante a leitura. A admissão
        // acontece após o commit de PUB e nunca espera o cálculo.
        const candidates: Item[] = [];
        const result = await reads.run(candidates, () => publication.read(capture));
        const missing = candidates.filter((i) => !result.has(i.solicitacao));
        // Um temporizador de PUB pode herdar o contexto assíncrono do GET.
        candidates.length = 0;
        if (produce && !closed && missing.length) {
          const pagina = options.pages?.(userId);
          await solicitarAtualizacoes(
            db,
            missing.map((i) => ({ ...i, selecao: { ...i.selecao, pagina }, impactoGlobal: true })),
            strategies,
          );
        }
        return result;
      },
    };
    observers.set(userId, observer);
    return observer;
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
  function load(scope?: ReadonlyMap<number, string>) {
    return db.transaction((trx) => readCandidates(trx, clock.agora(), evidence, selection, scope), {
      isolationLevel: "repeatable read",
      readOnly: true,
    });
  }
  async function dispatch(scope?: ReadonlyMap<number, string>) {
    if (closed) throw new Error("Ligação encerrada");
    // Sem produção, a única função do acionamento é revalidar a publicação.
    if (!produce) {
      if (scope) await refresh();
      return;
    }
    const candidates = await load(scope);
    if (closed) return;
    const admitted = await solicitarAtualizacoes(db, candidates, strategies);
    if (scope) await refresh();
    return admitted;
  }
  async function run() {
    if (!produce) {
      await refresh();
      return;
    }
    try {
      await dispatch();
    } catch (error) {
      options.report(error);
    }
    if (closed) return;
    // Uma revalidação por lease. Vincula o preparo ao mesmo corte verificado.
    const verified = new Map<string, Item>();
    const batch = await processarAtualizacoes(db, options.worker, options.limits, strategies, {
      ceder: (lease) => closed || options.yieldResources(lease),
      verificar: async (lease) => {
        const [candidate] = await load(new Map([[lease.requestId, lease.solicitacao]]));
        if (!candidate) throw new Error("Execução sem evidência atual");
        verified.set(lease.token, candidate);
        return candidate;
      },
      preparar: async (lease) => {
        const candidate = verified.get(lease.token);
        if (!candidate) throw new Error("Lease sem revalidação");
        return options.prepare(lease, candidate);
      },
    });
    for (const result of batch.resultados)
      if (result.status === "rejected") options.report(result.reason);
    return batch.indicadores;
  }
  let cancel: () => void;
  function schedule() {
    cancel = clock.agendar(intervalMs, async () => {
      if (closed) return;
      try {
        await run();
      } catch (error) {
        options.report(error);
      } finally {
        if (!closed) await refresh();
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
    changed: (requestId: number, protocol: string) => dispatch(new Map([[requestId, protocol]])),
    refresh,
    produce,
    publication: publicationSource,
    close() {
      closed = true;
      cancel();
      if (app.locals.queuePublication === watch) delete app.locals.queuePublication;
      for (const id of observers.keys()) release(id);
    },
  };
}
