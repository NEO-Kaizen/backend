import {
  fato,
  instante,
  referencia,
  type Conhecimento,
  type Fato,
  type Instante,
  type Janela,
  type Operacao,
  type Referencia,
} from "./foundation.ts";

type Status = Readonly<{ status: string; nome?: string }>;
export type ObservacaoStatus = Fato<Status & { readonly instante: Instante }>;

// A inclusão pontual é declarada pelo produtor. null reserva a fronteira.
type Extremo = Readonly<{ instante: Instante; incluido: boolean | null }>;
export type LinhaStatus = Fato<
  Status &
    Readonly<{
      grade: string;
      inicio: Extremo;
      fim: Extremo;
      modoTemporal: string | null;
      etapa: string | null;
      nextStageId: number | null;
    }>
>;

export type GradeQualificada =
  | Readonly<{ estado: "ausente"; fonte: string; referencia: Referencia }>
  | Readonly<{ estado: "presente"; grade: string; linhas: readonly LinhaStatus[] }>;

export type ConsultaStatus = Readonly<{
  observacao: ObservacaoStatus;
  corte: Referencia;
  catalogo: GradeQualificada;
}>;

export type ClassificacaoConsume =
  | Readonly<{ etapa: "assignment"; contexto: "triage" | "mapping" }>
  | Readonly<{ etapa: "triage" | "mapping" | "development" | "homologation"; contexto: null }>;

export type MotivoExclusao =
  | "fronteira-indeterminada"
  | "sem-evidencia"
  | "modo-exterior"
  | "classificacao-nao-demonstrada"
  | "evidencia-contraditoria";

// Segmento elementar máximo com classificação e provas constantes.
export type SegmentoDeSustentacao = Readonly<{
  intervalo: Janela;
  classificacao: ClassificacaoConsume;
  provas: readonly string[];
}>;

export type RegiaoExcluida = Readonly<{
  intervalo: Janela;
  motivo: MotivoExclusao;
}>;

// Partição do horizonte examinado: segmentos sustentados e regiões excluídas.
export type SustentacaoIntervalar = Readonly<{
  segmentos: readonly SegmentoDeSustentacao[];
  excluidos: readonly RegiaoExcluida[];
}>;

export type ContextoTemporalStatus = ClassificacaoConsume &
  Readonly<{
    modo: "consume";
    observacao: ObservacaoStatus;
    corte: Referencia;
    provas: readonly LinhaStatus[];
    // Extensão temporal demonstrada pelas provas disponíveis. Não é vigência oficial.
    // extensao reúne todas as regiões conexas sustentadas; componente é a que contém
    // o instante consultado; suporte é o maior subintervalo uniforme dentro dela;
    // uniforme só é falso quando há variação demonstrada, nunca por desconhecimento.
    extensao: readonly Janela[];
    componente: Janela;
    suporte: Janela;
    uniforme: boolean;
    // Sustentação por segmento: preserva quais provas sustentam cada trecho e por
    // que os demais foram excluídos. Não declara vigência nem estabilidade oficiais.
    sustentacao: SustentacaoIntervalar;
  }>;

export type ResultadoStatus = Operacao<
  Readonly<{
    conhecimento: Conhecimento<ContextoTemporalStatus>;
    entrada: ConsultaStatus;
    excluidas: readonly string[];
  }>
>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function chave(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function status(x: unknown): x is Status & Record<string, unknown> {
  return objeto(x) && chave(x.status) && (x.nome === undefined || chave(x.nome));
}
function observacao(x: unknown): x is ObservacaoStatus["conteudo"] {
  return status(x) && instante(x.instante);
}
function extremo(x: unknown): x is Extremo {
  return (
    objeto(x) && instante(x.instante) && (x.incluido === null || typeof x.incluido === "boolean")
  );
}
function linha(x: unknown): x is LinhaStatus["conteudo"] {
  return (
    status(x) &&
    chave(x.grade) &&
    extremo(x.inicio) &&
    extremo(x.fim) &&
    x.inicio.instante < x.fim.instante &&
    (x.modoTemporal === null || chave(x.modoTemporal)) &&
    (x.etapa === null || chave(x.etapa)) &&
    (x.nextStageId === null ||
      (typeof x.nextStageId === "number" &&
        Number.isSafeInteger(x.nextStageId) &&
        x.nextStageId > 0))
  );
}

export function consultaValida(x: unknown): x is ConsultaStatus {
  if (
    !objeto(x) ||
    !referencia(x.corte) ||
    !fato(x.observacao, observacao) ||
    !chave(x.observacao.identidade) ||
    !objeto(x.catalogo)
  )
    return false;
  const g = x.catalogo;
  if (g.estado === "ausente") return chave(g.fonte) && referencia(g.referencia) && !("linhas" in g);
  if (g.estado !== "presente" || !chave(g.grade) || !Array.isArray(g.linhas)) return false;
  const ids = new Set([x.observacao.identidade]);
  for (const l of g.linhas) {
    if (!fato(l, linha) || !chave(l.identidade) || ids.has(l.identidade)) return false;
    ids.add(l.identidade);
  }
  return true;
}
