import type { Knex } from "knex";
import db from "../../database/conection.ts";

/**
 * Repositório da Sinalização de duplicidade (issue #360).
 *
 * Uma Sinalização pertence à Solicitação mais nova (fonte) e aponta para até
 * três Solicitações candidatas anteriores. O Status `pending` fica enquanto
 * houver revisão em aberto; `resolved` encerra a Sinalização (Marcação RF25 ou
 * rejeição total das candidatas).
 */

export interface DuplicateSignalingRow {
  signaling_id: string;
  request_id: string;
  status: "pending" | "resolved";
  created_at: Date;
  updated_at: Date;
}

export interface DuplicateSignalingCandidateRow {
  candidate_request_id: string;
  protocol: string;
  title: string;
  status: string;
  created_at: Date;
}

/** Insere a Sinalização e suas candidatas na mesma transação. */
export async function createDuplicateSignaling(
  trx: Knex.Transaction,
  requestId: string,
  candidateRequestIds: readonly string[],
): Promise<void> {
  if (candidateRequestIds.length === 0) return;

  const signalingRows = await trx("duplicate_signaling")
    .insert({
      request_id: requestId,
      status: "pending",
    })
    .returning(["signaling_id"]);

  const signalingId = signalingRows[0]?.signaling_id;

  if (!signalingId) {
    throw new Error("Falha ao criar a Sinalização de duplicidade.");
  }

  await trx("duplicate_signaling_candidates").insert(
    candidateRequestIds.map((candidateRequestId) => ({
      signaling_id: signalingId,
      candidate_request_id: candidateRequestId,
    })),
  );
}

/** Busca a Sinalização vigente de uma Solicitação-fonte. */
export async function findDuplicateSignalingByRequestId(
  requestId: string,
): Promise<DuplicateSignalingRow | null> {
  const row = await db("duplicate_signaling")
    .where({ request_id: requestId })
    .first("signaling_id", "request_id", "status", "created_at", "updated_at");

  if (!row) return null;

  return {
    signaling_id: String(row.signaling_id),
    request_id: String(row.request_id),
    status: row.status as "pending" | "resolved",
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** Lista as candidatas de uma Sinalização com dados mínimos para exposição. */
export async function findDuplicateSignalingCandidates(
  signalingId: string,
): Promise<DuplicateSignalingCandidateRow[]> {
  const rows = await db("duplicate_signaling_candidates as c")
    .join("requests as r", "r.request_id", "c.candidate_request_id")
    .join("statuses as s", "s.status_id", "r.status_id")
    .where({ "c.signaling_id": signalingId })
    .select("c.candidate_request_id", "r.protocol", "r.title", "s.name as status", "c.created_at")
    .orderBy("c.created_at", "asc");

  return rows.map((row) => ({
    candidate_request_id: String(row.candidate_request_id),
    protocol: row.protocol as string,
    title: row.title as string,
    status: row.status as string,
    created_at: row.created_at,
  }));
}

/** Marca a Sinalização de uma Solicitação-fonte como resolvida. */
export async function resolveDuplicateSignaling(
  trx: Knex.Transaction,
  requestId: string,
): Promise<void> {
  await trx("duplicate_signaling")
    .where({ request_id: requestId, status: "pending" })
    .update({ status: "resolved", updated_at: trx.fn.now() });
}

/** Verifica se existe Sinalização pendente para uma Solicitação-fonte. */
export async function hasPendingDuplicateSignaling(requestId: string): Promise<boolean> {
  const row = await db("duplicate_signaling")
    .where({ request_id: requestId, status: "pending" })
    .first("signaling_id");

  return row !== undefined;
}

/** Conta Sinalizações pendentes na fila (mesmo escopo de custódia aplicado pelo chamador). */
export async function countPendingSignalingByRequestIds(
  requestIds: readonly string[],
): Promise<Map<string, boolean>> {
  if (requestIds.length === 0) return new Map();

  const rows = await db("duplicate_signaling")
    .whereIn("request_id", requestIds)
    .where({ status: "pending" })
    .select("request_id");

  const result = new Map<string, boolean>();
  for (const requestId of requestIds) {
    result.set(requestId, false);
  }
  for (const row of rows) {
    result.set(String(row.request_id), true);
  }
  return result;
}
