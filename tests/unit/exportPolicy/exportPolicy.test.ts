import { describe, expect, it } from "vitest";
import {
  auditLogExportFields,
  parseFieldsParam,
  queueExportFields,
  resolveFields,
} from "../../../src/shared/export/exportPolicy.ts"

describe("exportPolicy", () => {
  it("parseFieldsParam aceita string csv e array", () => {
    expect(parseFieldsParam("protocol,status, status")).toEqual(["protocol", "status"]);
    expect(parseFieldsParam(["protocol", "status"])).toEqual(["protocol", "status"]);
    expect(parseFieldsParam(undefined)).toBeUndefined();
  });

  it("resolveFields retorna todos os permitidos ao perfil quando não há seleção", () => {
    const adminCols = resolveFields(auditLogExportFields, "Administrador", undefined);
    const gestorCols = resolveFields(auditLogExportFields, "Gestor", undefined);

    expect(adminCols.some((c) => c.key === "ip_address")).toBe(true);
    expect(gestorCols.some((c) => c.key === "ip_address")).toBe(false);
    expect(gestorCols.some((c) => c.key === "actor_name")).toBe(true);
  });

  it("resolveFields omite campo solicitado que não é permitido ao perfil", () => {
    const cols = resolveFields(auditLogExportFields, "Gestor", ["actor_name", "ip_address"]);
    expect(cols.map((c) => c.key)).toEqual(["actor_name"]);
  });

  it("whitelist da fila contém os campos padrão", () => {
    const keys = queueExportFields.map((c) => c.key);
    expect(keys).toContain("protocol");
    expect(keys).toContain("status");
    expect(keys).toContain("completedAt");
  });
});