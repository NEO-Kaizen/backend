import type { Knex } from "knex";
import db from "../../database/conection.ts";
import { describeFailure } from "../../shared/utils/describeFailure.ts";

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

/** Número máximo de candidatas por Sinalização (RF33, issue #360). */
export const MAX_SIGNALING_CANDIDATES = 3;

/** Status de uma Sinalização enquanto a revisão está aberta. */
export const SIGNALING_STATUS_PENDING = "pending" as const;

/** Status de uma Sinalização quando a revisão foi encerrada. */
export const SIGNALING_STATUS_RESOLVED = "resolved" as const;

export type DuplicateSignalingStatus =
  typeof SIGNALING_STATUS_PENDING | typeof SIGNALING_STATUS_RESOLVED;

export interface DuplicateSignalingRow {
  signaling_id: string;
  request_id: string;
  status: DuplicateSignalingStatus;
  discarded_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface DuplicateSignalingCandidateRow {
  candidate_request_id: string;
  protocol: string;
  title: string;
  status: string;
  rejected_at: Date | null;
  created_at: Date;
}

/** Referência de recência de uma Solicitação candidata. */
export interface RequestRecencyRef {
  requestId: string;
  createdAt: Date;
}

function assertString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string") {
    throw new Error(`Campo inválido em ${field}: ${describeFailure(value)}`);
  }
}

/** Valida que o status vindo do banco pertence ao domínio da Sinalização. */
function assertSignalingStatus(value: unknown): asserts value is DuplicateSignalingStatus {
  assertString(value, "status");
  if (value !== SIGNALING_STATUS_PENDING && value !== SIGNALING_STATUS_RESOLVED) {
    throw new Error(`Status de Sinalização inválido: ${describeFailure(value)}`);
  }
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
      status: SIGNALING_STATUS_PENDING,
    })
    .returning(["signaling_id"]);

  const signalingId = signalingRows[0]?.signaling_id;

  if (!signalingId) {
    throw new Error("Falha ao criar a Sinalização de duplicidade.");
  }

  await trx("duplicate_signaling_candidates").insert(
    candidateRequestIds.map((candidateRequestId, position) => ({
      signaling_id: signalingId,
      candidate_request_id: candidateRequestId,
      position,
    })),
  );
}

/**
 * Resolve as candidatas a partir dos `public_id` da projeção pública,
 * preservando a ordem de ranking de `duplicateResult.items` e retornando
 * `(requestId, createdAt)` para cada uma, para que o service possa filtrar
 * por recência (candidatas anteriores à fonte).
 *
 * A ordem de retorno segue a ordem de `publicIds`, não a ordem do banco.
 */
export async function findCandidateRefsByPublicIds(
  trx: Knex.Transaction,
  publicIds: readonly string[],
): Promise<RequestRecencyRef[]> {
  if (publicIds.length === 0) return [];

  const rows = await trx("request_public_projections as p")
    .join("requests as r", "r.request_id", "p.request_id")
    .whereIn("p.public_id", publicIds)
    .select("p.public_id", "r.request_id as request_id", "r.created_at as created_at");

  const byPublicId = new Map(
    rows.map((row) => [
      String(row.public_id),
      { requestId: String(row.request_id), createdAt: row.created_at },
    ]),
  );

  return publicIds
    .map((publicId) => byPublicId.get(publicId))
    .filter((ref): ref is RequestRecencyRef => ref !== undefined);
}

/** Busca o `request_id` e `created_at` da Solicitação-fonte pelo protocolo. */
export async function findSourceRecencyByProtocol(
  trx: Knex.Transaction,
  protocol: string,
): Promise<RequestRecencyRef | null> {
  const row = await trx("requests").where({ protocol }).first("request_id", "created_at");

  if (!row) return null;

  return {
    requestId: String(row.request_id),
    createdAt: row.created_at,
  };
}

/** Mantido para compatibilidade: resolve apenas os request_ids, preservando ordem. */
export async function findCandidateRequestIdsByPublicIds(
  trx: Knex.Transaction,
  publicIds: readonly string[],
): Promise<string[]> {
  const refs = await findCandidateRefsByPublicIds(trx, publicIds);
  return refs.map((ref) => ref.requestId);
}

/** Busca a Sinalização vigente de uma Solicitação-fonte. */
export async function findDuplicateSignalingByRequestId(
  requestId: string,
): Promise<DuplicateSignalingRow | null> {
  return findDuplicateSignalingByRequestIdSource(db, requestId);
}

/** Mesmo que `findDuplicateSignalingByRequestId`, mas dentro de uma transação. */
export async function findDuplicateSignalingByRequestIdInTransaction(
  trx: Knex.Transaction,
  requestId: string,
): Promise<DuplicateSignalingRow | null> {
  return findDuplicateSignalingByRequestIdSource(trx, requestId);
}

