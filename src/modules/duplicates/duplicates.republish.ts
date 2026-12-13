import type { Knex } from "knex";
import {
  warnDuplicateCompletedWindowFallback,
  type DuplicateCompletedWindow,
} from "./completedWindow.ts";
import {
  findExistingProjectionsForUpdate,
  findProjectionSources,
  getDuplicateCompletedWindow,
  listRequestIdsForAllowlists,
  lockDuplicateSettings,
  type ExistingProjection,
} from "./duplicates.repository.ts";
import { buildProjectionRow, type ProjectionRow } from "./projection.ts";

/**
 * Reavaliação em lote das projeções afetadas pela edição administrativa das
 * allowlists (issue #212). `is_publicly_listable` é um snapshot na projeção:
 * desligar uma Categoria/Status suprime o que estava publicado e religar
 * republica o que voltou a ser elegível.
 *
 * Uma única consulta com `whereIn` busca as Solicitações afetadas (Categoria
 * OU Status), outra busca as fontes e outra as projeções existentes — sem N+1.
 * O upsert é feito em lotes de `REPUBLISH_BATCH_SIZE` para limitar o tamanho da
 * transação do PATCH. Tudo roda dentro da transação do PATCH, reaproveitando
 * `buildProjectionRow`: a precedência de supressão, o gate de PII e a janela
 * continuam tendo uma única implementação.
 *
 * Os helpers `buildProjectionRepublishBatch`/`writeProjectionRepublishBatch`
 * também alimentam a republicação operacional de #309.
 */
export const REPUBLISH_BATCH_SIZE = 50;

export interface ProjectionRepublishBatch {
  rows: ProjectionRow[];
  existing: Map<string, ExistingProjection>;
}

/** Monta as linhas de um lote a partir de `requests` e da projeção anterior. */
export async function buildProjectionRepublishBatch(
  trx: Knex.Transaction,
  requestIds: readonly string[],
  completedWindow: DuplicateCompletedWindow,
): Promise<ProjectionRepublishBatch> {
  const [sources, existing] = await Promise.all([
    findProjectionSources(trx, requestIds, completedWindow),
    findExistingProjectionsForUpdate(trx, requestIds),
  ]);

  return {
    rows: sources.map((source) => buildProjectionRow(trx, source, existing.get(source.request_id))),
    existing,
  };
}

export async function writeProjectionRepublishBatch(
  trx: Knex.Transaction,
  rows: readonly ProjectionRow[],
): Promise<void> {
  if (rows.length === 0) return;

  await trx("request_public_projections").insert(rows).onConflict("request_id").merge();
}

export async function republishAffectedProjections(
  trx: Knex.Transaction,
  categoryIds: readonly number[],
  statusIds: readonly number[],
): Promise<void> {
  await lockDuplicateSettings(trx);

  const requestIds = await listRequestIdsForAllowlists(trx, categoryIds, statusIds);
  if (requestIds.length === 0) return;

  const completedWindow = await getDuplicateCompletedWindow({
    trx,
    onFallback: warnDuplicateCompletedWindowFallback,
  });

  for (let start = 0; start < requestIds.length; start += REPUBLISH_BATCH_SIZE) {
    const batch = requestIds.slice(start, start + REPUBLISH_BATCH_SIZE);
    const { rows } = await buildProjectionRepublishBatch(trx, batch, completedWindow);
    await writeProjectionRepublishBatch(trx, rows);
  }
}
