import {
  fato,
  instante,
  janela,
  referencia,
  type Conhecimento,
  type Fato,
  type Instante,
  type Janela,
  type Referencia,
} from "./foundation.ts";

type Conteudo = Readonly<
  {
    solicitacao: string;
    escritor?: string;
    composto?: string;
    contexto?: string;
  } & (
    | { tipo: "evento"; acao: string; efetivo?: Instante }
    | { tipo: "transicao"; origem?: string; destino?: string; efetivo?: Instante }
    | { tipo: "snapshot"; estado: string; observado?: Instante }
  )
>;

// O registro identifica a representação recebida. A identidade do fato é versionada.
export type ObservacaoOperacional = Readonly<{
  registro: string;
  fato: Fato<Conteudo>;
}>;

export type Precedencia = Readonly<{
  antes: string;
  depois: string;
  evidencia: string;
  referencia: Referencia;
}>;

// Uma declaração única qualifica o conjunto de escritores do lote.
export type CoberturaHistorica = Readonly<{
  evidencia: string;
  referencia: Referencia;
  conhecida: readonly Janela[];
  completa: readonly Janela[];
}>;

export type LoteDeObservacoes = Readonly<
  {
    solicitacao: string;
    corte: Referencia;
    // Escopo explícito de pontos discretos: inicio <= t < fim, t <= corte.asOf.
    janela: Janela;
    fonte: string;
  } & (
    | { estado: "ausente" }
    | {
        estado: "presente";
        observacoes: readonly ObservacaoOperacional[];
        precedencias: readonly Precedencia[];
        cobertura?: CoberturaHistorica;
      }
  )
>;

export type Par = readonly [string, string];
export type FatosNormalizados = Readonly<{
  fatos: readonly Fato<Conteudo>[];
  diretas: readonly Precedencia[];
  obrigatorias: readonly Par[];
  incomparaveis: readonly Par[];
}>;

// A trilha continua disponível mesmo sem uma ordem consistente.
export type Normalizacao = Readonly<{
  lote: LoteDeObservacoes;
  conhecimento: Conhecimento<FatosNormalizados>;
  ordemConhecida?: FatosNormalizados;
  aceitas: readonly ObservacaoOperacional[];
  diretas: readonly Precedencia[];
  exteriores: readonly string[];
  semInstante: readonly string[];
  pendentes: readonly Precedencia[];
  conhecida: readonly Janela[];
  completa: readonly Janela[];
  lacunasTemporais: readonly Janela[];
}>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function texto(x: unknown): x is string {
  return typeof x === "string" && x.trim().length > 0 && x === x.trim();
}

function opcional(x: unknown): boolean {
  return x === undefined || texto(x);
}

function conteudo(x: unknown): x is Conteudo {
  if (
    !objeto(x) ||
    !texto(x.solicitacao) ||
    !opcional(x.escritor) ||
    !opcional(x.composto) ||
    !opcional(x.contexto)
  )
    return false;
  if (x.tipo === "snapshot")
    return (
      texto(x.estado) && !("efetivo" in x) && (x.observado === undefined || instante(x.observado))
    );
  if ("observado" in x || (x.efetivo !== undefined && !instante(x.efetivo))) return false;
  if (x.tipo === "evento") return texto(x.acao);
  return x.tipo === "transicao" && opcional(x.origem) && opcional(x.destino);
}

function listas(xs: unknown): boolean {
  return Array.isArray(xs) && Array.from(xs).every((j) => janela(j).ok);
}

export function loteValido(x: unknown): x is LoteDeObservacoes {
  if (!objeto(x) || !texto(x.solicitacao) || !texto(x.fonte) || !referencia(x.corte)) return false;
  const w = janela(x.janela);
  if (!w.ok || w.valor.inicio >= w.valor.fim || w.valor.fim - 1 > x.corte.asOf) return false;
  if (x.estado === "ausente") {
    return !("observacoes" in x || "precedencias" in x || "cobertura" in x);
  }
  if (x.estado !== "presente" || !Array.isArray(x.observacoes) || !Array.isArray(x.precedencias))
    return false;
  const registros = new Set<string>();
  for (const o of x.observacoes) {
    if (
      !objeto(o) ||
      !texto(o.registro) ||
      registros.has(o.registro) ||
      !fato(o.fato, conteudo) ||
      !texto(o.fato.identidade)
    )
      return false;
    registros.add(o.registro);
  }
  for (const p of x.precedencias) {
    if (
      !objeto(p) ||
      !texto(p.antes) ||
      !texto(p.depois) ||
      !texto(p.evidencia) ||
      !referencia(p.referencia)
    )
      return false;
  }
  const c = x.cobertura;
  return (
    c === undefined ||
    (objeto(c) &&
      texto(c.evidencia) &&
      referencia(c.referencia) &&
      listas(c.conhecida) &&
      listas(c.completa))
  );
}
