import type { Conhecimento, Janela } from "./foundation.ts";

/** Parâmetros explícitos; nenhum default operacional é assumido. */
export type ParametrosDeSelecao = Readonly<{
  agora: number;
  horizonteEmMs: number;
  expediente?: readonly Janela[];
  pagina?: Readonly<{ visualizadas: readonly string[]; proximaPagina: readonly string[] }>;
}>;

export type AvaliacaoAnterior = Readonly<{
  instanteDeAvaliacao: number;
  validoAte: number;
  condicoes: readonly string[];
}>;

export type EventoModificador = Readonly<{
  identidade: string;
  solicitacao: string;
  instante: number;
  tipo: "status" | "prioridade" | "pausa" | "politica" | "calendario";
}>;

export type SolicitacaoParaProcessar = Readonly<{
  solicitacao: string;
  /** Próximo marco temporal determinável pelos componentes certificados. */
  proximaTransicaoTemporal?: number;
  condicoesAtuais: readonly string[];
  elegibilidade: "elegivel" | "suspensa" | "nao-elegivel";
  evidencia: "suficiente" | "insuficiente" | "divergente";
}>;

export type EntradaSelecao = Readonly<{
  parametros: ParametrosDeSelecao;
  solicitacoes: readonly SolicitacaoParaProcessar[];
  avaliacoes: Readonly<Record<string, AvaliacaoAnterior>>;
  eventos: readonly EventoModificador[];
}>;

export type MotivoDaCandidatura =
  "evento-modificador" | "marco-temporal" | "sobre-demanda" | "proxima-pagina" | "reconciliacao";
export type ClasseDePrioridade = "invalidacao" | "temporal" | "interativa" | "reconciliacao";
/** Recuperar resultado, aplicar transição prevista ou recalcular são coisas distintas. */
export type Modalidade = "recuperacao" | "transicao-prevista" | "recalculo";
export type Relevancia = "interativa" | "global";

export type Candidatura = Readonly<{
  solicitacao: string;
  /** Identidade determinística, compatível com deduplicação posterior. */
  identidade: string;
  motivo: MotivoDaCandidatura;
  classeDePrioridade: ClasseDePrioridade;
  instanteDeterminante: number;
  conhecimento: Conhecimento<null>["estado"];
  modalidade: Modalidade;
  relevancia: Relevancia;
  foraDaPagina: boolean;
  previsao?: Readonly<{ validaAte: number; aproveitada: false }>;
}>;

export type NaoElegivel = Readonly<{
  solicitacao: string;
  motivo:
    | "previsao-valida"
    | "fora-do-horizonte"
    | "elegibilidade"
    | "sem-necessidade-demonstrada"
    | "sem-relevancia";
}>;

export type ResultadoSelecao = Readonly<{
  candidaturas: readonly Candidatura[];
  naoElegiveis: readonly NaoElegivel[];
  necessitaReconciliacao: boolean;
  dentroDoExpediente: boolean | null;
  limitacoes: readonly string[];
}>;
