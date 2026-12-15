import type { Conhecimento, Janela, Referencia } from "./foundation.ts";
import type { ModoDeSla } from "./temporalEffects.ts";

/** Linha de grade qualificada. `nome`, `core` e ordem são informativos e não classificam. */
export type LinhaDeGradeQualificada = Readonly<{
  status: string;
  nome?: string;
  core?: boolean;
  modo: ModoDeSla;
  vigencia: Janela;
  referencia: Referencia;
  revisao: string;
  terminalidade: "terminal" | "nao-terminal" | "desconhecida";
  pausaOperacional: boolean;
}>;

export type EntradaModo = Readonly<{
  status: string;
  instante: number;
  corte: Referencia;
  referenciaDaGrade: string;
  completudeDaGrade: "comprovada" | "nao-demonstrada";
  grade: readonly LinhaDeGradeQualificada[];
}>;

export type ClassificacaoDeModo = Readonly<{
  status: string;
  modo: ModoDeSla;
  vigencia: Janela;
  referencia: Referencia;
  revisao: string;
  terminalidade: "terminal" | "nao-terminal" | "desconhecida";
  pausaOperacional: boolean;
  proveniencia: readonly string[];
}>;

export type ResultadoModo = Readonly<{
  conhecimento: Conhecimento<ClassificacaoDeModo>;
  entrada: EntradaModo;
  candidatas: readonly string[];
  limitacoes: readonly string[];
}>;
