import type { Knex } from "knex";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import type { ComposedAuditAction } from "../../shared/audit/auditCatalog.ts";

type ConnectorAction = ComposedAuditAction<"connector">;

/** Auditoria dos atos de ator sobre a configuração global do Conector. */
export async function recordConnectorAudit(
  trx: Knex.Transaction,
  entry: {
    readonly actionType: ConnectorAction;
    readonly userId: number;
    readonly previousValue?: string | null;
    readonly newValue?: string | null;
    readonly note?: string | null;
  },
): Promise<string> {
  return recordAudit(trx, {
    entityType: "connector",
    entityId: "email",
    actionType: entry.actionType,
    userId: entry.userId,
    previousValue: entry.previousValue ?? null,
    newValue: entry.newValue ?? null,
    note: entry.note ?? null,
    changeOrigin: "admin",
  });
}