function findDuplicateSignalingByRequestIdSource(
  source: Knex | Knex.Transaction,
  requestId: string,
): Promise<DuplicateSignalingRow | null> {
  return source("duplicate_signaling")
    .where({ request_id: requestId })
    .first("signaling_id", "request_id", "status", "discarded_at", "created_at", "updated_at")
    .then((row) => {
      if (!row) return null;

      assertSignalingStatus(row.status);

      return {
        signaling_id: String(row.signaling_id),
        request_id: String(row.request_id),
        status: row.status as DuplicateSignalingStatus,
        discarded_at: row.discarded_at ?? null,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    });
}

/** Remove a Sinalização da fonte (usado quando a última candidata é rejeitada individualmente, permitindo futura Sinalização). */
export async function removeSignaling(trx: Knex.Transaction, signalingId: string): Promise<void> {
  await trx("duplicate_signaling").where({ signaling_id: signalingId }).delete();
}

/** Bloqueia a linha de Sinalização para leitura/gravação dentro de uma transação. */
export async function lockSignaling(trx: Knex.Transaction, signalingId: string): Promise<void> {
  await trx("duplicate_signaling").where({ signaling_id: signalingId }).forUpdate();
}

/** Rejeita todas as candidatas ainda não rejeitadas de uma Sinalização (descarte total). */
export async function rejectAllCandidates(
  trx: Knex.Transaction,
  signalingId: string,
  rejectedAt: Date,
): Promise<void> {
  await trx("duplicate_signaling_candidates")
    .where({ signaling_id: signalingId })
    .whereNull("rejected_at")
    .update({ rejected_at: rejectedAt });
}

/**
 * Lista as candidatas de uma Sinalização com dados mínimos para exposição.
 *
 * Os dados das candidatas vêm da projeção pública (`request_public_projections`):
 * `public_title` (título tarjado) e `public_status` (Status público), nunca
 * texto bruto nem Status interno. A ordenação segue o `position` de inserção,
 * que preserva o ranking do RF16.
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
      "c.rejected_at",
      "c.position",
      "c.created_at",
    )
    .orderBy("c.position", "asc")
    .orderBy("c.created_at", "asc");

  return rows.map((row) => {
    assertString(row.protocol, "protocol");
    assertString(row.title, "title");
    assertString(row.status, "status");

    return {
      candidate_request_id: String(row.candidate_request_id),
      protocol: row.protocol,
      title: row.title,
      status: row.status,
      rejected_at: row.rejected_at ?? null,
      created_at: row.created_at,
    };
  });
}

/** Conta candidatas ainda não rejeitadas de uma Sinalização. */
export async function countNonRejectedCandidates(
  trx: Knex.Transaction,
  signalingId: string,
): Promise<number> {
  const row = await trx("duplicate_signaling_candidates")
    .where({ signaling_id: signalingId })
    .whereNull("rejected_at")
    .count("*", { as: "count" })
    .first();

  return Number((row as { count: string | number } | undefined)?.count ?? 0);
}

/** Busca a candidata por request_id dentro de uma Sinalização, se não rejeitada.
 *
 * A rejeição só precisa saber se a candidata existe na Sinalização e ainda não
 * foi rejeitada; não depende da projeção pública (que pode estar ausente em
 * testes ou quando a candidata não está publicada).
 */
export async function findNonRejectedCandidateByRequestId(
  trx: Knex.Transaction,
  signalingId: string,
  candidateRequestId: string,
): Promise<{ candidate_request_id: string } | null> {
  const row = await trx("duplicate_signaling_candidates")
    .where({ signaling_id: signalingId, candidate_request_id: candidateRequestId })
    .whereNull("rejected_at")
    .first("candidate_request_id");

  return row ? { candidate_request_id: String(row.candidate_request_id) } : null;
}

/** Marca uma candidata como rejeitada para o par fonte–candidata (rejeição individual). */
export async function markCandidateRejected(
  trx: Knex.Transaction,
  signalingId: string,
  candidateRequestId: string,
  rejectedAt: Date,
): Promise<void> {
  await trx("duplicate_signaling_candidates")
    .where({ signaling_id: signalingId, candidate_request_id: candidateRequestId })
    .update({ rejected_at: rejectedAt });
}

/** Encerra permanentemente a Sinalização da fonte (descarte / rejeitar todas). */
export async function markSignalingDiscarded(
  trx: Knex.Transaction,
  signalingId: string,
  discardedAt: Date,
): Promise<void> {
  await trx("duplicate_signaling")
    .where({ signaling_id: signalingId })
    .update({ discarded_at: discardedAt, status: SIGNALING_STATUS_RESOLVED });
}
