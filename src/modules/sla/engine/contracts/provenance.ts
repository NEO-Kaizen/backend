import type { Janela, Referencia } from "./foundation.ts";
import type { ClassificacaoConsume, MotivoExclusao } from "./statusMetadata.ts";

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

export type ProvenienciaDeSegmento = Readonly<{
  intervalo: Janela;
  classificacao: ClassificacaoConsume;
  provas: readonly string[];
}>;

export type ProvenienciaDeExclusao = Readonly<{
  intervalo: Janela;
  motivo: MotivoExclusao;
}>;

/** Sustentação por segmento de uma interpretação; não é vigência oficial. */
export type ProvenienciaDeSustentacao = Readonly<{
  /** Identidade da evidência de interpretação no consumidor (06). */
  evidencia: string;
  status: string;
  segmentos: readonly ProvenienciaDeSegmento[];
  excluidos: readonly ProvenienciaDeExclusao[];
}>;

export type ProvenienciaDoTrajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  mudancas: readonly ProvenienciaDeMudanca[];
  precedencias: readonly ProvenienciaDePrecedencia[];
  interpretacoes: readonly ProvenienciaDeInterpretacao[];
  sustentacoes: readonly ProvenienciaDeSustentacao[];
  naoTransportadas: readonly string[];
}>;
