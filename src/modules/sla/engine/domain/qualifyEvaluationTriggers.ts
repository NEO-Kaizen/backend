import { instante, type Operacao } from "../contracts/foundation.ts";
import type {
  Acionamento,
  EntradaAcionamento,
  EventoOperacional,
  MotivoDoAcionamento,
  ResultadoAcionamento,
} from "../contracts/evaluationTriggers.ts";

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
const MOTIVOS: readonly MotivoDoAcionamento[] = [
  "consumo",
  "meta",
  "classificacao",
  "identidade",
  "condicoes-temporais",
  "politica",
  "calendario",
  "fila",
];

function eventoValido(x: unknown): x is EventoOperacional {
  return (
    objeto(x) &&
    texto(x.identidade) &&
    texto(x.solicitacao) &&
    instante(x.instante) &&
    (x.execucao === undefined || texto(x.execucao)) &&
    (x.ciclo === undefined || texto(x.ciclo)) &&
    (x.disponivelEm === undefined || instante(x.disponivelEm)) &&
    (x.aplicavelEm === undefined || instante(x.aplicavelEm)) &&
    ["status", "prioridade", "pausa", "politica", "calendario", "metadado", "irrelevante"].includes(
      x.tipo as string,
    )
  );
}

const motivosDoEvento = (e: EventoOperacional): readonly MotivoDoAcionamento[] => {
  switch (e.tipo) {
    case "status":
      return ["consumo", "classificacao", "identidade"];
    case "prioridade":
      return ["meta", "fila"];
    case "pausa":
      return ["consumo", "condicoes-temporais"];
    case "politica":
      return ["meta", "politica"];
    case "calendario":
      return ["condicoes-temporais", "calendario"];
    case "metadado":
      return ["classificacao"];
    case "irrelevante":
      return [];
  }
};

/**
 * Transforma acontecimentos relevantes em acionamentos qualificados, reutilizando
 * a seleção de OPS-001. Deduplica o mesmo acontecimento, consolida acionamentos
 * de acontecimentos distintos preservando todos os fatos, e invalida previsões
 * atingidas por modificadores. Não cria fila, scheduler ou worker.
 */
