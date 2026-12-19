import type { Knex } from "knex";
import { hasAdministrativeAuditOrigin } from "../access/custody.ts";
import type { EffectivePermission } from "../catalog/permissionCatalog.ts";
import { recordAudit } from "../audit/auditLogger.ts";

export type ReportExportActionType = "report.export_queue" | "report.export_audit_logs";

export interface ReportExportAuditActor {
  readonly id: number;
  readonly permissions: readonly EffectivePermission[];
}

export interface ReportExportAuditInput {
  readonly actionType: ReportExportActionType;
  readonly entityId: string;
  readonly actor: ReportExportAuditActor;
  readonly ipAddress: string | null;
  readonly rowCount: number;
  readonly fields: readonly string[];
  readonly filters: unknown;
  readonly presetId: number | null;
}

/**
 * Registra a exportação XLSX na trilha de auditoria dentro da transação do
 * chamador. O `new_value` guarda apenas metadados — nunca o conteúdo exportado.
 */
export async function recordReportExportAudit(
  trx: Knex.Transaction,
  input: ReportExportAuditInput,
): Promise<void> {
  await recordAudit(trx, {
    entityType: "report",
    actionType: input.actionType,
    entityId: input.entityId,
    userId: input.actor.id,
    newValue: JSON.stringify({
      format: "xlsx",
      rowCount: input.rowCount,
      fields: input.fields,
      filters: input.filters,
      presetId: input.presetId,
    }),
    ipAddress: input.ipAddress,
    changeOrigin: hasAdministrativeAuditOrigin(input.actor.permissions) ? "admin" : "internal",
  });
}
