import type { Conhecimento } from "./foundation.ts";

/** Alteração efetivamente disponibilizada por PUB-001/002. */
export type AlteracaoDisponibilizada = Readonly<{
  identidade: string;
  solicitacao: string;
  execucaoRef?: string;
  versao: string;
  referencia: string;
  instante: number;
  impacto: "composicao" | "ordenacao" | "filtragem";
  global: boolean;
  pagina?: string;
  autorizada: boolean;
  custodia: string | null;
}>;

/** A janela é determinação documentada (60 s) e deve ser passada explicitamente, sem default. */
export type ParametrosDeComunicacao = Readonly<{
  agora: number;
  janelaDeConsolidacaoEmMs: number;
  maximoDeSolicitacoes?: number;
}>;

export type EntradaComunicacao = Readonly<{
  parametros: ParametrosDeComunicacao;
  alteracoes: readonly AlteracaoDisponibilizada[];
  escopo: Readonly<{ solicitacoes: readonly string[]; pagina?: string }>;
  ultimaSincronizacao?: number;
}>;

export type ComunicacaoConsolidada = Readonly<{
  identidade: string;
  janela: Readonly<{ inicio: number; fim: number }>;
  /** Solicitações distintas impactadas, ordenadas. */
  solicitacoes: readonly string[];
  quantidadeDeSolicitacoes: number;
  /** Identidades originais preservadas. */
  alteracoes: readonly string[];
  versoes: readonly string[];
  referencias: readonly string[];
  impacto: readonly ("composicao" | "ordenacao" | "filtragem")[];
  global: boolean;
  /** Disponibilizada pelo motor; a sincronização pelo consumidor é distinta. */
  disponibilizada: true;
  sincronizada: false;
}>;

export type MotivoDeIgnoracao =
  "nao-autorizada" | "fora-do-escopo" | "duplicada" | "sem-solicitacao" | "ja-sincronizada";

export type ResultadoComunicacao = Readonly<{
  comunicacoes: readonly ComunicacaoConsolidada[];
  ignoradas: readonly Readonly<{ identidade: string; motivo: MotivoDeIgnoracao }>[];
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
}>;
