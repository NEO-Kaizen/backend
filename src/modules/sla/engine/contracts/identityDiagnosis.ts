import type { Conhecimento, Referencia } from "./foundation.ts";

/**
 * Uma representação histórica recebida. Os campos de identidade são distintos:
 * solicitação, ciclo, registro, representação, acontecimento e revisão.
 * `assinatura` é o conteúdo normalizado fornecido pela fonte; igualdade de
 * assinatura NÃO é identidade de acontecimento.
 */
export type RepresentacaoHistorica = Readonly<{
  solicitacao: string;
  ciclo?: string;
  registro: string;
  representacao: string;
  acontecimento?: string;
  revisao?: Referencia;
  status: string;
  instanteEfetivo?: number;
  instanteDeRegistro?: number;
  disponibilidade: Referencia;
  assinatura: string;
}>;

export type AchadoDeIdentidade =
  | Readonly<{ tipo: "repetida"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "equivalente"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "mesmo-acontecimento-equivalente"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "mesmo-acontecimento-incompativel"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "distinta"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "identidade-insuficiente"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "ciclos-distintos"; registros: readonly [string, string] }>
  | Readonly<{
      tipo: "revisao-sem-prevalencia";
      registros: readonly [string, string];
      revisoes: readonly [Referencia, Referencia];
      autoridadeDeclarada?: string;
    }>
  | Readonly<{ tipo: "colisao"; identificador: string; usos: readonly string[] }>;

export type DiagnosticoDeIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  /** Reutiliza o vocabulário de Conhecimento sem inventar carga parcial temporal. */
  estado: Conhecimento<null>["estado"];
  representacoes: readonly RepresentacaoHistorica[];
  achados: readonly AchadoDeIdentidade[];
  /** Registros cuja disponibilidade é posterior ao corte. */
  excluidas: readonly string[];
}>;

export type EntradaDiagnostico = Readonly<{
  solicitacao: string;
  corte: Referencia;
  representacoes: readonly RepresentacaoHistorica[];
  /** Presença de autoridade declarada não elege vencedor. */
  autoridadeDePrevalencia?: string;
}>;
