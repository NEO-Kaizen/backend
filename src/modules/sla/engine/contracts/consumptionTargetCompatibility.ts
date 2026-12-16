import type { Conhecimento, Referencia } from "./foundation.ts";

export type DimensaoDeCompatibilidade =
  | "solicitacao"
  | "ciclo"
  | "execucao"
  | "politica"
  | "versao"
  | "instante"
  | "unidade"
  | "precisao"
  | "integridade"
  | "suficiencia"
  | "proveniencia";

export type ReferenciasDaAvaliacao = Readonly<{
  solicitacao: string;
  ciclo?: string;
  execucao?: string;
  politica: string;
  versao: string;
  instanteDeAvaliacao: number;
  corte: Referencia;
  unidade: "ms";
  precisao: "ms";
}>;

export type EvidenciaDaCompatibilidade = Readonly<{
  origem: "consumo" | "alvo";
  referencia: ReferenciasDaAvaliacao;
  proveniencia: readonly string[];
  conhecimento: Conhecimento<null>["estado"];
  /** Identidade da execução que produziu o resultado. null = insuficiente; ausente = não fornecida. */
  execucao?: string | null;
}>;

export type QualificacaoDaDimensao = "demonstrada" | "declarada" | "desconhecida" | "incompativel";

export type DeclaracaoDeCompatibilidade = Readonly<{
  dimensoes: Readonly<Partial<Record<DimensaoDeCompatibilidade, QualificacaoDaDimensao>>>;
  autoridade: string;
}>;

export type EntradaCompatibilidade = Readonly<{
  consumo: EvidenciaDaCompatibilidade;
  alvo: EvidenciaDaCompatibilidade;
  declaracao?: DeclaracaoDeCompatibilidade;
}>;

export type ResultadoDaDimensao = Readonly<{
  dimensao: DimensaoDeCompatibilidade;
  resultado: "compativel" | "incompativel" | "insuficiente";
  fundamento: string;
}>;

export type ResultadoCompatibilidade = Readonly<{
  estado: Conhecimento<null>["estado"];
  dimensoes: readonly ResultadoDaDimensao[];
  limitacoes: readonly string[];
  proveniencia: Readonly<{
    consumo: readonly string[];
    alvo: readonly string[];
    declaracao: string | null;
  }>;
}>;
