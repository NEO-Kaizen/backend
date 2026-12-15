import { instante, type Operacao } from "../contracts/foundation.ts";
import type {
  EntradaCoordenacao,
  ResultadoCoordenacao,
  TrabalhoDeAvaliacao,
  TrabalhoSelecionado,
} from "../contracts/evaluationCoordination.ts";

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function trabalhoValido(x: unknown): x is TrabalhoDeAvaliacao {
  return (
    objeto(x) &&
    texto(x.identidade) &&
    texto(x.solicitacao) &&
    (x.ciclo === undefined || texto(x.ciclo)) &&
    (x.execucao === undefined || texto(x.execucao)) &&
    instante(x.prioridade) &&
    (x.prioridadeHerdada === undefined || instante(x.prioridadeHerdada)) &&
    typeof x.interativo === "boolean" &&
    instante(x.enfileiradoEm) &&
    instante(x.corteDasEvidencias) &&
    ["pendente", "em-execucao", "interrompido"].includes(x.estado as string) &&
    ["recuperacao", "transicao-prevista", "recalculo"].includes(x.modalidade as string) &&
    ["determinado", "ausente", "insuficiente", "divergente", "parcial"].includes(
      x.conhecimento as string,
    )
  );
}
const efetiva = (t: TrabalhoDeAvaliacao): number =>
  Math.max(t.prioridade, t.prioridadeHerdada ?? t.prioridade);

/**
 * Plano puro de coordenação: escolhe o próximo lote por prioridade herdada,
 * respeita concorrência, reserva interativa e espera máxima, deduplica trabalho
 * e impede que acontecimentos tardios sejam perdidos pela conclusão anterior.
 * Não executa, não persiste e não agenda.
 */
