import { instante, referencia, type Operacao, type Referencia } from "../contracts/foundation.ts";
import type {
  AcontecimentoDeExecucao,
  EntradaIdentidade,
  IdentidadeDeExecucao,
  ResultadoIdentidade,
} from "../contracts/executionIdentity.ts";

const TIPOS = [
  "criacao",
  "encerramento",
  "cancelamento",
  "reabertura",
  "prioridade",
  "meta",
  "pausa",
  "retomada",
] as const;
const ESTADO = ["criacao", "encerramento", "cancelamento", "reabertura"] as const;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function acontecimentoValido(x: unknown): x is AcontecimentoDeExecucao {
  return (
    objeto(x) &&
    texto(x.identidade) &&
    TIPOS.includes(x.tipo as (typeof TIPOS)[number]) &&
    instante(x.instante) &&
    referencia(x.referencia) &&
    (x.obrigacao === undefined || texto(x.obrigacao)) &&
    (x.motivo === undefined || texto(x.motivo)) &&
    (x.referenciaDeReabertura === undefined || texto(x.referenciaDeReabertura))
  );
}
const mudaEstado = (a: AcontecimentoDeExecucao) =>
  ESTADO.includes(a.tipo as (typeof ESTADO)[number]);

/** Ordem topológica do grupo pelas precedências qualificadas; undefined se incompleta ou cíclica. */
function ordenarPorPrecedencia(
  grupo: readonly AcontecimentoDeExecucao[],
  pares: readonly (readonly [string, string])[],
): readonly AcontecimentoDeExecucao[] | undefined {
  const ids = new Set(grupo.map((a) => a.identidade));
  const arestas = pares.filter(([x, y]) => ids.has(x) && ids.has(y));
  const restantes = [...grupo];
  const saida: AcontecimentoDeExecucao[] = [];
  while (restantes.length) {
    const livres = restantes.filter(
      (a) =>
        !arestas.some(
          ([x, y]) => y === a.identidade && x !== y && restantes.some((r) => r.identidade === x),
        ),
    );
    if (livres.length !== 1) return undefined;
    const escolhido = livres[0]!;
    saida.push(escolhido);
    restantes.splice(restantes.indexOf(escolhido), 1);
  }
  return saida;
}

/**
 * Deriva ciclos e execuções de SLA dos acontecimentos qualificados, aplicando
 * PA-01. Identidades são derivadas das referências dos acontecimentos
 * constitutivos, não de posições ordinais nem de timestamps isolados.
 * Não calcula consumo, meta ou efeitos.
 */
