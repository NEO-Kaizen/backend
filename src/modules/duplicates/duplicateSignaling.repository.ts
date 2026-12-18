import type { Knex } from "knex";
import db from "../../database/conection.ts";
import type { DuplicateSignalingStatus } from "../../shared/types/duplicates.ts";

/**
 * Repositório da Sinalização de duplicidade (issue #360).
 *
 * Uma Sinalização pertence à Solicitação mais nova (fonte) e aponta para até
 * três Solicitações candidatas anteriores. O Status `pending` fica enquanto
 * houver revisão em aberto; `resolved` encerra a Sinalização (Marcação RF25 ou
 * rejeição total das candidatas).
 *
 * Todas as leituras/escritas de banco ficam concentradas aqui. O service não
 * acessa `db` diretamente.
 */

export interface DuplicateSignalingRow {
  signaling_id: string;
  request_id: string;
  status: DuplicateSignalingStatus;
  created_at: Date;
  updated_at: Date;
}

export interface DuplicateSignalingCandidateRow {
  candidateRequestId: string;
  protocol: string;
  title: string;
  status: string;
  created_at: Date;
}

export interface DuplicateSignalingSourceRow {
  requestId: string;
  createdAt: Date;
}

export interface DuplicateSignalingCandidateRef {
  candidateRequestId: string;
  createdAt: Date;
}

function isDuplicateSignalingStatus(value: unknown): value is DuplicateSignalingStatus {
  return value === "pending" || value === "resolved";
}

function isDate(value: unknown): value is Date {
  return value instanceof Date;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function parseDuplicateSignalingRow(row: Record<string, unknown>): DuplicateSignalingRow {
  const signalingId = row.signaling_id;
  const requestId = row.request_id;
  const status = row.status;
  const createdAt = row.created_at;
  const updatedAt = row.updated_at;

  if (
    typeof signalingId !== "string" ||
    typeof requestId !== "string" ||
    !isDuplicateSignalingStatus(status) ||
    !isDate(createdAt) ||
    !isDate(updatedAt)
  ) {
    throw new Error("Linha inválida em duplicate_signaling.");
  }

  return {
    signaling_id: signalingId,
    request_id: requestId,
    status,
    created_at: createdAt,
    updated_at: updatedAt,
  };
}

function parseDuplicateSignalingCandidateRow(
  row: Record<string, unknown>,
): DuplicateSignalingCandidateRow {
  const candidateRequestId = row.candidate_request_id;
  const protocol = row.protocol;
  const title = row.title;
  const status = row.status;
  const createdAt = row.created_at;

  if (
    typeof candidateRequestId !== "string" ||
    !isNonEmptyString(protocol) ||
    !isNonEmptyString(title) ||
    !isNonEmptyString(status) ||
    !isDate(createdAt)
  ) {
    throw new Error("Linha inválida em duplicate_signaling_candidates.");
  }

  return {
    candidateRequestId,
    protocol,
    title,
    status,
    created_at: createdAt,
  };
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

  return parseDuplicateSignalingRow(row);
}

/** Resolve a linha-fonte (Solicitação mais nova) pelo protocolo. */
export async function findSourceRequestRow(
  trx: Knex.Transaction,
  protocol: string,
): Promise<DuplicateSignalingSourceRow | null> {
  const row = await trx("requests").where({ protocol }).first("request_id", "created_at");

  if (!row) return null;
  if (typeof row.request_id !== "string" || !isDate(row.created_at)) {
    throw new Error("Linha inválida em requests ao resolver a fonte da Sinalização.");
  }

  return { requestId: row.request_id, createdAt: row.created_at };
}

/**
 * Resolve os `request_id` das candidatas a partir dos `public_id` da projeção
 * pública, em uma única consulta (`whereIn`). Exclui a própria Solicitação-fonte
 * e devolve o `created_at` de cada candidata para o desempate por recência.
 */
export async function findCandidateRefsByPublicIds(
  trx: Knex.Transaction,
  publicIds: readonly string[],
): Promise<DuplicateSignalingCandidateRef[]> {
  if (publicIds.length === 0) return [];

  const rows: Record<string, unknown>[] = await trx("request_public_projections as p")
    .join("requests as r", "r.request_id", "p.request_id")
    .whereIn("p.public_id", publicIds)
    .select("p.request_id as candidate_request_id", "r.created_at as created_at");

  return rows.map((row) => {
    const candidateRequestId = row.candidate_request_id;
    const createdAt = row.created_at;
    if (typeof candidateRequestId !== "string" || !isDate(createdAt)) {
      throw new Error("Linha inválida ao resolver candidatas da Sinalização.");
    }
    return { candidateRequestId, createdAt };
  });
}

/**
 * Lista as candidatas de uma Sinalização com dados mínimos para exposição.
 *
 * Os dados das candidatas vêm da projeção pública (`request_public_projections`):
 * `public_title` (título tarjado) e `public_status` (Status público atual). Nunca
 * expõe Similaridade, texto bruto nem dados do Solicitante. O Protocolo vem de
 * `requests.protocol`.
 */
export async function findDuplicateSignalingCandidates(
  signalingId: string,
): Promise<DuplicateSignalingCandidateRow[]> {
  const rows = await db("duplicate_signaling_candidates as c")
    .join("requests as r", "r.request_id", "c.candidate_request_id")
    .join("request_public_projections as p", "p.request_id", "c.candidate_request_id")
    .where({ "c.signaling_id": signalingId })
    .select(
      "c.candidate_request_id",
      "r.protocol",
      "p.public_title as title",
      "p.public_status as status",
      "c.created_at",
    )
    .orderBy("c.created_at", "asc");

  return rows.map(parseDuplicateSignalingCandidateRow);
}
