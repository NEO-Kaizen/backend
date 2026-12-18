import type { Knex } from "knex";
import { z } from "zod";
import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { SlaPauseReason, SlaPauseStatusSnapshot } from "../DTOs/sla/Sla.dto.ts";

/** Motivo registrado no encerramento automático por Status terminal. */
export const SYSTEM_RESUME_NOTE =
  "Pausa encerrada automaticamente porque a solicitação entrou em um Status terminal.";

/** BIGINT do Postgres chega como string; aceita número para drivers/test doubles. */
const dbBigIntStringSchema = z
  .union([z.string().min(1), z.number().int()])
  .transform((value) => String(value));

const dbTimestampSchema = z.union([z.date(), z.string().min(1)]);

const slaRequestRowSchema = z.object({
  request_id: dbBigIntStringSchema,
  protocol: z.string().min(1),
  status_id: z.number().int(),
  status_name: z.string().min(1),
  is_terminal: z.boolean(),
  responsible_user_id: z.number().int().nullable(),
  mapping_responsible_user_id: z.number().int().nullable(),
});

export type SlaRequestRow = z.infer<typeof slaRequestRowSchema>;

/** Solicitação projetada para as decisões de custódia e estado da pausa. */
export interface SlaRequestRef {
  requestId: string;
  protocol: string;
  statusId: number;
  statusName: string;
  isTerminal: boolean;
  responsibleUserId: number | null;
  mappingResponsibleUserId: number | null;
}

const slaPauseRowSchema = z.object({
  pause_id: z.string().uuid(),
  request_id: dbBigIntStringSchema,
  reason: z.enum(["requester", "third_party"]),
  justification: z.string(),
  dependency_description: z.string(),
  supplier_name: z.string().nullable(),
  external_protocol: z.string().nullable(),
  status_id_at_pause: z.number().int().nullable(),
  status_name_at_pause: z.string().nullable(),
  started_at: dbTimestampSchema,
  ended_at: dbTimestampSchema.nullable(),
  created_by_user_id: z.number().int().nullable(),
  ended_by_user_id: z.number().int().nullable(),
  resume_note: z.string().nullable(),
  created_at: dbTimestampSchema,
  created_by_name: z.string().nullable(),
  ended_by_name: z.string().nullable(),
});

export type SlaPauseRow = z.infer<typeof slaPauseRowSchema>;

/** Pausa normalizada na fronteira do repository. */
export interface SlaPauseRecord {
  pauseId: string;
  requestId: string;
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName: string | null;
  externalProtocol: string | null;
  statusAtPause: SlaPauseStatusSnapshot | null;
  startedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
  createdBy: { userId: number; displayName: string } | null;
  endedBy: { userId: number; displayName: string } | null;
  resumeNote: string | null;
}

export interface InsertSlaPauseInput {
  requestId: string;
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName: string | null;
  externalProtocol: string | null;
  statusId: number;
  statusName: string;
  createdByUserId: number;
}

export interface CloseSlaPauseInput {
  endedAt: Date;
  endedByUserId: number | null;
  resumeNote: string | null;
}

function parseRow<Row>(schema: z.ZodType<Row>, row: Record<string, unknown>): Row {
  const parsed = schema.safeParse(row);
  if (!parsed.success) {
    throw new AppError("Dados de pausa de SLA inválidos.", 500);
  }
  return parsed.data;
}

function mapSlaRequestRow(row: Record<string, unknown>): SlaRequestRef {
  const parsed = parseRow(slaRequestRowSchema, row);

  return {
    requestId: parsed.request_id,
    protocol: parsed.protocol,
    statusId: parsed.status_id,
    statusName: parsed.status_name,
    isTerminal: parsed.is_terminal,
    responsibleUserId: parsed.responsible_user_id,
    mappingResponsibleUserId: parsed.mapping_responsible_user_id,
  };
}

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function toOptionalDate(value: Date | string | null): Date | null {
  return value === null ? null : toDate(value);
}

