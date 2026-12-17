import type { Conhecimento } from "./foundation.ts";
import type { LinhaDeAvaliacao } from "../../slaEvaluation.repository.ts";

/** Resultado persistido, projetado para leitura. Não recalcula SLA. */
export type ResultadoDisponibilizado = Readonly<{
  evaluationId: string;
  solicitacao: string;
  cicloRef: string | null;
  execucaoRef: string;
  policyVersionId: number | null;
  knowledgeState: LinhaDeAvaliacao["knowledge_state"];
  publicavel: boolean;
  instanteAvaliacao: number;
  corte: number;
  supersededBy: string | null;
  consolidadoEm: number | null;
  proveniencia: readonly string[];
}>;

export type ConsultaDeDisponibilizacao = Readonly<{
  solicitacao: string;
  execucaoRef?: string;
  instanteDaConsulta: number;
  corteDaConsulta: number;
  autorizado: boolean;
  custodia: string | null;
}>;

export type EstadoDeDisponibilidade =
  | "valido-atual"
  | "desatualizado"
  | "insuficiente"
  | "divergente"
  | "inexistente"
  | "nao-autorizado";

export type ResultadoDaDisponibilizacao = Readonly<{
  estado: EstadoDeDisponibilidade;
  avaliacao?: ResultadoDisponibilizado;
  /** Todas as representações, sem reclassificação retroativa. */
  historico: readonly ResultadoDisponibilizado[];
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
  proveniencia: readonly string[];
}>;
