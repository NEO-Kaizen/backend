import type { Conhecimento, Janela, Referencia } from "./foundation.ts";
import type { ClassificacaoConsume } from "./statusMetadata.ts";

/**
 * Modos de SLA conforme SLA-ARQ-DET-010-MOTOR M2–M4, referência documental
 * sujeita à autoridade de Produto. O componente não decide a grade.
 */
export type ModoDeSla =
  | "consume" | "pause" | "wait" | "close_cycle_wait" | "close_cycle" | "close_terminal" | "none";

/** Trecho de ocupação já qualificado (saída de 06; não reinterpretado). */
export type TrechoQualificado = Readonly<{
  identidade: string;
  intervalo: Janela;
  status: string;
  classificacao: ClassificacaoConsume;
  modo: ModoDeSla;
  provas: readonly string[];
}>;

/** Suspensão previamente qualificada (ledger RF14, pausa de Status ou outra fonte autorizada). */
export type SuspensaoQualificada = Readonly<{
  identidade: string;
  intervalo: Janela;
  motivo: string;
  referencia: Referencia;
  origem: "ledger-manual" | "status" | "outra";
  ciclo?: string;
  autoridade?: string;
  /** Aberta: sem término efetivo; `conhecidaAte` só existe com continuidade comprovada. */
  aberta?: boolean;
  conhecidaAte?: number;
}>;

export type JanelaDeCiclo = Readonly<{ identidade: string; janela: Janela }>;

export type EntradaEfeitos = Readonly<{
  janela: Janela;
  corte: Referencia;
  trechos: readonly TrechoQualificado[];
  suspensoes?: readonly SuspensaoQualificada[];
  /** Janela do ciclo qualificada externamente. Sem ela, pertencimento não é afirmado. */
  ciclo?: JanelaDeCiclo;
  /** Cobertura atestada do histórico de suspensões. Sem ela, lista vazia não prova ausência. */
  coberturaDeSuspensoes?: readonly Janela[];
}>;

export type EfeitoTemporal = Readonly<{
  tipo: "encerramento-ciclo" | "encerramento-terminal" | "espera";
  intervalo: Janela;
  modo: ModoDeSla;
  fontes: readonly string[];
  ciclo?: string;
}>;

/**
 * Incompatibilidade de ocupação. `modo` e `classificacao` comprometem os efeitos
 * da região; `identidade` apenas explicita que a compatibilidade não foi
 * demonstrada (Status distinto com mesma classificação e modo).
 */
export type Incompatibilidade = Readonly<{
  tipo: "modo" | "classificacao" | "identidade";
  registros: readonly [string, string];
  regiao: Janela;
  efeitosComprometidos: readonly string[];
}>;

/**
 * Camadas separadas de propósito: atividade, pausa de Status, suspensão,
 * espera e encerramentos não são reduzidas a uma classificação única.
 * Nenhuma duração de consumo é produzida.
 */
export type EfeitosQualificados = Readonly<{
  janela: Janela;
  atividade: readonly Janela[];
  pausa: readonly Janela[];
  suspensao: readonly Janela[];
  atividadeEfetiva: readonly Janela[];
  espera: readonly Janela[];
  encerramentos: readonly EfeitoTemporal[];
  ciclo: readonly Janela[];
  cobertura: readonly Janela[];
  /** Regiões em que a ocupação não é compatível; não recebem efeito determinado. */
  regioesConflitantes: readonly Janela[];
  incompatibilidades: readonly Incompatibilidade[];
  /** O que não pôde ser afirmado, com motivo e identidade. */
  naoQualificado: readonly string[];
  estado: Conhecimento<null>["estado"];
  proveniencia: Readonly<{
    modos: readonly ModoDeSla[];
    suspensoes: readonly string[];
    ciclo: string | null;
  }>;
}>;