export function qualificarAcionamentos(
  entrada: EntradaAcionamento,
): Operacao<ResultadoAcionamento> {
  if (
    !objeto(entrada) ||
    !objeto(entrada.parametros) ||
    !Array.isArray(entrada.eventos) ||
    !objeto(entrada.selecao) ||
    !Array.isArray(entrada.selecao.candidaturas) ||
    (entrada.avaliacoes !== undefined && !objeto(entrada.avaliacoes))
  ) {
    return { ok: false, motivo: "entrada de acionamento inválida" };
  }
  const p = entrada.parametros;
  if (
    !instante(p.agora) ||
    !instante(p.corte) ||
    !instante(p.janelaDeConsolidacaoEmMs) ||
    p.janelaDeConsolidacaoEmMs < 0 ||
    !instante(p.limiteDeEsperaEmMs) ||
    p.limiteDeEsperaEmMs < 0
  ) {
    return { ok: false, motivo: "parâmetros inválidos" };
  }
  for (const e of entrada.eventos) {
    if (!eventoValido(e)) return { ok: false, motivo: "evento inválido" };
  }

  const naoAcionados: ResultadoAcionamento["naoAcionados"][number][] = [];
  const limitacoes: string[] = [];
  // Deduplicação do mesmo acontecimento e qualificação de disponibilidade/aplicabilidade.
  const unicos = new Map<string, EventoOperacional>();
  for (const e of entrada.eventos) {
    if (unicos.has(e.identidade)) continue; // mesmo acontecimento repetido
    unicos.set(e.identidade, e);
  }
  const eventosPorSolicitacao = new Map<string, EventoOperacional[]>();
  for (const e of unicos.values()) {
    if ((e.disponivelEm ?? e.instante) > p.corte || e.instante > p.corte) {
      naoAcionados.push({ evento: e.identidade, motivo: "indisponivel" });
      continue;
    }
    if (e.tipo === "irrelevante") {
      naoAcionados.push({ evento: e.identidade, motivo: "irrelevante" });
      continue;
    }
    if (e.aplicavelEm !== undefined && e.aplicavelEm > p.agora) {
      naoAcionados.push({ evento: e.identidade, motivo: "fora-de-aplicabilidade" });
      continue;
    }
    const lista = eventosPorSolicitacao.get(e.solicitacao) ?? [];
    lista.push(e);
    eventosPorSolicitacao.set(e.solicitacao, lista);
  }

  const porSolicitacao = new Map<string, EntradaAcionamento["selecao"]["candidaturas"][number][]>();
  for (const c of entrada.selecao.candidaturas) {
    const lista = porSolicitacao.get(c.solicitacao) ?? [];
    lista.push(c);
    porSolicitacao.set(c.solicitacao, lista);
  }

  const acionamentos: Acionamento[] = [];
  for (const [solicitacao, candidaturas] of [...porSolicitacao.entries()].sort((x, y) =>
    x[0] < y[0] ? -1 : 1,
  )) {
    const eventos = (eventosPorSolicitacao.get(solicitacao) ?? []).sort(
      (x, y) => x.instante - y.instante || (x.identidade < y.identidade ? -1 : 1),
    );
    const avaliacao = entrada.avaliacoes?.[solicitacao]?.instanteDeAvaliacao;
    const modificadorPosterior = eventos.some(
      (e) => e.tipo !== "metadado" && (avaliacao === undefined || e.instante > avaliacao),
    );
    const motivos = new Set<MotivoDoAcionamento>();
    for (const c of candidaturas) {
      if (c.motivo === "marco-temporal") motivos.add("condicoes-temporais");
      else if (c.motivo === "reconciliacao") motivos.add("classificacao");
      else if (c.motivo === "sobre-demanda" || c.motivo === "proxima-pagina") motivos.add("fila");
    }
    for (const e of eventos) for (const m of motivosDoEvento(e)) motivos.add(m);
    const conhecimentos = candidaturas.map((c) => c.conhecimento);
    const conhecimento = conhecimentos.includes("divergente")
      ? ("divergente" as const)
      : conhecimentos.includes("insuficiente")
        ? ("insuficiente" as const)
        : conhecimentos.includes("parcial")
          ? ("parcial" as const)
          : ("determinado" as const);
    const modalidade =
      modificadorPosterior || candidaturas.some((c) => c.modalidade === "recalculo")
        ? ("recalculo" as const)
        : candidaturas.some((c) => c.modalidade === "transicao-prevista")
          ? ("transicao-prevista" as const)
          : ("recuperacao" as const);
    const instantes = [
      ...candidaturas.map((c) => c.instanteDeterminante),
      ...eventos.map((e) => e.instante),
    ];
    const instanteDeterminante = Math.min(...instantes);
    const motivosOrdenados = [...motivos].sort((x, y) => MOTIVOS.indexOf(x) - MOTIVOS.indexOf(y));
    const identidade =
      "act:" + solicitacao + ":sem:" + instanteDeterminante + ":" + motivosOrdenados.join(",");
    acionamentos.push({
      identidade,
      solicitacao,
      motivos: motivosOrdenados,
      eventos: eventos.map((e) => e.identidade),
      instanteDeterminante,
      modalidade,
      conhecimento,
      consolidado: eventos.length + candidaturas.length > 1,
    });
  }
  acionamentos.sort(
    (x, y) =>
      x.instanteDeterminante - y.instanteDeterminante || (x.identidade < y.identidade ? -1 : 1),
  );
  naoAcionados.sort((x, y) => (x.evento < y.evento ? -1 : 1));
  if (entrada.selecao.candidaturas.some((c) => c.foraDaPagina))
    limitacoes.push("impacto-global-preservado");
  const necessitaReconciliacao = acionamentos.some((a) => a.conhecimento !== "determinado");
  return {
    ok: true,
    valor: {
      acionamentos,
      naoAcionados,
      necessitaReconciliacao,
      limitacoes: [...new Set(limitacoes)].sort(),
    },
  };
}
