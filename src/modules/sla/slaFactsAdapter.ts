import {
  instante,
  janela,
  referencia,
  type Janela,
  type Operacao,
  type Referencia,
} from "./engine/contracts/foundation.ts";
import type {
  LoteDeObservacoes,
  ObservacaoOperacional,
} from "./engine/contracts/operationalFacts.ts";

/** Registro representativo de uma linha de auditoria/transição de Status existente. */
export type RegistroDeStatus = Readonly<{
  auditoria: string;
  protocolo: string;
  acao: "transicao" | "reabertura" | "snapshot";
  ocorridoEm?: number;
  disponivelEm: number;
  escritor?: string;
  statusAnterior?: string;
  statusNovo?: string;
  referencia: Referencia;
}>;

export type EntradaAdaptacao = Readonly<{
  solicitacao: string;
  corte: Referencia;
  janela: Janela;
  registros: readonly RegistroDeStatus[];
  cobertura?: Readonly<{
    evidencia: string;
    referencia: Referencia;
    conhecida: readonly Janela[];
    completa: readonly Janela[];
  }>;
}>;

export type ResultadoAdaptacao = Readonly<{
  lote: Extract<LoteDeObservacoes, { estado: "presente" }>;
  /** Registros recebidos que não puderam ser qualificados; nunca convertidos por suposição. */
  naoQualificados: readonly string[];
  limitacoes: readonly string[];
}>;

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function registroValido(x: unknown): x is RegistroDeStatus {
  return (
    objeto(x) &&
    texto(x.auditoria) &&
    texto(x.protocolo) &&
    (x.acao === "transicao" || x.acao === "reabertura" || x.acao === "snapshot") &&
    instante(x.disponivelEm) &&
    referencia(x.referencia) &&
    (x.ocorridoEm === undefined || instante(x.ocorridoEm)) &&
    (x.escritor === undefined || texto(x.escritor)) &&
    (x.statusAnterior === undefined || texto(x.statusAnterior)) &&
    (x.statusNovo === undefined || texto(x.statusNovo))
  );
}

/**
 * Adapta registros operacionais existentes para `LoteDeObservacoes`.
 * Não lê banco, não fabrica acontecimentos e não atesta completude.
 */
export function adaptarRegistrosDeStatus(entrada: EntradaAdaptacao): Operacao<ResultadoAdaptacao> {
  if (
    !objeto(entrada) ||
    !texto(entrada.solicitacao) ||
    !referencia(entrada.corte) ||
    !janela(entrada.janela).ok ||
    !Array.isArray(entrada.registros)
  ) {
    return { ok: false, motivo: "entrada de adaptação inválida" };
  }
  for (const r of entrada.registros)
    if (!registroValido(r)) return { ok: false, motivo: "registro estruturalmente inválido" };
  if (entrada.cobertura !== undefined) {
    const c = entrada.cobertura;
    if (
      !objeto(c) ||
      !texto(c.evidencia) ||
      !referencia(c.referencia) ||
      !Array.isArray(c.conhecida) ||
      c.conhecida.some((j) => !janela(j).ok) ||
      !Array.isArray(c.completa) ||
      c.completa.some((j) => !janela(j).ok)
    ) {
      return { ok: false, motivo: "cobertura inválida" };
    }
  }

  const naoQualificados: string[] = [];
  const limitacoes: string[] = [];
  const observacoes: ObservacaoOperacional[] = [];
  for (const r of entrada.registros) {
    if (r.protocolo !== entrada.solicitacao) {
      naoQualificados.push("outra-solicitacao:" + r.auditoria);
      continue;
    }
    if (r.referencia.asOf > entrada.corte.asOf || r.disponivelEm > entrada.corte.asOf) {
      limitacoes.push("indisponivel-no-corte:" + r.auditoria);
      continue;
    }
    if (r.ocorridoEm === undefined || r.acao === "snapshot") {
      naoQualificados.push("snapshot-sem-evidencia:" + r.auditoria);
      continue;
    }
    if (r.ocorridoEm > entrada.corte.asOf) {
      limitacoes.push("futuro:" + r.auditoria);
      continue;
    }
    if (r.escritor === undefined) {
      naoQualificados.push("escritor-ausente:" + r.auditoria);
      continue;
    }
    if (r.statusNovo === undefined) {
      naoQualificados.push("status-ausente:" + r.auditoria);
      continue;
    }
    observacoes.push({
      registro: "audit:" + r.auditoria + ":" + r.referencia.revisao,
      fato: {
        identidade: "audit:" + r.auditoria,
        referencia: r.referencia,
        conteudo: {
          solicitacao: r.protocolo,
          escritor: r.escritor,
          contexto: r.acao,
          tipo: "transicao",
          ...(r.statusAnterior === undefined ? {} : { origem: r.statusAnterior }),
          destino: r.statusNovo,
          efetivo: r.ocorridoEm,
        },
      },
    });
  }
  observacoes.sort((a, b) =>
    a.fato.identidade < b.fato.identidade
      ? -1
      : a.fato.identidade > b.fato.identidade
        ? 1
        : a.registro < b.registro
          ? -1
          : a.registro > b.registro
            ? 1
            : 0,
  );
  const lote: Extract<LoteDeObservacoes, { estado: "presente" }> = {
    solicitacao: entrada.solicitacao,
    corte: entrada.corte,
    janela: entrada.janela,
    fonte: "audit_history",
    estado: "presente",
    observacoes,
    precedencias: [],
    ...(entrada.cobertura === undefined ? {} : { cobertura: entrada.cobertura }),
  };
  return {
    ok: true,
    valor: {
      lote,
      naoQualificados: [...new Set(naoQualificados)].sort(),
      limitacoes: [...new Set(limitacoes)].sort(),
    },
  };
}
