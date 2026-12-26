import { instante, type Operacao } from "../contracts/foundation.ts";
import type {
  AlteracaoDisponibilizada,
  ComunicacaoConsolidada,
  EntradaComunicacao,
  ResultadoComunicacao,
} from "../contracts/evaluationChangeCommunication.ts";

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function listaDeTextos(x: unknown): x is readonly string[] {
  return Array.isArray(x) && x.every(texto) && new Set(x).size === x.length;
}
function alteracaoValida(x: unknown): x is AlteracaoDisponibilizada {
  return (
    objeto(x) &&
    texto(x.identidade) &&
    texto(x.solicitacao) &&
    (x.execucaoRef === undefined || texto(x.execucaoRef)) &&
    texto(x.versao) &&
    texto(x.referencia) &&
    instante(x.instante) &&
    ["composicao", "ordenacao", "filtragem"].includes(x.impacto as string) &&
    typeof x.global === "boolean" &&
    (x.pagina === undefined || texto(x.pagina)) &&
    typeof x.autorizada === "boolean" &&
    (x.custodia === null || texto(x.custodia))
  );
}

/**
 * Consolida alterações disponibilizadas em janelas fixas ancoradas no primeiro
 * acontecimento. Novos acontecimentos não reiniciam a janela. Conta solicitações
 * distintas, preserva identidades/versões/referências e deduplica comunicações.
 * Não escolhe transporte, não sincroniza a interface e não recalcula o SLA.
 */
export function consolidarComunicacao(entrada: EntradaComunicacao): Operacao<ResultadoComunicacao> {
  if (
    !objeto(entrada) ||
    !objeto(entrada.parametros) ||
    !Array.isArray(entrada.alteracoes) ||
    !objeto(entrada.escopo) ||
    !listaDeTextos(entrada.escopo.solicitacoes) ||
    (entrada.escopo.pagina !== undefined && !texto(entrada.escopo.pagina)) ||
    (entrada.ultimaSincronizacao !== undefined && !instante(entrada.ultimaSincronizacao))
  ) {
    return { ok: false, motivo: "entrada de comunicação inválida" };
  }
  const p = entrada.parametros;
  if (
    !instante(p.agora) ||
    !instante(p.janelaDeConsolidacaoEmMs) ||
    p.janelaDeConsolidacaoEmMs <= 0 ||
    (p.maximoDeSolicitacoes !== undefined &&
      (!instante(p.maximoDeSolicitacoes) || p.maximoDeSolicitacoes <= 0))
  ) {
    return { ok: false, motivo: "parâmetros inválidos" };
  }
  for (const a of entrada.alteracoes)
    if (!alteracaoValida(a)) return { ok: false, motivo: "alteração inválida" };

  const escopo = new Set(entrada.escopo.solicitacoes);
  const ignoradas: ResultadoComunicacao["ignoradas"][number][] = [];
  const vistas = new Set<string>();
  const elegiveis: AlteracaoDisponibilizada[] = [];
  for (const a of entrada.alteracoes) {
    if (vistas.has(a.identidade)) {
      ignoradas.push({ identidade: a.identidade, motivo: "duplicada" });
      continue;
    }
    vistas.add(a.identidade);
    if (!a.autorizada || a.custodia === null) {
      ignoradas.push({ identidade: a.identidade, motivo: "nao-autorizada" });
      continue;
    }
    if (!escopo.has(a.solicitacao)) {
      ignoradas.push({ identidade: a.identidade, motivo: "fora-do-escopo" });
      continue;
    }
    if (!a.global && entrada.escopo.pagina !== undefined && a.pagina !== entrada.escopo.pagina) {
      ignoradas.push({ identidade: a.identidade, motivo: "fora-do-escopo" });
      continue;
    }
    if (entrada.ultimaSincronizacao !== undefined && a.instante <= entrada.ultimaSincronizacao) {
      ignoradas.push({ identidade: a.identidade, motivo: "ja-sincronizada" });
      continue;
    }
    elegiveis.push(a);
  }
  const ordenadas = [...elegiveis].sort(
    (x, y) =>
      x.instante - y.instante ||
      (x.identidade < y.identidade ? -1 : x.identidade > y.identidade ? 1 : 0),
  );

  const comunicacoes: ComunicacaoConsolidada[] = [];
  const porIdentidade = new Set<string>();
  let i = 0;
  while (i < ordenadas.length) {
    const inicio = ordenadas[i]!.instante;
    const fim = inicio + p.janelaDeConsolidacaoEmMs;
    const grupo: AlteracaoDisponibilizada[] = [];
    while (i < ordenadas.length && ordenadas[i]!.instante < fim) grupo.push(ordenadas[i++]!);
    const solicitacoes = [...new Set(grupo.map((g) => g.solicitacao))].sort();
    const identidade = "com:" + inicio + ":" + fim + ":" + solicitacoes.join(",");
    if (porIdentidade.has(identidade)) continue;
    porIdentidade.add(identidade);
    comunicacoes.push({
      identidade,
      janela: { inicio, fim },
      solicitacoes,
      quantidadeDeSolicitacoes: solicitacoes.length,
      alteracoes: grupo.map((g) => g.identidade).sort(),
      versoes: [...new Set(grupo.map((g) => g.versao))].sort(),
      referencias: [...new Set(grupo.map((g) => g.referencia))].sort(),
      impacto: [
        ...new Set(grupo.map((g) => g.impacto)),
      ].sort() as ComunicacaoConsolidada["impacto"],
      global: grupo.some((g) => g.global),
      disponibilizada: true,
      sincronizada: false,
    });
  }
  const limitacoes: string[] = [];
  if (
    p.maximoDeSolicitacoes !== undefined &&
    comunicacoes.some((c) => c.quantidadeDeSolicitacoes > p.maximoDeSolicitacoes!)
  ) {
    limitacoes.push("janela-excede-maximo-de-solicitacoes");
  }
  const conhecimento = comunicacoes.length
    ? "determinado"
    : elegiveis.length === 0 && ignoradas.some((x) => x.motivo === "nao-autorizada")
      ? "parcial"
      : "ausente";
  return {
    ok: true,
    valor: {
      comunicacoes,
      ignoradas: [...ignoradas].sort((x, y) => (x.identidade < y.identidade ? -1 : 1)),
      conhecimento,
      limitacoes: [...new Set(limitacoes)],
    },
  };
}
