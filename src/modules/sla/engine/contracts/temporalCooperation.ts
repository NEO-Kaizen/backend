import type { Janela, Referencia } from "./foundation.ts";
import type { ContextoTemporalStatus } from "./statusMetadata.ts";
import type { Trajeto } from "./statusTrajectory.ts";
import type { CalendarioQualificado, JornadaUtil } from "./calendar.ts";
import type {
  EfeitosQualificados,
  JanelaDeCiclo,
  SuspensaoQualificada,
} from "./temporalEffects.ts";
import type { Medida } from "./temporalMeasure.ts";
import type { AcontecimentoDeExecucao } from "./executionIdentity.ts";

/** Evidência qualificada de identidade da execução, derivável por EXE-001. */
export type EvidenciaDeIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  acontecimentos: readonly AcontecimentoDeExecucao[];
  referenciaDeReabertura?: string;
  ultimaReabertura?: number;
  coberturaDeAcontecimentos: "comprovada" | "nao-demonstrada";
}>;

/** Compatibilidade entre produtores é premissa externa declarada, nunca inferida. */
export type CompatibilidadeDeclarada = Readonly<{
  id: string;
  grupo: string;
  procedencia: string;
  evidencias: readonly [string, ...string[]];
}>;

export type EntradaCooperacao = Readonly<{
  trajeto: Trajeto;
  /** Associação explícita entre a evidência de interpretação usada por 06 e o resultado real de 05. */
  interpretacoes: readonly Readonly<{ evidencia: string; contexto: ContextoTemporalStatus }>[];
  suspensoes: readonly SuspensaoQualificada[];
  ciclo?: JanelaDeCiclo;
  coberturaDeSuspensoes: readonly Janela[];
  calendario: CalendarioQualificado;
  janelaDeMedida: Janela;
  compatibilidade: CompatibilidadeDeclarada;
  /** Identidade qualificada da execução; ausente não é pertencimento presumido. */
  identidade?: EvidenciaDeIdentidade;
}>;

export type ProvenienciaDaCooperacao = Readonly<{
  trajeto: Readonly<{ solicitacao: string; janela: Janela; corte: Referencia }>;
  trechos: readonly Readonly<{
    identidade: string;
    origem: Janela;
    modo: string;
    provas: readonly string[];
  }>[];
  perdas: readonly string[];
  qualificacoes: readonly string[];
  execucao: Readonly<{
    identidade: string | null;
    pertencimento: "demonstrado" | "insuficiente" | "contraditorio";
    evidencias: readonly string[];
  }>;
}>;

export type ResultadoCooperacao = Readonly<{
  janelaDeMedida: Janela;
  efeitos: EfeitosQualificados;
  jornada: JornadaUtil;
  atividade: readonly Janela[];
  util: readonly Janela[];
  suspensao: readonly Janela[];
  medida?: Medida;
  estadoMedida?: "determinado" | "parcial" | "insuficiente" | "divergente" | "ausente";
  conhecimento: "determinado" | "parcial" | "divergente" | "insuficiente";
  proveniencia: ProvenienciaDaCooperacao;
  limitacoes: readonly string[];
}>;
