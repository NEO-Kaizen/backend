import type { Conhecimento, Referencia } from "./foundation.ts";

export type TipoDeAcontecimento =
  | "criacao"
  | "encerramento"
  | "cancelamento"
  | "reabertura"
  | "prioridade"
  | "meta"
  | "pausa"
  | "retomada";

/** Acontecimento qualificado. Instantes oficiais e referências vêm da fonte. */
export type AcontecimentoDeExecucao = Readonly<{
  identidade: string;
  tipo: TipoDeAcontecimento;
  instante: number;
  referencia: Referencia;
  /** Identidade qualificada da obrigação de SLA, quando conhecida. */
  obrigacao?: string;
  motivo?: string;
  referenciaDeReabertura?: string;
}>;

export type EntradaIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  acontecimentos: readonly AcontecimentoDeExecucao[];
  /** `requests.reopen_ref` qualificado, quando disponível. */
  referenciaDeReabertura?: string;
  /** `requests.last_reopened_at` qualificado, quando disponível. */
  ultimaReabertura?: number;
  /** Suficiência do conjunto de acontecimentos, atestada externamente. */
  coberturaDeAcontecimentos: "comprovada" | "nao-demonstrada";
  /** Precedência causal qualificada entre acontecimentos simultâneos, se houver. */
  precedenciasQualificadas?: readonly (readonly [string, string])[];
}>;

/**
 * Identidade **derivada no domínio**: não é campo físico persistido nem
 * autoridade histórica certificada. Preserva proveniência e referências.
 */
export type IdentidadeDeExecucao = Readonly<{
  solicitacao: string;
  ciclo: string;
  execucao: string;
  obrigacao: string | null;
  inicio: number;
  fim?: number;
  estado: "aberta" | "encerrada";
  proveniencia: readonly string[];
  referencias: readonly Referencia[];
}>;

export type ResultadoIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  execucoes: readonly IdentidadeDeExecucao[];
  conhecimento: Conhecimento<null>["estado"];
  excluidas: readonly string[];
  limitacoes: readonly string[];
}>;