export function coordenarTrabalho(entrada: EntradaCoordenacao): Operacao<ResultadoCoordenacao> {
  if (
    !objeto(entrada) ||
    !objeto(entrada.parametros) ||
    !Array.isArray(entrada.trabalhos) ||
    (entrada.eventosTardios !== undefined && !Array.isArray(entrada.eventosTardios))
  ) {
    return { ok: false, motivo: "entrada de coordenação inválida" };
  }
  const p = entrada.parametros;
  if (
    !instante(p.agora) ||
    !instante(p.maxConcorrencia) ||
    p.maxConcorrencia <= 0 ||
    !instante(p.tamanhoDoLote) ||
    p.tamanhoDoLote <= 0 ||
    !instante(p.intervaloEntreLotesEmMs) ||
    p.intervaloEntreLotesEmMs < 0 ||
    !instante(p.esperaMaximaEmMs) ||
    p.esperaMaximaEmMs < 0 ||
    !instante(p.reservaInterativa) ||
    p.reservaInterativa < 0
  ) {
    return { ok: false, motivo: "parâmetros inválidos" };
  }
  for (const t of entrada.trabalhos) {
    if (!trabalhoValido(t)) return { ok: false, motivo: "trabalho inválido" };
  }
  for (const e of entrada.eventosTardios ?? []) {
    if (
      !objeto(e) ||
      !texto(e.identidade) ||
      !instante(e.ocorrencia) ||
      !instante(e.disponibilidade) ||
      !texto(e.solicitacao) ||
      (e.execucao !== undefined && !texto(e.execucao))
    ) {
      return { ok: false, motivo: "evento tardio inválido" };
    }
  }

  const limitacoes: string[] = [];
  const emExecucao = entrada.trabalhos.filter((t) => t.estado === "em-execucao");
  const identidadesEmExecucao = new Set(emExecucao.map((t) => t.identidade));
  const deduplicados: string[] = [];
  const pendentes = new Map<string, TrabalhoDeAvaliacao>();
  for (const t of entrada.trabalhos) {
    if (t.estado === "em-execucao") continue;
    if (identidadesEmExecucao.has(t.identidade)) {
      deduplicados.push(t.identidade);
      continue;
    }
    const anterior = pendentes.get(t.identidade);
    if (anterior) {
      deduplicados.push(t.identidade);
      continue;
    }
    pendentes.set(t.identidade, t);
  }

  // Acontecimentos tardios: ocorrência ou disponibilidade além do corte de evidências.
  const invalidados = new Set<string>();
  for (const e of entrada.eventosTardios ?? []) {
    for (const t of pendentes.values()) {
      if (t.solicitacao !== e.solicitacao) continue;
      if (t.execucao !== undefined && e.execucao !== undefined && t.execucao !== e.execucao)
        continue;
      if (e.ocorrencia > t.corteDasEvidencias || e.disponibilidade > t.corteDasEvidencias) {
        invalidados.add(t.identidade);
      }
    }
  }

  const recuperaveis = [...pendentes.values()]
    .filter((t) => t.estado === "interrompido")
    .map((t) => t.identidade);
  const vagas = p.maxConcorrencia - emExecucao.length;
  const disponiveis = [...pendentes.values()].filter((t) => !invalidados.has(t.identidade));
  const interativos = disponiveis.filter((t) => t.interativo);
  const outros = disponiveis.filter((t) => !t.interativo);
  const reservadas = Math.min(p.reservaInterativa, Math.max(0, vagas));
  const capacidadeNaoInterativa = Math.max(0, vagas - Math.min(interativos.length, reservadas));
  const ordem = (a: TrabalhoDeAvaliacao, b: TrabalhoDeAvaliacao) => {
    if (a.interativo !== b.interativo) return a.interativo ? -1 : 1;
    const ea = efetiva(a);
    const eb = efetiva(b);
    if (ea !== eb) return eb - ea;
    if (a.enfileiradoEm !== b.enfileiradoEm) return a.enfileiradoEm - b.enfileiradoEm;
    return a.identidade < b.identidade ? -1 : 1;
  };
  const ordenadosInterativos = [...interativos].sort(ordem);
  const ordenadosOutros = [...outros].sort((a, b) => {
    const esperaA = p.agora - a.enfileiradoEm >= p.esperaMaximaEmMs;
    const esperaB = p.agora - b.enfileiradoEm >= p.esperaMaximaEmMs;
    if (esperaA !== esperaB) return esperaA ? -1 : 1;
    return ordem(a, b);
  });
  const limiteInterativo = Math.min(
    ordenadosInterativos.length,
    Math.max(reservadas, Math.min(vagas, ordenadosInterativos.length)),
  );
  const escolhidos: TrabalhoSelecionado[] = [];
  const adicionar = (
    t: TrabalhoDeAvaliacao,
    motivo: TrabalhoSelecionado["motivo"],
    promovido: boolean,
  ) => {
    escolhidos.push({
      identidade: t.identidade,
      solicitacao: t.solicitacao,
      prioridadeEfetiva: efetiva(t),
      modalidade: t.modalidade,
      interativo: t.interativo,
      promovidoPorEspera: promovido,
      motivo,
    });
  };
  for (const t of ordenadosInterativos.slice(0, limiteInterativo))
    adicionar(t, "interativo", false);
  const restante = p.tamanhoDoLote - escolhidos.length;
  for (const t of ordenadosOutros.slice(0, Math.min(restante, capacidadeNaoInterativa))) {
    adicionar(
      t,
      t.estado === "interrompido"
        ? "recuperacao"
        : p.agora - t.enfileiradoEm >= p.esperaMaximaEmMs
          ? "prioridade"
          : "prioridade",
      p.agora - t.enfileiradoEm >= p.esperaMaximaEmMs,
    );
  }

  const selecionadosIds = new Set(escolhidos.map((x) => x.identidade));
  const adiados = [...pendentes.keys()].filter(
    (id) => !selecionadosIds.has(id) && !invalidados.has(id),
  );
  if (invalidados.size) limitacoes.push("trabalho-invalidado-exige-nova-avaliacao");
  if (interativos.length > limiteInterativo) limitacoes.push("interativos-excedem-a-reserva");
  if (adiados.some((id) => p.agora - pendentes.get(id)!.enfileiradoEm >= p.esperaMaximaEmMs)) {
    limitacoes.push("espera-maxima-excedida");
  }
  if (vagas <= 0) limitacoes.push("concorrencia-esgotada");
  const conhecimento =
    ordenadosOutros.some((t) => t.conhecimento === "divergente") ||
    escolhidos.some((x) => pendentes.get(x.identidade)?.conhecimento === "divergente")
      ? "divergente"
      : escolhidos.length === 0 && pendentes.size > 0
        ? "insuficiente"
        : "determinado";
  return {
    ok: true,
    valor: {
      selecionados: escolhidos,
      adiados: [...adiados].sort(),
      deduplicados: [...new Set(deduplicados)].sort(),
      invalidados: [...invalidados].sort(),
      recuperaveis: [...recuperaveis].sort(),
      protegidos: ordenadosInterativos.slice(0, limiteInterativo).map((t) => t.identidade),
      ...(escolhidos.length === 0
        ? {}
        : { proximoAcionamentoEm: p.agora + p.intervaloEntreLotesEmMs }),
      conhecimento,
      limitacoes: [...new Set(limitacoes)].sort(),
    },
  };
}
