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
