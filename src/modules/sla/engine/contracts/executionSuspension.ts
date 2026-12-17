import type { Conhecimento, Janela, Referencia } from "./foundation.ts";
import type { IdentidadeDeExecucao } from "./executionIdentity.ts";
import type { SuspensaoQualificada } from "./temporalEffects.ts";

/** Referência qualificada de pertencimento; não é identidade histórica certificada. */
export type ReferenciaDePertenca = Readonly<{
  solicitacao: string;
  ciclo: string;
  execucao: string;
  evidencia: readonly [string, ...string[]];
}>;

export type SuspensaoAssociavel = Readonly<{
  suspensao: SuspensaoQualificada;
  pertenca?: ReferenciaDePertenca;
}>;

export type EntradaAssociacao = Readonly<{
  execucao: IdentidadeDeExecucao;
  corte: Referencia;
  suspensoes: readonly SuspensaoAssociavel[];
  /** Cobertura atestada do histórico de suspensões. */
  coberturaDeSuspensoes?: readonly Janela[];
}>;

export type SuspensaoDaExecucao = Readonly<{
  identidade: string;
  /** Recorte do intervalo original pela execução e pelo corte. */
  intervalo: Janela;
  original: Janela;
  motivo: string;
  referencia: Referencia;
  origem: SuspensaoQualificada["origem"];
  estado: "vigente" | "encerrada";
}>;

export type ResultadoAssociacao = Readonly<{
  /** Execução recebida, preservada sem alteração. */
  execucao: IdentidadeDeExecucao;
  associadas: readonly SuspensaoDaExecucao[];
  /** União das suspensões associadas, recortada pela execução. */
  composicao: readonly Janela[];
  naoPertencentes: readonly string[];
  exteriores: readonly string[];
  insuficientes: readonly string[];
  divergentes: readonly string[];
  excluidas: readonly string[];
  cobertura: readonly Janela[];
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
  proveniencia: Readonly<{
    execucao: string;
    suspensoes: readonly string[];
    composicao: readonly string[];
  }>;
}>;
