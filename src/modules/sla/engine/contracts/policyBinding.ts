import {
  fato,
  instante,
  referencia,
  type Conhecimento,
  type Fato,
  type Instante,
  type Referencia,
} from "./foundation.ts";

type Criacao = Readonly<{ solicitacao: string; instante: Instante }>;
export type CriacaoOrdinaria = Fato<Criacao & { readonly natureza: "ordinaria" }>;
export type EventoDeOrigem =
  | CriacaoOrdinaria
  | Fato<
      Criacao & {
        readonly natureza: "reabertura" | "preexistente" | "retroativa" | "indefinida";
      }
    >;

type Versao = Readonly<{ versao: string; numero: number; criadaEm: Instante }>;

// vigenciaDesde já vem qualificada em ms. Não converter a data civil neste domínio.
// Um fim demonstrado e um horizonte de confirmação têm significados diferentes.
export type AtivacaoQualificada = Fato<
  Versao &
    Readonly<{
      estado: "ativada";
      ativadaEm: Instante;
      vigenciaDesde: Instante;
      corteAplicacao: Instante;
      limite: Readonly<{ tipo: "fim" | "confirmadaAte"; instante: Instante }> | null;
    }>
>;
export type EvidenciaVersao = AtivacaoQualificada | Fato<Versao & { readonly estado: "rascunho" }>;

// Atesta a abrangência conjunta do histórico para a criação identificada.
export type AtestadoHistorico = Fato<
  Criacao &
    Readonly<{
      criacao: string;
      abrangencia: "integral" | "incompleta";
    }>
>;

export type EntradaVinculo = Readonly<{
  solicitacao: string;
  corte: Referencia;
  criacao: EventoDeOrigem;
  historico:
    | Readonly<{ estado: "ausente"; fonte: string; referencia: Referencia }>
    | Readonly<{
        estado: "presente";
        versoes: readonly EvidenciaVersao[];
        atestados: readonly AtestadoHistorico[];
      }>;
}>;

export type VinculoDeCriacao = Readonly<{
  solicitacao: string;
  criacao: CriacaoOrdinaria;
  versao: string;
  corte: Referencia;
  fundamento: "vigência inequívoca na criação ordinária";
  ativacoes: readonly AtivacaoQualificada[];
  atestados: readonly AtestadoHistorico[];
}>;

export type AvaliacaoVinculo = Readonly<{
  conhecimento: Conhecimento<VinculoDeCriacao>;
  entrada: EntradaVinculo;
  excluidas: readonly string[];
}>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function origem(x: unknown): x is EventoDeOrigem["conteudo"] {
  return (
    objeto(x) &&
    texto(x.solicitacao) &&
    instante(x.instante) &&
    texto(x.natureza) &&
    ["ordinaria", "reabertura", "preexistente", "retroativa", "indefinida"].includes(x.natureza)
  );
}
function atestado(x: unknown): x is AtestadoHistorico["conteudo"] {
  return (
    objeto(x) &&
    texto(x.solicitacao) &&
    texto(x.criacao) &&
    instante(x.instante) &&
    (x.abrangencia === "integral" || x.abrangencia === "incompleta")
  );
}
function versao(x: unknown): x is EvidenciaVersao["conteudo"] {
  if (
    !objeto(x) ||
    !texto(x.versao) ||
    !instante(x.criadaEm) ||
    typeof x.numero !== "number" ||
    !Number.isSafeInteger(x.numero) ||
    x.numero < 1
  )
    return false;
  if (x.estado === "rascunho") {
    return !("ativadaEm" in x || "vigenciaDesde" in x || "corteAplicacao" in x || "limite" in x);
  }
  if (
    x.estado !== "ativada" ||
    !instante(x.ativadaEm) ||
    !instante(x.vigenciaDesde) ||
    !instante(x.corteAplicacao) ||
    x.ativadaEm < x.criadaEm
  )
    return false;
  const l = x.limite;
  return (
    l === null ||
    (objeto(l) &&
      (l.tipo === "fim" || l.tipo === "confirmadaAte") &&
      instante(l.instante) &&
      l.instante >= x.ativadaEm &&
      l.instante >= x.vigenciaDesde)
  );
}

export function entradaValida(x: unknown): x is EntradaVinculo {
  if (
    !objeto(x) ||
    !texto(x.solicitacao) ||
    !referencia(x.corte) ||
    !fato(x.criacao, origem) ||
    !texto(x.criacao.identidade) ||
    !objeto(x.historico)
  )
    return false;
  const h = x.historico;
  if (h.estado === "ausente")
    return texto(h.fonte) && referencia(h.referencia) && !("versoes" in h || "atestados" in h);
  if (h.estado !== "presente" || !Array.isArray(h.versoes) || !Array.isArray(h.atestados))
    return false;
  const ids = new Set([x.criacao.identidade]);
  for (const v of h.versoes) {
    if (!fato(v, versao) || !texto(v.identidade) || ids.has(v.identidade)) return false;
    ids.add(v.identidade);
  }
  for (const a of h.atestados) {
    if (!fato(a, atestado) || !texto(a.identidade) || ids.has(a.identidade)) return false;
    ids.add(a.identidade);
  }
  return true;
}
