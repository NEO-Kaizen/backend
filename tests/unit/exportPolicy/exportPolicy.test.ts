import { describe, expect, it } from "vitest";
import {
  auditLogExportFields,
  parseFieldsParam,
  queueExportFields,
  resolveFields,
} from "../../../src/shared/export/exportPolicy.ts";

describe("exportPolicy", () => {
  it("parseFieldsParam aceita string csv e array", () => {
    expect(parseFieldsParam("protocol,status, status")).toEqual(["protocol", "status"]);
    expect(parseFieldsParam(["protocol", "status"])).toEqual(["protocol", "status"]);
    expect(parseFieldsParam(undefined)).toBeUndefined();
  });

  it("resolveFields retorna todos os permitidos ao ator quando não há seleção", () => {
    const fullCols = resolveFields(auditLogExportFields, true, undefined);
    const scopedCols = resolveFields(auditLogExportFields, false, undefined);

    expect(fullCols.some((c) => c.key === "ip_address")).toBe(true);
    expect(scopedCols.some((c) => c.key === "ip_address")).toBe(false);
    expect(scopedCols.some((c) => c.key === "actor_name")).toBe(true);
  });

  it("resolveFields omite campo sensível solicitado sem Custódia total", () => {
    const cols = resolveFields(auditLogExportFields, false, ["actor_name", "ip_address"]);
    expect(cols.map((c) => c.key)).toEqual(["actor_name"]);
  });

  it("whitelist da fila contém os campos padrão", () => {
    const keys = queueExportFields.map((c) => c.key);
    expect(keys).toContain("protocol");
    expect(keys).toContain("status");
    expect(keys).toContain("completedAt");
  });
});
