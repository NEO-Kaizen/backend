import type { Knex } from "knex";
import {
  instante,
  janela,
  referencia,
  type Conhecimento,
  type Janela,
  type Operacao,
  type Referencia,
} from "./engine/contracts/foundation.ts";
import type { SuspensaoQualificada } from "./engine/contracts/temporalEffects.ts";
import { listPausesForProtocol } from "./slaPause.repository.ts";

/** Linha estrutural efetivamente existente em `sla_pauses` (RF14). */
export type LinhaDePausa = Readonly<{
  pause_id: string;
  request_id: number | string;
  reason: "requester" | "third_party";
  justification: string;
  dependency_description: string;
  supplier_name: string | null;
  external_protocol: string | null;
  status_id_at_pause: number | null;
  status_name_at_pause: string | null;
  started_at: Date | string;
  ended_at: Date | string | null;
  created_by_user_id: number | null;
  ended_by_user_id: number | null;
  resume_note: string | null;
  created_at: Date | string;
}>;

export type EntradaSuspensoes = Readonly<{
  solicitacao: string;
  corte: Referencia;
  instanteDaAquisicao: number;
  cobertura?: readonly Janela[];
}>;

export type SuspensaoAdquirida = Readonly<{
  /** Snapshot da aquisição, sem atribuir os dados de encerramento ao corte histórico. */
  registroNaAquisicao: LinhaDePausa;
  suspensao: SuspensaoQualificada;
  estadoNoCorte: "aberta" | "encerrada";
  evidencias: readonly string[];
}>;

export type ResultadoSuspensoes = Readonly<{
  conhecimento: Conhecimento<readonly SuspensaoAdquirida[]>;
  entrada: EntradaSuspensoes;
  naoQualificadas: readonly string[];
  limitacoes: readonly string[];
}>;

const ms = (v: Date | string | null | undefined): number | null => {
  if (v === null || v === undefined) return null;
  const t = new Date(v).getTime();
  return Number.isSafeInteger(t) ? t : null;
};

/**
 * Normaliza a projeção da RF14 para o contrato consumido pelo motor. Não
 * reinterpreta integridade nem escreve suspensões.
 */
function dePausaPersistida(
  p: Awaited<ReturnType<typeof listPausesForProtocol>>[number],
): LinhaDePausa {
  return {
    pause_id: p.pauseId,
    request_id: p.requestId,
    reason: p.reason,
    justification: p.justification,
    dependency_description: p.dependencyDescription,
    supplier_name: p.supplierName,
    external_protocol: p.externalProtocol,
    status_id_at_pause: p.statusAtPause?.statusId ?? null,
    status_name_at_pause: p.statusAtPause?.name ?? null,
    started_at: p.startedAt,
    ended_at: p.endedAt,
    created_by_user_id: p.createdBy?.userId ?? null,
    ended_by_user_id: p.endedBy?.userId ?? null,
    resume_note: p.resumeNote,
    created_at: p.createdAt,
  };
}

function mapear(
  l: LinhaDePausa,
  corte: Referencia,
): Readonly<{ valor?: SuspensaoAdquirida; motivo?: string }> {
  const inicio = ms(l.started_at);
  const criacao = ms(l.created_at);
  if (inicio === null || criacao === null) return { motivo: "instante-invalido:" + l.pause_id };
  if (criacao > corte.asOf) return { motivo: "indisponivel-no-corte:" + l.pause_id };
  if (inicio > corte.asOf) return { motivo: "futura:" + l.pause_id };
  const fimOriginal = ms(l.ended_at);
  if (l.ended_at !== null && fimOriginal === null)
    return { motivo: "termino-invalido:" + l.pause_id };
  if (fimOriginal !== null && fimOriginal <= inicio)
    return { motivo: "intervalo-invalido:" + l.pause_id };
  const fim = fimOriginal === null ? corte.asOf : Math.min(fimOriginal, corte.asOf);
  if (fim <= inicio) return { motivo: "sem-intervalo-no-corte:" + l.pause_id };
  const aberta = fimOriginal === null || fimOriginal > corte.asOf;
  return {
    valor: {
      registroNaAquisicao: l,
      suspensao: {
        identidade: l.pause_id,
        intervalo: { inicio, fim },
        motivo: l.reason,
        referencia: {
          origem: "sla_pauses",
          revisao: l.pause_id,
          asOf: criacao,
          precisao: "ms",
          fusoDeclarado: "UTC",
        },
        origem: "ledger-manual",
        aberta,
      },
      estadoNoCorte: aberta ? "aberta" : "encerrada",
      evidencias: ["sla_pauses:" + l.pause_id, "requests:" + l.request_id],
    },
  };
}

/**
 * Adquire as suspensões manuais da RF14 para uma solicitação. Não atribui ciclo
 * ou execução: pertencimento é responsabilidade do EXE-002.
 */
export async function adquirirSuspensoes(
  db: Knex,
  entrada: EntradaSuspensoes,
): Promise<Operacao<ResultadoSuspensoes>> {
  if (
    typeof entrada !== "object" ||
    entrada === null ||
    typeof entrada.solicitacao !== "string" ||
    !entrada.solicitacao.trim() ||
    !referencia(entrada.corte) ||
    !instante(entrada.instanteDaAquisicao) ||
    (entrada.cobertura !== undefined &&
      (!Array.isArray(entrada.cobertura) || entrada.cobertura.some((j) => !janela(j).ok)))
  ) {
    return { ok: false, motivo: "entrada de suspensões inválida" };
  }
  let linhas: LinhaDePausa[];
  try {
    linhas = (await listPausesForProtocol(entrada.solicitacao, db))
      .map(dePausaPersistida)
      .sort(
        (a, b) =>
          new Date(a.started_at).getTime() - new Date(b.started_at).getTime() ||
          a.pause_id.localeCompare(b.pause_id),
      );
  } catch {
    return { ok: false, motivo: "falha de leitura da fonte" };
  }
  const adquiridas: SuspensaoAdquirida[] = [];
  const naoQualificadas: string[] = [];
  const limitacoes: string[] = [];
  for (const l of linhas) {
    const m = mapear(l, entrada.corte);
    if (m.valor) adquiridas.push(m.valor);
    else if (m.motivo) {
      if (m.motivo.startsWith("futura:") || m.motivo.startsWith("indisponivel-no-corte:")) {
        limitacoes.push(m.motivo);
      } else naoQualificadas.push(m.motivo);
    }
  }
  if (adquiridas.some((x) => x.estadoNoCorte === "aberta")) {
    limitacoes.push("suspensao-aberta-sem-continuidade-historica-distinta");
  }
  limitacoes.push("pertencimento-ao-ciclo-externo");
  const semAtestacao = !entrada.cobertura?.some(
    (j) => j.inicio < entrada.corte.asOf && j.fim >= entrada.corte.asOf,
  );
  const conhecimento: Conhecimento<readonly SuspensaoAdquirida[]> = naoQualificadas.length
    ? { estado: "insuficiente", lacunas: [naoQualificadas[0]!, ...naoQualificadas.slice(1)] }
    : adquiridas.length
      ? { estado: "determinado", valor: adquiridas }
      : semAtestacao
        ? { estado: "insuficiente", lacunas: ["ausencia-de-suspensoes-nao-comprovada"] }
        : { estado: "determinado", valor: [] };
  return { ok: true, valor: { conhecimento, entrada, naoQualificadas, limitacoes } };
}