function mapSlaPauseRow(row: Record<string, unknown>): SlaPauseRecord {
  const parsed = parseRow(slaPauseRowSchema, row);

  const statusAtPause =
    parsed.status_id_at_pause === null && parsed.status_name_at_pause === null
      ? null
      : {
          statusId: parsed.status_id_at_pause,
          name: parsed.status_name_at_pause ?? "",
        };

  return {
    pauseId: parsed.pause_id,
    requestId: parsed.request_id,
    reason: parsed.reason,
    justification: parsed.justification,
    dependencyDescription: parsed.dependency_description,
    supplierName: parsed.supplier_name,
    externalProtocol: parsed.external_protocol,
    statusAtPause,
    startedAt: toDate(parsed.started_at),
    endedAt: toOptionalDate(parsed.ended_at),
    createdAt: toDate(parsed.created_at),
    createdBy:
      parsed.created_by_user_id === null
        ? null
        : {
            userId: parsed.created_by_user_id,
            displayName: parsed.created_by_name ?? "",
          },
    endedBy:
      parsed.ended_by_user_id === null
        ? null
        : {
            userId: parsed.ended_by_user_id,
            displayName: parsed.ended_by_name ?? "",
          },
    resumeNote: parsed.resume_note,
  };
}

async function selectSlaRequest(
  queryable: Knex | Knex.Transaction,
  column: "requests.protocol" | "requests.request_id",
  value: string,
): Promise<SlaRequestRef | null> {
  const row = await queryable("requests")
    .join("statuses", "statuses.status_id", "requests.status_id")
    .leftJoin(
      "details_professional as responsible",
      "responsible.professional_id",
      "requests.professional_id",
    )
    .leftJoin(
      "details_professional as mapping_responsible",
      "mapping_responsible.professional_id",
      "requests.mapping_professional_id",
    )
    .where(column, value)
    .first({
      request_id: "requests.request_id",
      protocol: "requests.protocol",
      status_id: "requests.status_id",
      status_name: "statuses.name",
      is_terminal: "statuses.is_terminal",
      responsible_user_id: "responsible.user_id",
      mapping_responsible_user_id: "mapping_responsible.user_id",
    });

  return row ? mapSlaRequestRow(row as Record<string, unknown>) : null;
}

export async function findSlaRequestByProtocol(
  protocol: string,
  queryable: Knex | Knex.Transaction = db,
): Promise<SlaRequestRef | null> {
  return selectSlaRequest(queryable, "requests.protocol", protocol.trim());
}

export async function findSlaRequestById(
  requestId: string,
  queryable: Knex | Knex.Transaction = db,
): Promise<SlaRequestRef | null> {
  return selectSlaRequest(queryable, "requests.request_id", requestId);
}

/**
 * Bloqueia a linha da solicitação (`FOR NO KEY UPDATE`) e relê o contexto.
 * Pausa e retomada concorrentes passam pela mesma linha, então a disputa é
 * serializada antes de checar/abrir a pausa.
 */
export async function lockSlaRequest(
  trx: Knex.Transaction,
  requestId: string,
): Promise<SlaRequestRef | null> {
  const locked = await trx("requests")
    .where({ request_id: requestId })
    .forNoKeyUpdate()
    .first("request_id");

  if (!locked) return null;

  return findSlaRequestById(requestId, trx);
}

function pauseQuery(queryable: Knex | Knex.Transaction, requestId?: string) {
  let query = queryable("sla_pauses as p")
    .leftJoin("users as creator", "creator.user_id", "p.created_by_user_id")
    .leftJoin("users as finisher", "finisher.user_id", "p.ended_by_user_id")
    .select(
      "p.pause_id",
      "p.request_id",
      "p.reason",
      "p.justification",
      "p.dependency_description",
      "p.supplier_name",
      "p.external_protocol",
      "p.status_id_at_pause",
      "p.status_name_at_pause",
      "p.started_at",
      "p.ended_at",
      "p.created_by_user_id",
      "p.ended_by_user_id",
      "p.resume_note",
      "p.created_at",
      "creator.full_name as created_by_name",
      "finisher.full_name as ended_by_name",
    );

  if (requestId !== undefined) {
    query = query.where("p.request_id", requestId);
  }

  return query;
}

export async function listPauses(
  requestId: string,
  queryable: Knex | Knex.Transaction = db,
): Promise<SlaPauseRecord[]> {
  const rows = await pauseQuery(queryable, requestId)
    .orderBy("p.started_at", "desc")
    .orderBy("p.created_at", "desc");

  return (rows as Record<string, unknown>[]).map(mapSlaPauseRow);
}

/**
 * Leitura pela autoridade da RF14, delimitada pelo protocolo. Reutiliza a
 * mesma projeção e o mesmo mapeamento de `listPauses`; não decide efeitos
 * temporais de SLA.
 */
export async function listPausesForProtocol(
  protocol: string,
  queryable: Knex | Knex.Transaction = db,
): Promise<SlaPauseRecord[]> {
  const rows = await pauseQuery(queryable)
    .join("requests as request", "request.request_id", "p.request_id")
    .where("request.protocol", protocol.trim())
    .orderBy("p.started_at", "desc")
    .orderBy("p.created_at", "desc");

  return (rows as Record<string, unknown>[]).map(mapSlaPauseRow);
}

