import { describe, expect, it } from "vitest";
import type { EffectivePermission } from "../../../src/shared/catalog/permissionCatalog.ts";
import {
  auditLogExportFields,
  canViewSensitiveExportFields,
  parseFieldsParam,
  queueExportFields,
  resolveFields,
} from "../../../src/shared/export/exportPolicy.ts";

const adminPermissions: readonly EffectivePermission[] = [
  { key: "user:manage", custody: "global" },
  { key: "audit:read", custody: "all" },
];

const viewerPermissions: readonly EffectivePermission[] = [
  { key: "audit:read", custody: "all" },
  { key: "queue:export", custody: "all" },
];

describe("exportPolicy", () => {
  it("parseFieldsParam aceita string csv e array", () => {
    expect(parseFieldsParam("protocol,status, status")).toEqual(["protocol", "status"]);
    expect(parseFieldsParam(["protocol", "status"])).toEqual(["protocol", "status"]);
    expect(parseFieldsParam(undefined)).toBeUndefined();
  });

  it("resolveFields retorna todos os permitidos ao perfil quando não há seleção", () => {
    const adminCols = resolveFields(
      auditLogExportFields,
      canViewSensitiveExportFields(adminPermissions),
      undefined,
    );
    const viewerCols = resolveFields(
      auditLogExportFields,
      canViewSensitiveExportFields(viewerPermissions),
      undefined,
    );

    expect(adminCols.some((column) => column.key === "ip_address")).toBe(true);
    expect(viewerCols.some((column) => column.key === "ip_address")).toBe(false);
    expect(viewerCols.some((column) => column.key === "actor_name")).toBe(true);
  });

  it("resolveFields omite campo sensível solicitado por perfil sem a capacidade administrativa", () => {
    const cols = resolveFields(
      auditLogExportFields,
      canViewSensitiveExportFields(viewerPermissions),
      ["actor_name", "ip_address"],
    );
    expect(cols.map((column) => column.key)).toEqual(["actor_name"]);
  });

  it("canViewSensitiveExportFields exige a chave administrativa user:manage", () => {
    expect(canViewSensitiveExportFields(adminPermissions)).toBe(true);
    expect(canViewSensitiveExportFields(viewerPermissions)).toBe(false);
    expect(canViewSensitiveExportFields([])).toBe(false);
  });

  it("whitelist da fila contém os campos padrão", () => {
    const keys = queueExportFields.map((column) => column.key);
    expect(keys).toContain("protocol");
    expect(keys).toContain("status");
    expect(keys).toContain("completedAt");
  });
});
