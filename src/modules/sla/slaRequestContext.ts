import type { Knex } from "knex";
import {
  instante,
  referencia,
  type Conhecimento,
  type Operacao,
  type Referencia,
} from "./engine/contracts/foundation.ts";

/** Colunas efetivamente existentes em `requests` e pertinentes ao motor. */
export type LinhaDeSolicitacao = Readonly<{
  request_id: number;
  protocol: string;
  status_id: number | null;
  priority_id: number | null;
  reopen_ref: string | null;
  last_reopened_at: Date | string | null;
  created_at: Date | string;
}>;

export type ContextoDaSolicitacao = Readonly<{
  solicitacao: string;
  protocolo: string;
  criadaEm: number;
  statusCorrente: number | null;
  prioridadeCorrente: number | null;
  referenciaDeReabertura: string | null;
  ultimaReabertura: number | null;
  corte: Referencia;
  instanteDaAquisicao: number;
  /** Projeção corrente, não reconstrução histórica. */
  projecaoCorrente: true;
  proveniencia: readonly string[];
}>;

export type EntradaContexto = Readonly<{
  solicitacao: string;
  corte: Referencia;
  instanteDaAquisicao: number;
}>;

export type ResultadoContexto = Readonly<{
  conhecimento: Conhecimento<ContextoDaSolicitacao>;
  entrada: EntradaContexto;
  limitacoes: readonly string[];
}>;

const ms = (v: Date | string | null): number | null => {
  if (v === null) return null;
  const t = new Date(v).getTime();
  return Number.isSafeInteger(t) ? t : null;
};

/**
 * Adquire o contexto corrente de uma solicitação em uma única consulta.
 * O snapshot atual não reconstrói histórico: só é conclusivo quando o corte
 * coincide com a aquisição. Não transporta dados pessoais.
 */
export async function adquirirContextoDaSolicitacao(
  db: Knex,
  entrada: EntradaContexto,
): Promise<Operacao<ResultadoContexto>> {
  if (
    typeof entrada !== "object" ||
    entrada === null ||
    typeof entrada.solicitacao !== "string" ||
    !entrada.solicitacao.trim() ||
    !referencia(entrada.corte) ||
    !instante(entrada.instanteDaAquisicao)
  ) {
    return { ok: false, motivo: "entrada de contexto inválida" };
  }
  const limitacoes: string[] = [];
  if (entrada.corte.asOf !== entrada.instanteDaAquisicao) {
    limitacoes.push(
      entrada.corte.asOf < entrada.instanteDaAquisicao
        ? "projecao-corrente-nao-reconstroi-historico"
        : "snapshot-pode-nao-cobrir-o-corte",
    );
    return {
      ok: true,
      valor: {
        entrada,
        conhecimento: {
          estado: "insuficiente",
          lacunas: ["projeção corrente não sustenta o corte solicitado"],
        },
        limitacoes,
      },
    };
  }

  let linha: LinhaDeSolicitacao | undefined;
  try {
    linha = (await db("requests")
      .select(
        "request_id",
        "protocol",
        "status_id",
        "priority_id",
        "reopen_ref",
        "last_reopened_at",
        "created_at",
      )
      .where("protocol", entrada.solicitacao)
      .first()) as LinhaDeSolicitacao | undefined;
  } catch {
    return { ok: false, motivo: "falha de leitura da fonte" };
  }
  if (linha === undefined) {
    return {
      ok: true,
      valor: { entrada, conhecimento: { estado: "ausente", fonte: "requests" }, limitacoes },
    };
  }
  if ((linha.reopen_ref === null) !== (linha.last_reopened_at === null)) {
    return {
      ok: true,
      valor: {
        entrada,
        limitacoes: [...limitacoes, "referencias-de-reabertura-incompletas"],
        conhecimento: {
          estado: "divergente",
          evidencias: [String(linha.reopen_ref), String(linha.last_reopened_at)],
        },
      },
    };
  }
  limitacoes.push("vinculacao-de-politica-externa");
  limitacoes.push("ultima-reabertura-nao-e-historico-completo");
  if (linha.reopen_ref === null) limitacoes.push("ausencia-de-reopen-nao-prova-inexistencia");
  const criadaEm = ms(linha.created_at);
  if (criadaEm === null) {
    return {
      ok: true,
      valor: {
        entrada,
        conhecimento: {
          estado: "insuficiente",
          lacunas: ["instante de criação não representável"],
        },
        limitacoes,
      },
    };
  }
  return {
    ok: true,
    valor: {
      entrada,
      limitacoes,
      conhecimento: {
        estado: "determinado",
        valor: {
          solicitacao: entrada.solicitacao,
          protocolo: linha.protocol,
          criadaEm,
          statusCorrente: linha.status_id,
          prioridadeCorrente: linha.priority_id,
          referenciaDeReabertura: linha.reopen_ref,
          ultimaReabertura: ms(linha.last_reopened_at),
          corte: entrada.corte,
          instanteDaAquisicao: entrada.instanteDaAquisicao,
          projecaoCorrente: true,
          proveniencia: ["requests:" + linha.request_id],
        },
      },
    },
  };
}
