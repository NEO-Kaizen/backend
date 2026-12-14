import type { Janela, Referencia } from "./foundation.ts";
import type { ClassificacaoConsume } from "./statusMetadata.ts";

/**
 * Proveniência transportada. Cada registro mantém a identidade da evidência de
 * origem e sua referência; o significado vem do contrato que a produziu.
 * O transporte não adquire autoridade para produzir nem validar a informação.
 */

export type ProvenienciaDeMudanca = Readonly<{
  /** Identidade histórica usada pela trajetória (06). */
  acontecimento: string;
  /** Identidade versionada do fato (03). */
  identidade: string;
  referencia: Referencia;
  escritor?: string;
  contexto?: string;
}>;

export type ProvenienciaDePrecedencia = Readonly<{
  antes: string;
  depois: string;
  rotulo: string;
  referencia: Referencia;
}>;

export type ProvenienciaDeInterpretacao = Readonly<{
  /** Identidade da evidência de interpretação no consumidor (06). */
  evidencia: string;
  status: string;
  /** Identidade da observação de Status (05). */
  identidade: string;
  /** Corte usado pela interpretação (05). */
  referencia: Referencia;
  provas: readonly string[];
  classificacao: ClassificacaoConsume;
}>;

export type ProvenienciaDaNormalizacao = Readonly<{
  /** Estado de conhecimento da fonte, preservado sem conversão. */
  estado: "determinado" | "ausente" | "insuficiente" | "divergente" | "parcial";
  mudancas: readonly ProvenienciaDeMudanca[];
  /** Associações que não puderam ser transportadas, com o motivo por identidade. */
  naoTransportadas: readonly string[];
}>;

export type ProvenienciaDoTrajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  mudancas: readonly ProvenienciaDeMudanca[];
  precedencias: readonly ProvenienciaDePrecedencia[];
  interpretacoes: readonly ProvenienciaDeInterpretacao[];
  naoTransportadas: readonly string[];
}>;
