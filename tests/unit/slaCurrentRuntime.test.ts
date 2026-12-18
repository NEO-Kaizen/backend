import { expect, it } from "vitest";
import type { Knex } from "knex";
import { startCurrentProducer } from "../../src/modules/sla/slaCurrentRuntime.ts";

function agendador() {
  let agora = 0;
  const tarefas = new Map<() => Promise<void>, number>();
  return {
    agora: () => agora,
    agendar: (espera: number, executar: () => Promise<void>) => {
      tarefas.set(executar, agora + espera);
      return () => tarefas.delete(executar);
    },
    proxima: () => {
      const [executar, instante] = [...tarefas].sort((a, b) => a[1] - b[1])[0] ?? [];
      if (!executar || instante === undefined) throw new Error("Sem tarefa agendada");
      tarefas.delete(executar);
      agora = instante;
      return executar;
    },
    tamanho: () => tarefas.size,
  };
}

function adiado() {
  let resolver!: (valor: {
    checked: number;
    reused: number;
    produced: number;
    rejected: number;
    failed: number;
  }) => void;
  let rejeitar!: (erro: unknown) => void;
  const promessa = new Promise<{
    checked: number;
    reused: number;
    produced: number;
    rejected: number;
    failed: number;
  }>((resolve, reject) => {
    resolver = resolve;
    rejeitar = reject;
  });
  return { promessa, resolver, rejeitar };
}

const indicadores = { checked: 1, reused: 1, produced: 0, rejected: 0, failed: 0 };

it("impede sobreposição e agenda o ciclo seguinte", async () => {
  const relogio = agendador();
  const lote = adiado();
  const runtime = startCurrentProducer({} as Knex, {
    now: relogio.agora,
    agendar: relogio.agendar,
    intervalMs: 1000,
    limit: 1,
    batch: () => lote.promessa,
  });
  const primeira = relogio.proxima();
  const execucao = primeira();
  expect(await runtime.runOnce()).toEqual({ estado: "sobreposto" });
  lote.resolver(indicadores);
  await execucao;
  expect(relogio.tamanho()).toBe(1);
  await runtime.close();
});

it("encerra cancelando o agendamento e aguardando o lote em curso", async () => {
  const relogio = agendador();
  const lote = adiado();
  const runtime = startCurrentProducer({} as Knex, {
    now: relogio.agora,
    agendar: relogio.agendar,
    intervalMs: 1000,
    limit: 1,
    batch: () => lote.promessa,
  });
  const execucao = relogio.proxima()();
  const encerramento = runtime.close();
  expect(relogio.tamanho()).toBe(0);
  lote.resolver(indicadores);
  await execucao;
  await encerramento;
  expect(await runtime.runOnce()).toEqual({ estado: "encerrado" });
});

it("reporta a falha do lote e mantém o ciclo agendado", async () => {
  const relogio = agendador();
  const erros: unknown[] = [];
  const lote = adiado();
  const runtime = startCurrentProducer({} as Knex, {
    now: relogio.agora,
    agendar: relogio.agendar,
    intervalMs: 1000,
    limit: 1,
    report: (erro) => erros.push(erro),
    batch: () => lote.promessa,
  });
  const execucao = relogio.proxima()();
  lote.rejeitar(new Error("falha de teste"));
  await execucao;
  expect(erros).toHaveLength(1);
  expect(relogio.tamanho()).toBe(1);
  await runtime.close();
});
