import {
  conhecimento,
  fato,
  instante,
  referencia,
  type Conhecimento,
  type Duracao,
  type Fato,
  type Instante,
  type Janela,
  type Referencia,
} from "./foundation.ts";

export type Janelas = readonly Janela[];
export type Serie = Readonly<{
  solicitacao: string;
  ciclo: string;
  cobertura: Janelas;
  janelas: Janelas;
  pontos?: readonly Instante[];
}>;

export type Fonte = Conhecimento<Fato<Serie>>;
export type Papel = "ativos" | "uteis" | "suspensos";
export type Corte = Readonly<{ id: string; referencia: Referencia }>;

// IDs identificam envelopes imutáveis. O par grupo/procedência atesta composição conjunta.
export type Vinculo = Readonly<{
  id: string;
  grupo: string;
  procedencia: string;
  solicitacao: string;
  ciclo: string;
  corte: string;
  asOf: Instante;
  finalidade: "medida-temporal";
  fontes: Readonly<Record<Papel, string>>;
  abrangencia: Janelas;
  pontos?: readonly Instante[];
  conclusao: "compativel" | "conflito";
  evidencias: readonly [string, ...string[]];
}>;

export type EntradaMedida = Readonly<
  Record<Papel, Fonte> & {
    solicitacao: string;
    ciclo: string;
    inicioDaAnalise: Instante;
    asOf: Instante;
    referenciaDoCorte: Corte;
    vinculosDeCompatibilidade: readonly Vinculo[];
  }
>;

// Os IDs referenciam vinculos. Suficiência e dispensa são relativas à própria prova.
export type Sustentacao = Readonly<{
  grupo: string;
  procedencia: string;
  regiao: Janelas;
  ponto?: Instante;
  ids: readonly string[];
  suficientes: readonly string[];
  dispensaveis: readonly string[];
}>;

export type Medida = Readonly<{
  solicitacao: string;
  ciclo: string;
  corte: Corte;
  cobertura: Janelas;
  intervalosEfetivos: Janelas;
  duracao: Duracao;
  lacunasTemporais: Janelas;
  proveniencia: Readonly<{
    fontes: Readonly<Record<Papel, Fato<Serie>>>;
    vinculos: readonly Vinculo[];
    alternativas: readonly Sustentacao[];
    redundantes: readonly Sustentacao[];
    exteriores: readonly string[];
  }>;
}>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function texto(x: unknown): x is string {
  return typeof x === "string" && x.trim().length > 0;
}

function pontos(x: unknown): boolean {
  return x === undefined || (Array.isArray(x) && Array.from(x).every(instante));
}

// A álgebra valida os pares, inclusive amplitude e posição na lista.
function serie(x: unknown): x is Serie {
  return (
    objeto(x) &&
    texto(x.solicitacao) &&
    texto(x.ciclo) &&
    pontos(x.pontos) &&
    Array.isArray(x.cobertura) &&
    Array.isArray(x.janelas) &&
    !("referencia" in x)
  );
}

function fonte(x: unknown): x is Fonte {
  return conhecimento(x, (y): y is Fato<Serie> => fato(y, serie));
}

function vinculo(x: unknown): x is Vinculo {
  return (
    objeto(x) &&
    texto(x.id) &&
    texto(x.grupo) &&
    texto(x.procedencia) &&
    texto(x.solicitacao) &&
    texto(x.ciclo) &&
    texto(x.corte) &&
    instante(x.asOf) &&
    x.finalidade === "medida-temporal" &&
    objeto(x.fontes) &&
    texto(x.fontes.ativos) &&
    texto(x.fontes.uteis) &&
    texto(x.fontes.suspensos) &&
    Array.isArray(x.abrangencia) &&
    pontos(x.pontos) &&
    (x.conclusao === "compativel" || x.conclusao === "conflito") &&
    Array.isArray(x.evidencias) &&
    x.evidencias.length > 0 &&
    Array.from(x.evidencias).every(texto)
  );
}

export function erroDeEstrutura(x: unknown): string | undefined {
  if (
    !objeto(x) ||
    !texto(x.solicitacao) ||
    !texto(x.ciclo) ||
    !instante(x.inicioDaAnalise) ||
    !instante(x.asOf)
  )
    return "entrada inválida";
  const corte = x.referenciaDoCorte;
  if (
    !objeto(corte) ||
    !texto(corte.id) ||
    !referencia(corte.referencia) ||
    corte.referencia.asOf !== x.asOf
  )
    return "corte inválido";
  for (const papel of ["ativos", "uteis", "suspensos"]) {
    if (!fonte(x[papel])) return "fonte inválida: " + papel;
  }
  if (
    !Array.isArray(x.vinculosDeCompatibilidade) ||
    !Array.from(x.vinculosDeCompatibilidade).every(vinculo)
  )
    return "vínculo inválido";
  return undefined;
}