export async function findOpenPause(
  requestId: string,
  queryable: Knex | Knex.Transaction = db,
): Promise<SlaPauseRecord | null> {
  const row = await pauseQuery(queryable, requestId)
    .whereNull("p.ended_at")
    .orderBy("p.started_at", "desc")
    .first();

  return row ? mapSlaPauseRow(row as Record<string, unknown>) : null;
}

async function findPauseById(
  queryable: Knex | Knex.Transaction,
  pauseId: string,
): Promise<SlaPauseRecord | null> {
  const row = await pauseQuery(queryable).where("p.pause_id", pauseId).first();
  return row ? mapSlaPauseRow(row as Record<string, unknown>) : null;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "23505"
  );
}

export async function insertPause(
  trx: Knex.Transaction,
  input: InsertSlaPauseInput,
): Promise<SlaPauseRecord> {
  try {
    const rows = await trx("sla_pauses")
      .insert({
        request_id: input.requestId,
        reason: input.reason,
        justification: input.justification,
        dependency_description: input.dependencyDescription,
        supplier_name: input.supplierName,
        external_protocol: input.externalProtocol,
        status_id_at_pause: input.statusId,
        status_name_at_pause: input.statusName,
        created_by_user_id: input.createdByUserId,
      })
      .returning("pause_id");

    const pauseId = (rows[0] as { pause_id?: string } | undefined)?.pause_id;
    if (!pauseId) {
      throw new AppError("Não foi possível registrar a pausa de SLA.", 500);
    }

    const inserted = await findPauseById(trx, pauseId);
    if (!inserted) {
      throw new AppError("Não foi possível registrar a pausa de SLA.", 500);
    }

    return inserted;
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError("A solicitação já está com o SLA pausado.", 409, "sla_already_paused");
    }
    throw error;
  }
}

export async function closePause(
  trx: Knex.Transaction,
  pauseId: string,
  input: CloseSlaPauseInput,
): Promise<SlaPauseRecord | null> {
  const rows = await trx("sla_pauses")
    .where({ pause_id: pauseId })
    .whereNull("ended_at")
    .update({
      ended_at: input.endedAt,
      ended_by_user_id: input.endedByUserId,
      resume_note: input.resumeNote,
    })
    .returning("pause_id");

  if (!rows[0]) return null;

  return findPauseById(trx, pauseId);
}

/** Snapshot textual estável usado em `audit_history.previous/new_value`. */
export function pauseAuditSnapshot(pause: SlaPauseRecord): string {
  return JSON.stringify({
    pauseId: pause.pauseId,
    requestId: pause.requestId,
    reason: pause.reason,
    justification: pause.justification,
    dependencyDescription: pause.dependencyDescription,
    supplierName: pause.supplierName,
    externalProtocol: pause.externalProtocol,
    statusAtPause: pause.statusAtPause,
    startedAt: pause.startedAt.toISOString(),
    endedAt: pause.endedAt?.toISOString() ?? null,
    createdByUserId: pause.createdBy?.userId ?? null,
    endedByUserId: pause.endedBy?.userId ?? null,
    resumeNote: pause.resumeNote,
  });
}

/**
 * Encerra a pausa aberta na MESMA transação da transição para Status terminal.
 * Ação de sistema: sem ator, origem `system` e nota que explica o encerramento.
 */
export async function closeOpenPause(
  trx: Knex.Transaction,
  requestId: string,
  endedAt: Date,
): Promise<SlaPauseRecord | null> {
  const locked = await trx("sla_pauses")
    .where({ request_id: requestId })
    .whereNull("ended_at")
    .forUpdate()
    .first("pause_id");

  if (!locked) return null;

  const open = await findPauseById(trx, (locked as { pause_id: string }).pause_id);
  if (!open) return null;

  const request = await trx("requests")
    .where({ request_id: requestId })
    .first<{ protocol: string }>("protocol");

  if (!request) return null;

  const closed = await closePause(trx, open.pauseId, {
    endedAt,
    endedByUserId: null,
    resumeNote: SYSTEM_RESUME_NOTE,
  });

  if (!closed) return null;

  await recordAudit(trx, {
    entityType: "sla_pause",
    entityId: request.protocol,
    actionType: "sla_pause.resume",
    userId: null,
    previousValue: pauseAuditSnapshot(open),
    newValue: pauseAuditSnapshot(closed),
    note: SYSTEM_RESUME_NOTE,
    changeOrigin: "system",
  });

  return closed;
}
