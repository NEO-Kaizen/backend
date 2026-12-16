import db from "../../database/conection.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import * as repository from "./portalConfig.export.repository.ts";

function quoteIdentifier(identifier: string): string {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function orderViews<T extends { readonly name: string; readonly depends_on?: string[] }>(
  views: readonly T[],
): T[] {
  const byName = new Map(views.map((view) => [view.name, view]));
  const ordered: T[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (view: T): void => {
    if (visited.has(view.name)) return;
    if (visiting.has(view.name))
      throw new Error("Dependência circular entre views do schema público.");
    visiting.add(view.name);
    for (const dependency of view.depends_on ?? []) {
      const parent = byName.get(dependency);
      if (parent) visit(parent);
    }
    visiting.delete(view.name);
    visited.add(view.name);
    ordered.push(view);
  };
  for (const view of views) visit(view);
  return ordered;
}

export async function exportPublicSchema(
  userId: number,
  ipAddress: string | undefined,
): Promise<string> {
  const catalog = await repository.listSchemaDefinitions();
  const statements = [
    "-- PostgreSQL public schema structure export; no table data included.",
    "SET search_path = public;",
    ...catalog.types.map((row) => row.definition),
    ...catalog.sequences.map((row) => row.definition),
    ...catalog.functions.map((row) => row.definition),
    ...catalog.tables.map(
      (row) => `CREATE TABLE public.${quoteIdentifier(row.name)} (\n${row.definition}\n);`,
    ),
    ...catalog.sequences.flatMap((row) => (row.owned_by ? [row.owned_by] : [])),
    ...catalog.constraints.map((row) => row.definition),
    ...catalog.indexes.map((row) => row.definition),
    ...catalog.triggers.map((row) => row.definition),
    ...orderViews(catalog.views).map((row) => row.definition),
  ];
  const sql = `${statements.join("\n\n")}\n`;

  await db.transaction(async (trx) => {
    await recordAudit(trx, {
      entityType: "settings",
      entityId: "public-schema",
      actionType: "settings.export_sql",
      userId,
      ipAddress: ipAddress ?? null,
      newValue: JSON.stringify({
        schema: "public",
        tables: catalog.tables.length,
        views: catalog.views.length,
        indexes: catalog.indexes.length,
      }),
    });
  });

  return sql;
}
