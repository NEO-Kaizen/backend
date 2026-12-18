import type { Knex } from "knex";
import db from "../../database/conection.ts";
import type { StatusMode } from "../../shared/types/portalConfig.ts";
import { DUPLICATE_STATUS_ID } from "../../shared/types/status.ts";

/**
 * Persistência do vínculo de duplicidade (RF25 — issue #304).
 *
 * A tabela `request_duplicates` guarda somente a ligação duplicada → principal;
 * o Status 19 (`Duplicada`) é aplicado na mesma transação pelo service. As
 * leituras são separadas para não expor a lista reversa fora da visão interna.
 */
export interface DuplicateStatusRow {
  status_id: number;
  name: string;
  is_active: boolean;
  is_terminal: boolean;
  is_restricted: boolean;
  is_duplicate_corpus_eligible: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
}

export async function findDuplicateStatus(
  source: Knex | Knex.Transaction = db,
): Promise<DuplicateStatusRow | undefined> {
  return source("statuses")
    .where({ status_id: DUPLICATE_STATUS_ID })
    .first(
      "status_id",
      "name",
      "is_active",
      "is_terminal",
      "is_restricted",
      "is_duplicate_corpus_eligible",
      "triage_mode",
      "mapping_mode",
    );
}

export async function findDuplicateOfProtocol(
  requestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<string | null> {
  const row = await source("request_duplicates as link")
    .join("requests as primary", "primary.request_id", "link.primary_request_id")
    .where("link.duplicate_request_id", requestId)
    .first("primary.protocol as protocol");

  return (row?.protocol as string | undefined) ?? null;
}

export async function findDuplicateProtocolsByPrimaryId(
  primaryRequestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<string[]> {
  const rows: Array<{ protocol: string }> = await source("request_duplicates as link")
    .join("requests as duplicate", "duplicate.request_id", "link.duplicate_request_id")
    .where("link.primary_request_id", primaryRequestId)
    .orderBy("link.created_at", "asc")
    .orderBy("link.duplicate_request_id", "asc")
    .select("duplicate.protocol as protocol");

  return rows.map((row) => row.protocol);
}

export async function hasDuplicateLink(
  duplicateRequestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<boolean> {
  const row = await source("request_duplicates")
    .where({ duplicate_request_id: duplicateRequestId })
    .first("duplicate_request_id");
  return row !== undefined;
}

export async function hasDuplicatesAsPrimary(
  primaryRequestId: string,
  source: Knex | Knex.Transaction = db,
): Promise<boolean> {
  const row = await source("request_duplicates")
    .where({ primary_request_id: primaryRequestId })
    .first("duplicate_request_id");
  return row !== undefined;
}

export async function lockRequestsForDuplicateMarking(
  trx: Knex.Transaction,
  requestIds: readonly string[],
): Promise<void> {
  const orderedIds = [...new Set(requestIds)].sort((left, right) => {
    const leftId = BigInt(left);
    const rightId = BigInt(right);
    return leftId < rightId ? -1 : leftId > rightId ? 1 : 0;
  });

  await trx("requests")
    .whereIn("request_id", orderedIds)
    .orderBy("request_id", "asc")
    .forNoKeyUpdate()
    .select("request_id");
}

export async function insertRequestDuplicate(
  trx: Knex.Transaction,
  input: { duplicateRequestId: string; primaryRequestId: string; createdBy: number },
): Promise<void> {
  await trx("request_duplicates").insert({
    duplicate_request_id: input.duplicateRequestId,
    primary_request_id: input.primaryRequestId,
    created_by: input.createdBy,
  });
}
