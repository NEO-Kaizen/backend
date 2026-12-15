import { instante, janela, type Operacao } from "../contracts/foundation.ts";
import type {
  Candidatura,
  ClasseDePrioridade,
  EntradaSelecao,
  ResultadoSelecao,
} from "../contracts/evaluationCandidates.ts";

const ORDEM: readonly ClasseDePrioridade[] = [
  "invalidacao",
  "temporal",
  "interativa",
  "reconciliacao",
];

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function listaDeTextos(x: unknown): x is readonly string[] {
  return Array.isArray(x) && x.every(texto) && new Set(x).size === x.length;
}

/**
 * Seleciona candidaturas de avaliação a partir de marcos temporais, eventos,
 * demanda interativa e reconciliação. É pura: não agenda, não executa e não
 * recalcula consumo ou meta. A previsão futura não é resultado oficial.
 */
export function selecionarCandidaturas(entrada: EntradaSelecao): Operacao<ResultadoSelecao> {
  if (
    !objeto(entrada) ||
    !objeto(entrada.parametros) ||
    !Array.isArray(entrada.solicitacoes) ||
    !objeto(entrada.avaliacoes) ||
    !Array.isArray(entrada.eventos)
  ) {
    return { ok: false, motivo: "entrada de seleção inválida" };
  }
  const p = entrada.parametros;
  if (
    !instante(p.agora) ||
    !instante(p.horizonteEmMs) ||
    p.horizonteEmMs <= 0 ||
    (p.expediente !== undefined &&
      (!Array.isArray(p.expediente) || p.expediente.some((j) => !janela(j).ok))) ||
    (p.pagina !== undefined &&
      (!objeto(p.pagina) ||
        !listaDeTextos(p.pagina.visualizadas) ||
        !listaDeTextos(p.pagina.proximaPagina)))
  ) {
    return { ok: false, motivo: "parâmetros inválidos" };
  }
  const protocolos = new Set<string>();
  for (const s of entrada.solicitacoes) {
    if (
      !objeto(s) ||
      !texto(s.solicitacao) ||
      protocolos.has(s.solicitacao) ||
      (s.proximaTransicaoTemporal !== undefined && !instante(s.proximaTransicaoTemporal)) ||
      !Array.isArray(s.condicoesAtuais) ||
      !s.condicoesAtuais.every(texto) ||
      !["elegivel", "suspensa", "nao-elegivel"].includes(s.elegibilidade as string) ||
      !["suficiente", "insuficiente", "divergente"].includes(s.evidencia as string)
    ) {
      return { ok: false, motivo: "solicitação inválida" };
    }
    protocolos.add(s.solicitacao);
  }
  for (const a of Object.values(entrada.avaliacoes)) {
    if (
      !objeto(a) ||
      !instante(a.instanteDeAvaliacao) ||
      !instante(a.validoAte) ||
      !Array.isArray(a.condicoes) ||
      !a.condicoes.every(texto)
    ) {
      return { ok: false, motivo: "avaliação anterior inválida" };
    }
  }
  for (const e of entrada.eventos) {
    if (
      !objeto(e) ||
      !texto(e.identidade) ||
      !texto(e.solicitacao) ||
      !instante(e.instante) ||
      !["status", "prioridade", "pausa", "politica", "calendario"].includes(e.tipo as string)
    ) {
      return { ok: false, motivo: "evento inválido" };
    }
  }

  const visualizadas = new Set(p.pagina?.visualizadas ?? []);
  const proximaPagina = new Set(p.pagina?.proximaPagina ?? []);
  const dentroDoExpediente =
    p.expediente === undefined
      ? null
      : p.expediente.some((j) => j.inicio <= p.agora && p.agora < j.fim);
  const porIdentidade = new Map<string, Candidatura>();
  const naoElegiveis: ResultadoSelecao["naoElegiveis"][number][] = [];
  const limitacoes: string[] = [];
  const registrar = (c: Candidatura) => {
    const anterior = porIdentidade.get(c.identidade);
    if (anterior === undefined) porIdentidade.set(c.identidade, c);
  };
  const naoElegivel = (
    solicitacao: string,
    motivo: ResultadoSelecao["naoElegiveis"][number]["motivo"],
  ) => naoElegiveis.push({ solicitacao, motivo });

  for (const s of entrada.solicitacoes) {
    const interativa = visualizadas.has(s.solicitacao) || proximaPagina.has(s.solicitacao);
    const anterior = entrada.avaliacoes[s.solicitacao];
    const eventos = entrada.eventos
      .filter(
        (e) =>
          e.solicitacao === s.solicitacao &&
          (anterior === undefined || e.instante > anterior.instanteDeAvaliacao),
      )
      .sort((x, y) => x.instante - y.instante || (x.identidade < y.identidade ? -1 : 1));
    const primeiroEvento = eventos[0];
    if (primeiroEvento) {
      registrar({
        solicitacao: s.solicitacao,
        identidade: "cand:" + s.solicitacao + ":evento:" + primeiroEvento.instante,
        motivo: "evento-modificador",
        classeDePrioridade: "invalidacao",
        instanteDeterminante: primeiroEvento.instante,
        conhecimento: "determinado",
        modalidade: "recalculo",
        relevancia: interativa ? "interativa" : "global",
        foraDaPagina: !visualizadas.has(s.solicitacao) && !proximaPagina.has(s.solicitacao),
      });
      continue;
    }
    if (s.elegibilidade !== "elegivel") {
      naoElegivel(s.solicitacao, "elegibilidade");
      continue;
    }
    if (s.evidencia === "divergente" || s.evidencia === "insuficiente") {
      registrar({
        solicitacao: s.solicitacao,
        identidade: "cand:" + s.solicitacao + ":reconciliacao:" + p.agora,
        motivo: "reconciliacao",
        classeDePrioridade: "reconciliacao",
        instanteDeterminante: p.agora,
        conhecimento: s.evidencia === "divergente" ? "divergente" : "insuficiente",
        modalidade: "recalculo",
        relevancia: interativa ? "interativa" : "global",
        foraDaPagina: !visualizadas.has(s.solicitacao) && !proximaPagina.has(s.solicitacao),
      });
      continue;
    }
    const marco = s.proximaTransicaoTemporal;
    const condicoes = new Set(s.condicoesAtuais);
    const previsaoValida =
      anterior !== undefined &&
      anterior.validoAte >= (s.proximaTransicaoTemporal ?? Number.POSITIVE_INFINITY) &&
      anterior.condicoes.every((c) => condicoes.has(c));
    if (previsaoValida) {
      if (marco !== undefined && marco <= p.agora + p.horizonteEmMs) {
        registrar({
          solicitacao: s.solicitacao,
          identidade: "cand:" + s.solicitacao + ":marco:" + marco,
          motivo: "marco-temporal",
          classeDePrioridade: "temporal",
          instanteDeterminante: marco < p.agora ? p.agora : marco,
          conhecimento: "determinado",
          modalidade: "transicao-prevista",
          relevancia: interativa ? "interativa" : "global",
          foraDaPagina: !interativa,
          previsao: { validaAte: anterior!.validoAte, aproveitada: false },
        });
      } else if (interativa) {
        registrar({
          solicitacao: s.solicitacao,
          identidade: "cand:" + s.solicitacao + ":recuperacao:" + p.agora,
          motivo: "sobre-demanda",
          classeDePrioridade: "interativa",
          instanteDeterminante: p.agora,
          conhecimento: "determinado",
          modalidade: "recuperacao",
          relevancia: "interativa",
          foraDaPagina: false,
        });
      } else naoElegivel(s.solicitacao, "previsao-valida");
      continue;
    }
    if (marco !== undefined && marco <= p.agora + p.horizonteEmMs) {
      const instanteDeterminante = marco < p.agora ? p.agora : marco;
      if (marco < p.agora) limitacoes.push("marco-transcorrido:" + s.solicitacao);
      registrar({
        solicitacao: s.solicitacao,
        identidade: "cand:" + s.solicitacao + ":marco:" + marco,
        motivo: "marco-temporal",
        classeDePrioridade: "temporal",
        instanteDeterminante,
        conhecimento: "determinado",
        modalidade:
          anterior !== undefined &&
          anterior.validoAte >= marco &&
          anterior.condicoes.every((c) => condicoes.has(c))
            ? "transicao-prevista"
            : "recalculo",
        relevancia: interativa ? "interativa" : "global",
        foraDaPagina: !visualizadas.has(s.solicitacao) && !proximaPagina.has(s.solicitacao),
        ...(anterior === undefined
          ? {}
          : { previsao: { validaAte: anterior.validoAte, aproveitada: false as const } }),
      });
      continue;
    }
    if (visualizadas.has(s.solicitacao)) {
      registrar({
        solicitacao: s.solicitacao,
        identidade: "cand:" + s.solicitacao + ":demanda:" + p.agora,
        motivo: "sobre-demanda",
        classeDePrioridade: "interativa",
        instanteDeterminante: p.agora,
        conhecimento: "determinado",
        modalidade: anterior === undefined ? "recalculo" : "recuperacao",
        relevancia: "interativa",
        foraDaPagina: false,
      });
      continue;
    }
    if (proximaPagina.has(s.solicitacao)) {
      registrar({
        solicitacao: s.solicitacao,
        identidade: "cand:" + s.solicitacao + ":pagina:" + p.agora,
        motivo: "proxima-pagina",
        classeDePrioridade: "interativa",
        instanteDeterminante: p.agora,
        conhecimento: "determinado",
        modalidade: anterior === undefined ? "recalculo" : "recuperacao",
        relevancia: "interativa",
        foraDaPagina: false,
      });
      continue;
    }
    naoElegivel(s.solicitacao, marco === undefined ? "sem-relevancia" : "fora-do-horizonte");
    if (marco === undefined) limitacoes.push("sem-marco-temporal-determinado:" + s.solicitacao);
  }

  const candidaturas = [...porIdentidade.values()].sort(
    (x, y) =>
      ORDEM.indexOf(x.classeDePrioridade) - ORDEM.indexOf(y.classeDePrioridade) ||
      x.instanteDeterminante - y.instanteDeterminante ||
      (x.identidade < y.identidade ? -1 : x.identidade > y.identidade ? 1 : 0),
  );
  naoElegiveis.sort((x, y) => (x.solicitacao < y.solicitacao ? -1 : 1));
  return {
    ok: true,
    valor: {
      candidaturas,
      naoElegiveis,
      necessitaReconciliacao: candidaturas.some(
        (c) => c.motivo === "reconciliacao" || c.conhecimento !== "determinado",
      ),
      dentroDoExpediente,
      limitacoes: [...new Set(limitacoes)].sort(),
    },
  };
}
