import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  auditExportQuerySchema,
  auditHistoryQuerySchema,
} from "../../src/modules/auditHistory/auditHistory.schema.ts";

describe("auditHistory schemas — datas", () => {
  it("aceita datas reais, inclusive 29/02 de ano bissexto", () => {
    assert.ok(auditHistoryQuerySchema.safeParse({ from: "2028-02-29", to: "2028-03-01" }).success);
  });

  it("rejeita datas de calendário inexistentes em vez de normalizá-las", () => {
    for (const value of ["2026-02-30", "2026-04-31", "2026-02-29", "2026-13-01", "2026-00-10"]) {
      assert.equal(auditHistoryQuerySchema.safeParse({ from: value }).success, false, value);
      assert.equal(auditExportQuerySchema.safeParse({ to: value }).success, false, value);
    }
  });

  it("rejeita intervalo invertido na listagem e na exportação", () => {
    const range = { from: "2026-12-10", to: "2026-12-01" };
    assert.equal(auditHistoryQuerySchema.safeParse(range).success, false);
    assert.equal(auditExportQuerySchema.safeParse(range).success, false);
    assert.ok(auditExportQuerySchema.safeParse({ from: "2026-12-01", to: "2026-12-01" }).success);
  });
});
