import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import { fetchSchemaSnapshot } from "./schemaExport.repository.ts";
import { buildSchemaSql, summarizeSchema, type SchemaStats } from "./schemaExport.sqlBuilder.ts";

const BUSINESS_TIME_ZONE = "America/Sao_Paulo";

const filenameDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export interface SchemaExportInput {
  userId: number;
  ipAddress: string | undefined;
}

export interface SchemaExportResult {
  content: string;
  filename: string;
  stats: SchemaStats;
}

/**
 * Gera o dump DDL do schema `public` a partir do catálogo do PostgreSQL.
 *
 * Leitura e auditoria acontecem na mesma transação `repeatable read`: o
 * arquivo reflete um único snapshot do catálogo e o evento só existe se a
 * geração terminar com sucesso.
 */
export async function exportDatabaseSchema(input: SchemaExportInput): Promise<SchemaExportResult> {
  return db.transaction(
    async (trx) => {
      const snapshot = await fetchSchemaSnapshot(trx);
      const content = buildSchemaSql(snapshot);
      const stats = summarizeSchema(snapshot);

      await recordAudit(trx, {
        entityType: "settings",
        entityId: "settings",
        actionType: "settings.export_sql",
        userId: input.userId,
        previousValue: null,
        newValue: canonicalJson({
          ...stats,
          bytes: Buffer.byteLength(content, "utf8"),
        }),
        ipAddress: input.ipAddress ?? null,
        changeOrigin: "admin",
      });

      return {
        content,
        filename: `schema-${filenameDateFormatter.format(new Date())}.sql`,
        stats,
      };
    },
    { isolationLevel: "repeatable read" },
  );
}