export function derivarIdentidadeDeExecucao(
  entrada: EntradaIdentidade,
): Operacao<ResultadoIdentidade> {
  if (
    !objeto(entrada) ||
    !texto(entrada.solicitacao) ||
    !referencia(entrada.corte) ||
    !Array.isArray(entrada.acontecimentos) ||
    !["comprovada", "nao-demonstrada"].includes(entrada.coberturaDeAcontecimentos) ||
    (entrada.referenciaDeReabertura !== undefined && !texto(entrada.referenciaDeReabertura)) ||
    (entrada.ultimaReabertura !== undefined && !instante(entrada.ultimaReabertura)) ||
    (entrada.precedenciasQualificadas !== undefined &&
      (!Array.isArray(entrada.precedenciasQualificadas) ||
        entrada.precedenciasQualificadas.some(
          (p) => !Array.isArray(p) || p.length !== 2 || !texto(p[0]) || !texto(p[1]),
        )))
  ) {
    return { ok: false, motivo: "entrada de identidade inválida" };
  }
  const vistas = new Set<string>();
  for (const a of entrada.acontecimentos) {
    if (!acontecimentoValido(a)) return { ok: false, motivo: "acontecimento inválido" };
    if (vistas.has(a.identidade))
      return { ok: false, motivo: "acontecimento duplicado: " + a.identidade };
    vistas.add(a.identidade);
  }

  const exclusao = entrada.acontecimentos.filter(
    (a) => a.referencia.asOf > entrada.corte.asOf || a.instante > entrada.corte.asOf,
  );
  const excluidas = exclusao.map((a) => a.identidade).sort();
  const excluidasSet = new Set(exclusao.map((a) => a.identidade));
  const disponiveis = entrada.acontecimentos.filter((a) => !excluidasSet.has(a.identidade));
  const ordenados = [...disponiveis].sort(
    (a, b) =>
      a.instante - b.instante ||
      (a.identidade < b.identidade ? -1 : a.identidade > b.identidade ? 1 : 0),
  );

  const limitacoes: string[] = [];
  const execucoes: IdentidadeDeExecucao[] = [];
  const indices = new Map<string, number>();
  let criado = false;
  let aberta = false;
  let cicloAtual = "";
  let atual:
    | {
        inicio: number;
        obrigacao: string | null;
        provas: string[];
        refs: Referencia[];
        execucao: string;
      }
    | undefined;
  let ultima: AcontecimentoDeExecucao | undefined;
  let divergente = false;
  let insuficiente = false;

  const abrir = (a: AcontecimentoDeExecucao, cicloDeAbertura: string, obrigacao: string | null) => {
    const ciclo = entrada.solicitacao + ":ciclo:" + cicloDeAbertura;
    const execucao = ciclo + ":execucao:" + a.identidade;
    const ident: IdentidadeDeExecucao = {
      solicitacao: entrada.solicitacao,
      ciclo,
      execucao,
      obrigacao,
      inicio: a.instante,
      estado: "aberta",
      proveniencia: [a.identidade],
      referencias: [a.referencia],
    };
    indices.set(execucao, execucoes.length);
    execucoes.push(ident);
    atual = {
      inicio: a.instante,
      obrigacao,
      provas: [a.identidade],
      refs: [a.referencia],
      execucao,
    };
    aberta = true;
  };
  const fechar = (a: AcontecimentoDeExecucao | number) => {
    if (!atual) return;
    const fim = typeof a === "number" ? a : a.instante;
    const provas = [...atual.provas];
    const refs = [...atual.refs];
    if (typeof a !== "number") {
      provas.push(a.identidade);
      refs.push(a.referencia);
    }
    const pos = indices.get(atual.execucao);
    if (pos !== undefined) {
      execucoes[pos] = {
        ...execucoes[pos]!,
        fim,
        estado: "encerrada",
        proveniencia: provas,
        referencias: refs,
      };
    }
    atual = undefined;
    aberta = false;
  };
  const anexar = (a: AcontecimentoDeExecucao) => {
    if (!atual) return;
    atual.provas.push(a.identidade);
    atual.refs.push(a.referencia);
    if (atual.obrigacao === null && a.obrigacao !== undefined) atual.obrigacao = a.obrigacao;
    const pos = indices.get(atual.execucao);
    if (pos !== undefined)
      execucoes[pos] = {
        ...execucoes[pos]!,
        obrigacao: atual.obrigacao,
        proveniencia: [...atual.provas],
        referencias: [...atual.refs],
      };
  };
  const tratarEstado = (a: AcontecimentoDeExecucao) => {
    if (a.tipo === "criacao") {
      if (criado) {
        divergente = true;
        limitacoes.push("criacao-repetida:" + a.identidade);
        return;
      }
      criado = true;
      cicloAtual = a.identidade;
      abrir(a, cicloAtual, a.obrigacao ?? null);
      return;
    }
    if (!criado) {
      insuficiente = true;
      limitacoes.push("acontecimento-sem-criacao:" + a.identidade);
      return;
    }
    if (a.tipo === "reabertura") {
      ultima = a;
      if (aberta) {
        divergente = true;
        limitacoes.push("reabertura-com-execucao-aberta:" + a.identidade);
        return;
      }
      if (!a.motivo || !a.referenciaDeReabertura) {
        insuficiente = true;
        limitacoes.push("reabertura-sem-qualificacao:" + a.identidade);
        return;
      }
      cicloAtual = a.identidade;
      abrir(a, cicloAtual, a.obrigacao ?? null);
      return;
    }
    if (!aberta || !atual) {
      divergente = true;
      limitacoes.push("acontecimento-apos-encerramento:" + a.identidade);
      return;
    }
    if (a.tipo === "encerramento" || a.tipo === "cancelamento") {
      fechar(a);
      return;
    }
  };

  for (let i = 0; i < ordenados.length;) {
    const instanteAtual = ordenados[i]!.instante;
    const grupo: AcontecimentoDeExecucao[] = [];
    while (i < ordenados.length && ordenados[i]!.instante === instanteAtual)
      grupo.push(ordenados[i++]!);
    const estaduais = grupo.filter(mudaEstado);
    const continuidades = grupo.filter((a) => !mudaEstado(a));
    for (const a of continuidades) {
      if (a.tipo === "retomada" && !aberta) {
        divergente = true;
        limitacoes.push("retomada-apos-encerramento:" + a.identidade);
      } else if (!aberta) {
        limitacoes.push("operacao-administrativa:" + a.identidade);
      } else if (
        atual &&
        a.obrigacao !== undefined &&
        atual.obrigacao !== null &&
        a.obrigacao !== atual.obrigacao
      ) {
        fechar(a.instante);
        abrir(a, cicloAtual, a.obrigacao);
      } else anexar(a);
    }
    if (estaduais.length === 0) continue;
    if (estaduais.length === 1) {
      tratarEstado(estaduais[0]!);
      continue;
    }
    const ordem = ordenarPorPrecedencia(estaduais, entrada.precedenciasQualificadas ?? []);
    if (!ordem) {
      insuficiente = true;
      limitacoes.push(
        "precedencia-nao-demonstrada:" +
          instanteAtual +
          ":" +
          estaduais
            .map((a) => a.identidade)
            .sort()
            .join(","),
      );
      continue;
    }
    for (const a of ordem) tratarEstado(a);
  }

  if (entrada.ultimaReabertura !== undefined) {
    if (ultima === undefined || ultima.instante !== entrada.ultimaReabertura) {
      divergente = true;
      limitacoes.push("ultima-reabertura-incompativel");
    }
  }
  if (entrada.referenciaDeReabertura !== undefined) {
    if (ultima?.referenciaDeReabertura !== entrada.referenciaDeReabertura) {
      divergente = true;
      limitacoes.push("referencia-de-reabertura-incompativel");
    }
  }

  const conhecimento = !criado
    ? "insuficiente"
    : divergente
      ? "divergente"
      : insuficiente
        ? "insuficiente"
        : entrada.coberturaDeAcontecimentos !== "comprovada"
          ? "parcial"
          : "determinado";
  return {
    ok: true,
    valor: {
      solicitacao: entrada.solicitacao,
      corte: entrada.corte,
      execucoes,
      conhecimento,
      excluidas,
      limitacoes,
    },
  };
}
