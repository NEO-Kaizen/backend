import type { Conhecimento, Referencia } from "./foundation.ts";
import type { CompatibilidadeConsumoAlvo, EntradaAlvo } from "./targetResolution.ts";
import type { ResultadoCooperacao } from "./temporalCooperation.ts";
import type { ReferenciasDaAvaliacao } from "./consumptionTargetCompatibility.ts";

export type EncerramentoDaExecucao = Readonly<{ instante: number; referencia: Referencia }>;

export type EntradaAvaliacao = Readonly<{
  consumo: ResultadoCooperacao;
  alvo: EntradaAlvo;
  compatibilidade: CompatibilidadeConsumoAlvo;
  referencias: Readonly<{ consumo: ReferenciasDaAvaliacao; alvo: ReferenciasDaAvaliacao }>;
  encerramento?: EncerramentoDaExecucao;
}>;

export type ClassificacaoSla = "em-curso" | "no-limite" | "violado" | "cumprido";

export type AvaliacaoDeterminada = Readonly<{
  consumoEmMs: number;
  alvoEmMs: number;
  saldoEmMs: number;
  percentual: number;
  comparacao: "inferior" | "igual" | "superior";
  classificacao: ClassificacaoSla;
  meta: Readonly<{ identidade: string; camada: string }>;
  proveniencia: readonly string[];
}>;

export type ResultadoAvaliacao = Readonly<{
  conhecimento: Conhecimento<AvaliacaoDeterminada>;
  entrada: EntradaAvaliacao;
  limitacoes: readonly string[];
}>;
