import type { Conhecimento, Referencia } from "./foundation.ts";

/** Meta candidata da matriz de SLA. A prioridade vem qualificada de fora (D08). */
export type MetaCandidata = Readonly<{
  identidade: string;
  versaoDaPolitica: string;
  etapa: string;
  contexto?: string;
  prioridade: number;
  minutos: number;
  referencia: Referencia;
  aplicabilidade: "aplicavel" | "exterior" | "desconhecida";
}>;

/** Prazo manual ou override: aplicabilidade e prevalência não são presumidas. */
export type SubstitutoDeMeta = Readonly<{
  tipo: "prazo-manual" | "override";
  minutos: number;
  estado: "aplicavel" | "ausente-comprovado" | "desconhecido" | "exterior";
  referencia: Referencia;
  /** Execução de origem qualificada (EXE-001). */
  execucao?: string;
  /** Pertencimento qualificado à execução avaliada. */
  pertencimento?: "pertencente" | "exterior" | "desconhecido";
}>;

/** Vínculo recebido de FND-004; a prioridade aplicável é qualificada externamente. */
export type VinculoQualificado = Readonly<{
  versaoDaPolitica: string;
  etapa: string;
  contexto?: string;
  prioridade?: number;
  /** A aplicabilidade histórica é qualificada externamente (D08). */
  prioridadeQualificada?: boolean;
  referencia: Referencia;
}>;

export type EntradaAlvo = Readonly<{
  solicitacao: string;
  ciclo?: string;
  corte: Referencia;
  vinculo: VinculoQualificado;
  metas: readonly MetaCandidata[];
  substitutos?: readonly SubstitutoDeMeta[];
  /** Completude do conjunto de metas é qualificação externa, não inferida. */
  completudeDasMetas: "comprovada" | "nao-demonstrada";
  /** Cobertura dos substitutos (prazo manual/override) também é externa. */
  coberturaDeSubstitutos: "comprovada" | "nao-demonstrada";
  /** Identidade qualificada da execução (EXE-001), quando disponível. */
  execucao?: string;
  /** Camadas substitutivas qualificadas (override, prazo manual). */
  camadas?: readonly CamadaDeMeta[];
  /** Limites da meta manual, quando aplicáveis. */
  limitesDaManual?: LimitesDaManual;
}>;

export type AlvoDeterminado = Readonly<{
  solicitacao: string;
  versaoDaPolitica: string;
  etapa: string;
  contexto: string | null;
  prioridade?: number;
  meta?: Readonly<{ identidade: string; minutos: number; referencia: Referencia }>;
  alvoEmMs: number;
}>;

export type ResultadoAlvo = Readonly<{
  conhecimento: Conhecimento<AlvoDeterminado>;
  entrada: EntradaAlvo;
  candidatas: readonly string[];
  limitacoes: readonly string[];
}>;

export type CompatibilidadeConsumoAlvo = Readonly<{
  solicitacao: boolean;
  ciclo: boolean;
  politica: boolean;
  versao: boolean;
  prioridade: boolean;
  unidade: boolean;
  calendario: boolean;
  duracao: boolean;
  corte: boolean;
  proveniencia: boolean;
  /** Declaração externa; não substitui verificação estrutural. */
  autoridade: string;
}>;

export type SaldoCondicionado = Readonly<{
  conhecimento: Conhecimento<null>["estado"];
  alvoEmMs?: number;
  consumoEmMs?: number;
  saldoEmMs?: number;
  comparacao?: "inferior" | "igual" | "superior";
  limitacoes: readonly string[];
  proveniencia: Readonly<{
    alvo: string;
    versao?: string;
    prioridade?: number;
    meta?: string;
    consumo: string;
    compatibilidade: string;
  }>;
}>;

/** Camada de meta qualificada (override, prazo manual ou exceção declarada). */
export type CamadaDeMeta = Readonly<{
  tipo: "override" | "prazo-manual";
  minutos: number;
  estado: "aplicavel" | "ausente-comprovado" | "exterior" | "desconhecido";
  referencia: Referencia;
  contexto?: string;
  /** Execução de origem qualificada (EXE-001). */
  execucao?: string;
  /** Pertencimento qualificado à execução avaliada. */
  pertencimento?: "pertencente" | "exterior" | "desconhecido";
}>;

export type LimitesDaManual = Readonly<
  | { estado: "conhecidos"; minutosMin: number; minutosMax: number }
  | { estado: "nao-aplicaveis" }
  | { estado: "desconhecidos" }
>;

export type EntradaMetaEfetiva = Readonly<{
  alvo: EntradaAlvo;
  /** Identidade da execução avaliada, produzida por EXE-001. */
  execucao?: string;
  camadas?: readonly CamadaDeMeta[];
  /** Contexto normativo, por exemplo "distribuicao". */
  contexto?: string;
  limitesDaManual?: LimitesDaManual;
}>;

export type MetaEfetiva = Readonly<{
  alvoEmMs: number;
  camada: "override" | "prazo-manual" | "matriz";
  versaoDaPolitica: string;
  prioridade?: number;
  meta?: Readonly<{ identidade: string; minutos: number; referencia: Referencia }>;
  matrizEmMs?: number;
  manualEmMs?: number;
  overrideEmMs?: number;
  proveniencia: readonly string[];
  limitacoes: readonly string[];
}>;

export type ResultadoMetaEfetiva = Readonly<{
  conhecimento: Conhecimento<MetaEfetiva>;
  entrada: EntradaMetaEfetiva;
  limitacoes: readonly string[];
}>;
