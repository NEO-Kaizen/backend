import type { Conhecimento } from "./foundation.ts";

/** Parâmetros explícitos; nenhum default operacional é assumido. */
export type ParametrosDeCoordenacao = Readonly<{
  agora: number;
  maxConcorrencia: number;
  tamanhoDoLote: number;
  intervaloEntreLotesEmMs: number;
  esperaMaximaEmMs: number;
  reservaInterativa: number;
}>;

export type EventoTardio = Readonly<{
  identidade: string;
  ocorrencia: number;
  disponibilidade: number;
  solicitacao: string;
  execucao?: string;
}>;

export type TrabalhoDeAvaliacao = Readonly<{
  identidade: string;
  solicitacao: string;
  ciclo?: string;
  execucao?: string;
  prioridade: number;
  prioridadeHerdada?: number;
  interativo: boolean;
  enfileiradoEm: number;
  corteDasEvidencias: number;
  estado: "pendente" | "em-execucao" | "interrompido";
  modalidade: "recuperacao" | "transicao-prevista" | "recalculo";
  conhecimento: Conhecimento<null>["estado"];
}>;

export type EntradaCoordenacao = Readonly<{
  parametros: ParametrosDeCoordenacao;
  trabalhos: readonly TrabalhoDeAvaliacao[];
  eventosTardios?: readonly EventoTardio[];
}>;

export type TrabalhoSelecionado = Readonly<{
  identidade: string;
  solicitacao: string;
  prioridadeEfetiva: number;
  modalidade: TrabalhoDeAvaliacao["modalidade"];
  interativo: boolean;
  promovidoPorEspera: boolean;
  motivo: "prioridade" | "interativo" | "recuperacao";
}>;

export type ResultadoCoordenacao = Readonly<{
  selecionados: readonly TrabalhoSelecionado[];
  adiados: readonly string[];
  deduplicados: readonly string[];
  /** Trabalhos com acontecimento tardio: exigem nova avaliação e não podem ser concluídos como antes. */
  invalidados: readonly string[];
  recuperaveis: readonly string[];
  protegidos: readonly string[];
  proximoAcionamentoEm?: number;
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
}>;
