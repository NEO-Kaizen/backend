import type { Conhecimento, Janela, Referencia } from "./foundation.ts";

/** Intervalo de expediente semanal. `diaDaSemana` segue ISO-8601: 1 = segunda … 7 = domingo. */
export type HorarioDaGrade = Readonly<{
  diaDaSemana: number;
  /** "HH:mm" */
  inicio: string;
  /** "HH:mm", estritamente posterior ao início no mesmo dia. */
  fim: string;
}>;

/** Feriado já qualificado pela autoridade competente. O motor não decide território. */
export type FeriadoQualificado = Readonly<{
  /** Data civil "AAAA-MM-DD". */
  data: string;
  identidade: string;
  referencia: Referencia;
}>;

/**
 * Calendário previamente qualificado. `versao` e `identidade` vêm do vínculo
 * existente (FND-004); a grade e os feriados são os efetivamente aplicáveis.
 */
export type CalendarioQualificado = Readonly<{
  identidade: string;
  versao: string;
  timezone: string;
  grade: readonly HorarioDaGrade[];
  feriados: readonly FeriadoQualificado[];
}>;

export type EntradaJornadaUtil = Readonly<{
  janela: Janela;
  calendario?: CalendarioQualificado;
}>;

export type MotivoDaLacuna =
  | "sem-calendario"
  | "fuso-invalido"
  | "conversao-ambigua"
  | "conversao-inexistente"
  | "cobertura-parcial";

export type LacunaDeCalendario = Readonly<{
  motivo: MotivoDaLacuna;
  /** Data civil afetada, quando conhecida. */
  data?: string;
  /** Intervalo absoluto somente quando demonstrado. */
  intervalo?: Janela;
}>;

export type JornadaUtil = Readonly<{
  janela: Janela;
  timezone: string | null;
  /** Intervalos úteis, normalizados, dentro da cobertura. */
  intervalos: readonly Janela[];
  /** Feriados aplicados, por identidade (um dia é excluído uma única vez). */
  feriadosAplicados: readonly string[];
  /** Datas civis cobertas com zero jornada útil. */
  diasSemJornada: readonly string[];
  /** Parte da janela efetivamente examinada. */
  cobertura: readonly Janela[];
  lacunas: readonly LacunaDeCalendario[];
  /** Vocabulário de Conhecimento; não é política universal de precedência. */
  estado: Conhecimento<null>["estado"];
  proveniencia: Readonly<{
    calendario: string | null;
    versao: string | null;
    grade: number;
    feriados: readonly string[];
  }>;
}>;
