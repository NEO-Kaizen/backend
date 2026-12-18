import db from "../../database/conection.ts";
import { warnDuplicateCompletedWindowFallback } from "./completedWindow.ts";
import {
  getDuplicateCompletedWindow,
  listRepublishableRequestIds,
  lockDuplicateSettings,
  type ExistingProjection,
} from "./duplicates.repository.ts";
import {
  buildProjectionRepublishBatch,
  writeProjectionRepublishBatch,
} from "./duplicates.republish.ts";
import type { ProjectionRow } from "./projection.ts";
import { COMPLETED_REQUEST_REDACTION_VERSION, OPEN_REQUEST_REDACTION_VERSION } from "./template.ts";

/**
 * Republicação operacional (#309).
 *
 * Reavalia e regrava as projeções publicadas e cria a linha das Solicitações
 * anteriores ao RF16 que nunca foram projetadas. Relê `requests` e reaplica o
 * mesmo gate de PII/supressão da publicação, então é idempotente: uma segunda
 * execução não altera conteúdo nem incrementa `version`.
 *
 * Suprimidas ficam fora do universo: já estão ocultas e a próxima publicação
 * reavalia as regras.
 *
 * Uso: `npm run duplicates:republish -- --dry-run`.
 */
export const REPUBLISH_PUBLISHED_BATCH_SIZE = 100;

const TEXT_REDACTION_VERSIONS = new Set<string>([
  OPEN_REQUEST_REDACTION_VERSION,
  COMPLETED_REQUEST_REDACTION_VERSION,
]);

export interface RepublishPublishedReport {
  dryRun: boolean;
  scanned: number;
  /** Linhas publicadas com texto aprovado (`v1-open-regex`/`v1-regex`). */
  publishedText: number;
  /** Linhas publicadas que caíram no template (PII ou texto vazio). */
  template: number;
  /** Linhas que a releitura avaliou como suprimidas (restrição, janela etc.). */
  suppressed: number;
  changed: number;
  written: number;
  byRedactionVersion: Record<string, number>;
  bySuppressionReason: Record<string, number>;
}

function increment(counts: Record<string, number>, key: string): void {
  counts[key] = (counts[key] ?? 0) + 1;
}

function sortCounts(counts: Record<string, number>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(counts).sort(([left], [right]) => left.localeCompare(right)),
  );
}

function projectionChanged(row: ProjectionRow, existing: ExistingProjection): boolean {
  return (
    row.public_title !== existing.public_title ||
    row.public_summary !== existing.public_summary ||
    row.public_category !== existing.public_category ||
    row.public_status !== existing.public_status ||
    row.public_period !== existing.public_period ||
    row.publication_status !== existing.publication_status ||
    row.is_publicly_listable !== existing.is_publicly_listable ||
    row.redaction_version !== existing.redaction_version ||
    row.suppression_reason !== existing.suppression_reason
  );
}

function recordRow(report: RepublishPublishedReport, row: ProjectionRow): void {
  increment(report.byRedactionVersion, row.redaction_version);
  if (row.suppression_reason) {
    increment(report.bySuppressionReason, row.suppression_reason);
  }

  if (row.publication_status === "suppressed") {
    report.suppressed += 1;
  } else if (TEXT_REDACTION_VERSIONS.has(row.redaction_version)) {
    report.publishedText += 1;
  } else {
    report.template += 1;
  }
}

export async function republishPublishedProjections(
  options: { dryRun?: boolean; batchSize?: number } = {},
): Promise<RepublishPublishedReport> {
  const dryRun = options.dryRun ?? false;
  const batchSize = options.batchSize ?? REPUBLISH_PUBLISHED_BATCH_SIZE;
  const report: RepublishPublishedReport = {
    dryRun,
    scanned: 0,
    publishedText: 0,
    template: 0,
    suppressed: 0,
    changed: 0,
    written: 0,
    byRedactionVersion: {},
    bySuppressionReason: {},
  };

  const requestIds = await listRepublishableRequestIds();
  report.scanned = requestIds.length;

  for (let start = 0; start < requestIds.length; start += batchSize) {
    const batch = requestIds.slice(start, start + batchSize);

    await db.transaction(async (trx) => {
      await lockDuplicateSettings(trx);

      const completedWindow = await getDuplicateCompletedWindow({
        trx,
        onFallback: warnDuplicateCompletedWindowFallback,
      });
      const { rows, existing } = await buildProjectionRepublishBatch(trx, batch, completedWindow);

      const changedRows = rows.filter((row) => {
        const previous = existing.get(row.request_id);
        return !previous || projectionChanged(row, previous);
      });

      for (const row of rows) {
        recordRow(report, row);
      }

      report.changed += changedRows.length;
      if (dryRun || changedRows.length === 0) return;

      await writeProjectionRepublishBatch(trx, changedRows);
      report.written += changedRows.length;
    });
  }

  report.byRedactionVersion = sortCounts(report.byRedactionVersion);
  report.bySuppressionReason = sortCounts(report.bySuppressionReason);
  return report;
}
