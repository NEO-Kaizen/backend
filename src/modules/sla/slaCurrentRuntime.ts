import type { Knex } from "knex";
import {
  evaluateWithOperationalEngine,
  processCurrentBatch,
  type CurrentBatchIndicators,
  type CurrentEvaluation,
} from "./slaCurrentProducer.ts";
import type { CurrentValidityPolicy } from "./slaCurrentResult.ts";

export type CurrentProducerRun =
  | Readonly<{ estado: "produzido"; indicadores: CurrentBatchIndicators }>
  | Readonly<{ estado: "sobreposto" }>
  | Readonly<{ estado: "encerrado" }>;

export type CurrentProducerOptions = Readonly<{
  /** Relógio explícito; a decisão de reutilizar/expirar depende dele. */
  now: () => number;
  /** Agendador injetável para que o ciclo seja encerrado de forma determinística. */
  agendar: (espera: number, executar: () => Promise<void>) => () => void;
  intervalMs: number;
  limit: number;
  evaluate?: CurrentEvaluation;
  report?: (erro: unknown) => void;
  onBatch?: (indicadores: CurrentBatchIndicators) => void | Promise<void>;
  verificationIntervalMs?: number;
  failureBaseMs?: number;
  failureMaxMs?: number;
  validityPolicy?: CurrentValidityPolicy;
  /** Injeção reservada a testes de orquestração; o default é o lote real. */
  batch?: (entrada: {
    now: number;
    limit: number;
    evaluate: CurrentEvaluation;
    verificationIntervalMs?: number;
    failureBaseMs?: number;
    failureMaxMs?: number;
  }) => Promise<CurrentBatchIndicators>;
}>;

/**
 * Ciclo de vida do produtor do resultado corrente.
 *
 * Uma única autoridade operacional: enquanto esta instância estiver ativa, o
 * worker antigo é iniciado em modo de publicação, sem produzir avaliações. O
 * lote é idempotente e relê o banco a cada ciclo, então reiniciar o processo é
 * a própria recuperação: resultados válidos são reutilizados e os demais são
 * recompostos. A gravação concorrente continua protegida pelo contrato da
 * F02-A.
 */
export function startCurrentProducer(db: Knex, options: CurrentProducerOptions) {
  if (
    !Number.isSafeInteger(options.intervalMs) ||
    options.intervalMs <= 0 ||
    !Number.isSafeInteger(options.limit) ||
    options.limit <= 0
  )
    throw new Error("Configuração do produtor corrente inválida");

  const evaluate: CurrentEvaluation =
    options.evaluate ??
    ((entrada) => evaluateWithOperationalEngine(db, entrada, options.validityPolicy));
  const batch =
    options.batch ??
    ((entrada) =>
      processCurrentBatch(db, {
        ...entrada,
        ...(options.verificationIntervalMs === undefined
          ? {}
          : { verificationIntervalMs: options.verificationIntervalMs }),
        ...(options.failureBaseMs === undefined ? {} : { failureBaseMs: options.failureBaseMs }),
        ...(options.failureMaxMs === undefined ? {} : { failureMaxMs: options.failureMaxMs }),
      }));

  let encerrado = false;
  let cancelar: (() => void) | undefined;
  let emCurso: Promise<void> | undefined;

  function runOnce(): Promise<CurrentProducerRun> {
    if (encerrado) return Promise.resolve({ estado: "encerrado" });
    if (emCurso) return Promise.resolve({ estado: "sobreposto" });
    const execucao = (async (): Promise<CurrentProducerRun> => {
      const indicadores = await batch({ now: options.now(), limit: options.limit, evaluate });
      await options.onBatch?.(indicadores);
      return { estado: "produzido", indicadores };
    })();
    // O wrapper nunca rejeita: a falha é do ciclo agendado, que a reporta, e o
    // encerramento precisa esperar o trabalho em curso sem relançar o erro.
    emCurso = execucao.then(
      () => undefined,
      () => undefined,
    );
    void emCurso.finally(() => {
      emCurso = undefined;
    });
    return execucao;
  }

  function schedule(espera: number) {
    if (encerrado) return;
    cancelar = options.agendar(espera, async () => {
      if (encerrado) return;
      try {
        await runOnce();
      } catch (erro) {
        options.report?.(erro);
      } finally {
        if (!encerrado) schedule(options.intervalMs);
      }
    });
  }

  schedule(0);

  return {
    runOnce,
    isRunning: () => emCurso !== undefined,
    async close(): Promise<void> {
      if (encerrado) return;
      encerrado = true;
      cancelar?.();
      cancelar = undefined;
      await emCurso;
    },
  };
}

export type CurrentProducerRuntime = ReturnType<typeof startCurrentProducer>;
