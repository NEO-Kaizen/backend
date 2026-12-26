import {
  fato,
  instante,
  janela,
  referencia,
  type Conhecimento,
  type Fato,
  type Instante,
  type Janela,
  type Operacao,
  type Referencia,
} from "./foundation.ts";
import type { ClassificacaoConsume } from "./statusMetadata.ts";

type Interpretacao =
  | ({ modo: "consume" } & ClassificacaoConsume)
  | {
      modo:
        | "pause"
        | "wait"
        | "close_cycle_wait"
        | "close_cycle"
        | "close_terminal"
        | "none"
        | "desconhecido";
    }
  | { modo: "contraditorio"; par: readonly [string, string] };

// Atestar todas as mudanças do pedido na janela exige abranger todos os escritores.
type Dado = Readonly<
  { solicitacao: string } & (
    | { tipo: "inicial"; antesDe: Instante; status: string }
    | { tipo: "historico"; janela: Janela; completo: boolean; destinoNoInstante: boolean | null }
    | {
        tipo: "mudanca";
        acontecimento: string;
        instante: Instante;
        origem: string;
        destino: string;
      }
    | { tipo: "precedencia"; antes: string; depois: string }
    | { tipo: "snapshot"; instante: Instante; status: string }
    | {
        tipo: "interpretacao";
        status: string;
        vigencia: Janela;
        estavel: boolean;
        valor: Readonly<Interpretacao>;
      }
  )
>;

export type EvidenciaTrajeto = Fato<Dado>;
export type EntradaTrajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  evidencias: readonly EvidenciaTrajeto[];
}>;
export type TrechoStatus = Readonly<{
  intervalo: Janela;
  status: string;
  entradaPor: string;
  classificacao: ClassificacaoConsume;
  provas: readonly string[];
}>;
export type Trajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  trechos: readonly TrechoStatus[];
  mudancas: readonly string[];
  sustentacao: readonly string[];
}>;
export type ResultadoTrajeto = Operacao<
  Readonly<{
    conhecimento: Conhecimento<Trajeto>;
    entrada: EntradaTrajeto;
    excluidas: readonly string[];
  }>
>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function id(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function interpretacao(x: unknown): x is Interpretacao {
  if (!objeto(x) || !id(x.modo)) return false;
  if (x.modo === "contraditorio")
    return (
      Array.isArray(x.par) &&
      x.par.length === 2 &&
      id(x.par[0]) &&
      id(x.par[1]) &&
      x.par[0] !== x.par[1]
    );
  if (x.modo !== "consume")
    return (
      !("etapa" in x || "contexto" in x) &&
      [
        "pause",
        "wait",
        "close_cycle_wait",
        "close_cycle",
        "close_terminal",
        "none",
        "desconhecido",
      ].includes(x.modo)
    );
  if (x.etapa === "assignment") return x.contexto === "triage" || x.contexto === "mapping";
  return (
    id(x.etapa) &&
    ["triage", "mapping", "development", "homologation"].includes(x.etapa) &&
    x.contexto === null
  );
}
function dado(x: unknown): x is Dado {
  if (!objeto(x) || !id(x.solicitacao)) return false;
  switch (x.tipo) {
    case "inicial":
      return instante(x.antesDe) && id(x.status);
    case "historico":
      return (
        janela(x.janela).ok &&
        typeof x.completo === "boolean" &&
        (x.destinoNoInstante === null || typeof x.destinoNoInstante === "boolean")
      );
    case "mudanca":
      return id(x.acontecimento) && instante(x.instante) && id(x.origem) && id(x.destino);
    case "precedencia":
      return id(x.antes) && id(x.depois);
    case "snapshot":
      return instante(x.instante) && id(x.status);
    case "interpretacao": {
      const v = janela(x.vigencia);
      return (
        v.ok &&
        v.valor.inicio < v.valor.fim &&
        id(x.status) &&
        typeof x.estavel === "boolean" &&
        interpretacao(x.valor)
      );
    }
    default:
      return false;
  }
}

export function entradaTrajetoValida(x: unknown): x is EntradaTrajeto {
  if (
    !objeto(x) ||
    !id(x.solicitacao) ||
    !janela(x.janela).ok ||
    !referencia(x.corte) ||
    !Array.isArray(x.evidencias)
  )
    return false;
  const ids = new Set<string>();
  for (const e of x.evidencias) {
    if (!fato(e, dado) || !id(e.identidade) || ids.has(e.identidade)) return false;
    ids.add(e.identidade);
  }
  return true;
}
