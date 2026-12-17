import type { Conhecimento } from "./foundation.ts";
import type { ResultadoSelecao } from "./evaluationCandidates.ts";

/** Acontecimento operacional qualificado. Fatos originais nunca são eliminados. */
export type EventoOperacional = Readonly<{
  identidade: string;
  solicitacao: string;
  execucao?: string;
  ciclo?: string;
  instante: number;
  disponivelEm?: number;
  tipo: "status" | "prioridade" | "pausa" | "politica" | "calendario" | "metadado" | "irrelevante";
  /** Para política/configuração: instante a partir do qual a alteração se aplica. */
  aplicavelEm?: number;
}>;

/** Parâmetros explícitos; nenhum default operacional é assumido. */
export type ParametrosDeAcionamento = Readonly<{
  agora: number;
  corte: number;
  janelaDeConsolidacaoEmMs: number;
  limiteDeEsperaEmMs: number;
}>;

export type EntradaAcionamento = Readonly<{
  parametros: ParametrosDeAcionamento;
  eventos: readonly EventoOperacional[];
  /** Resultado efetivo de OPS-001. */
  selecao: ResultadoSelecao;
  avaliacoes?: Readonly<Record<string, Readonly<{ instanteDeAvaliacao: number }>>>;
}>;

export type MotivoDoAcionamento =
  | "consumo"
  | "meta"
  | "classificacao"
  | "identidade"
  | "condicoes-temporais"
  | "politica"
  | "calendario"
  | "fila";
export type ModalidadeDoAcionamento = "recuperacao" | "transicao-prevista" | "recalculo";

export type Acionamento = Readonly<{
  /** Chave determinística e idempotente. */
  identidade: string;
  solicitacao: string;
  execucao?: string;
  ciclo?: string;
  motivos: readonly MotivoDoAcionamento[];
  /** Identidades dos acontecimentos originais preservadas. */
  eventos: readonly string[];
  instanteDeterminante: number;
  modalidade: ModalidadeDoAcionamento;
  conhecimento: Conhecimento<null>["estado"];
  consolidado: boolean;
}>;

export type EventoNaoAcionado = Readonly<{
  evento: string;
  motivo:
    "irrelevante" | "indisponivel" | "insuficiente" | "conflitante" | "fora-de-aplicabilidade";
}>;

export type ResultadoAcionamento = Readonly<{
  acionamentos: readonly Acionamento[];
  naoAcionados: readonly EventoNaoAcionado[];
  necessitaReconciliacao: boolean;
  limitacoes: readonly string[];
}>;
