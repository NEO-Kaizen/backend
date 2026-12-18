import type { Knex } from "knex";
import type { LinhaDeSolicitacao } from "../sla/slaRequestContext.ts";
import type {
  ParametrosDeSelecao,
  SolicitacaoParaProcessar,
} from "../sla/engine/contracts/evaluationCandidates.ts";
import type {
  ParametrosDeAcionamento,
  EventoOperacional,
} from "../sla/engine/contracts/evaluationTriggers.ts";

/** Candidato operacional da fila: fatos qualificados, sem trabalho ou lease. */
export type Item = Readonly<{
  requestId: number;
  solicitacao: string;
  ciclo: string;
  execucao: string;
  politica: number;
  tecnologia: string;
  revisaoDasEvidencias: string;
  calendario: string;
  validoAte: number;
  impactoGlobal: boolean;
  prioridade: number;
  eventos: readonly EventoOperacional[];
  selecao: ParametrosDeSelecao;
  acionamento: ParametrosDeAcionamento;
  candidato: SolicitacaoParaProcessar;
}>;

// A autoridade vincula as condições históricas a uma projeção física precisa.
// Nem protocolo nem unicidade em PER demonstram a execução corrente.
export type RequestState = Readonly<{
  requestId: number;
  protocol: string;
  createdAt: number;
  status: number;
  priority: number;
  reopenedAt: number | null;
  reopenRef: string | null;
}>;
export type Attestation = Readonly<{
  state: RequestState;
  asOf: number;
  cycle: string;
  execution: string;
  policyVersion: number;
  technology: string;
  calendar: string;
  revision: string;
  validUntil: number;
  conditions: readonly string[];
  eligibility: Item["candidato"]["elegibilidade"];
  shifts: Item["selecao"]["expediente"];
  nextTransition?: number;
  events: Item["eventos"];
  priority: number;
  globalImpact: boolean;
}>;
export type EvidenceSource = (
  trx: Knex.Transaction,
  requests: readonly RequestState[],
  now: number,
) => Promise<readonly Attestation[]>;
export type SelectionSettings = Omit<Item["acionamento"], "agora" | "corte"> & {
  horizonteEmMs: number;
};

function sameState(a: RequestState, b: RequestState): boolean {
  return (
    a.requestId === b.requestId &&
    a.protocol === b.protocol &&
    a.createdAt === b.createdAt &&
    a.status === b.status &&
    a.priority === b.priority &&
    a.reopenedAt === b.reopenedAt &&
    a.reopenRef === b.reopenRef
  );
}

export async function readCandidates(
  trx: Knex.Transaction,
  now: number,
  source: EvidenceSource,
  settings: SelectionSettings,
  scope?: ReadonlyMap<number, string>,
): Promise<Item[]> {
  const query = trx("requests as r")
    .join("statuses as s", "s.status_id", "r.status_id")
    .where("s.is_terminal", false)
    .select(
      "r.request_id",
      "r.protocol",
      "r.created_at",
      "r.status_id",
      "r.priority_id",
      "r.reopen_ref",
      "r.last_reopened_at",
    );
  if (scope) query.whereRaw("r.request_id = ANY(?::bigint[])", [[...scope.keys()]]);
  const rows: LinhaDeSolicitacao[] = await query;
  const states = new Map<number, RequestState>();
  for (const r of rows) {
    const requestId = Number(r.request_id);
    const createdAt = new Date(r.created_at).getTime();
    const reopenedAt = r.last_reopened_at === null ? null : new Date(r.last_reopened_at).getTime();
    if (
      !Number.isSafeInteger(requestId) ||
      !r.status_id ||
      !r.priority_id ||
      !Number.isSafeInteger(createdAt) ||
      createdAt > now ||
      (scope && scope.get(requestId) !== r.protocol) ||
      (r.reopen_ref === null) !== (reopenedAt === null) ||
      (reopenedAt !== null &&
        (!Number.isSafeInteger(reopenedAt) || reopenedAt < createdAt || reopenedAt > now))
    )
      continue;
    states.set(
      requestId,
      Object.freeze({
        requestId,
        protocol: r.protocol,
        createdAt,
        status: r.status_id,
        priority: r.priority_id,
        reopenedAt,
        reopenRef: r.reopen_ref,
      }),
    );
  }
  if (!states.size) return [];
  const evidence = await source(trx, [...states.values()], now);
  const unique = new Map<number, Attestation | null>();
  for (const proof of evidence) {
    const id = proof.state.requestId;
    unique.set(id, unique.has(id) ? null : proof);
  }
  const { horizonteEmMs, ...trigger } = settings;
  const candidates: Item[] = [];
  for (const [requestId, state] of states) {
    const proof = unique.get(requestId);
    if (
      !proof ||
      !sameState(proof.state, state) ||
      proof.asOf !== now ||
      !Number.isSafeInteger(proof.validUntil) ||
      proof.validUntil < now ||
      !proof.conditions.length ||
      !proof.cycle.trim() ||
      !proof.execution.trim()
    )
      continue;
    candidates.push({
      requestId,
      solicitacao: state.protocol,
      ciclo: proof.cycle,
      execucao: proof.execution,
      politica: proof.policyVersion,
      tecnologia: proof.technology,
      calendario: proof.calendar,
      revisaoDasEvidencias: proof.revision,
      validoAte: proof.validUntil,
      prioridade: proof.priority,
      impactoGlobal: proof.globalImpact,
      eventos: proof.events,
      selecao: { agora: now, horizonteEmMs, expediente: proof.shifts },
      acionamento: { ...trigger, agora: now, corte: now },
      candidato: {
        solicitacao: state.protocol,
        elegibilidade: proof.eligibility,
        evidencia: "suficiente",
        condicoesAtuais: proof.conditions,
        proximaTransicaoTemporal: proof.nextTransition,
      },
    });
  }
  return candidates;
}
