import { describe, expect, it } from "vitest";
import { auditCatalog } from "../../src/shared/audit/auditCatalog.ts";

describe("catálogo de auditoria — Política de SLA", () => {
  it("registra as quatro entidades da política", () => {
    expect(auditCatalog).toHaveProperty("sla_policy");
    expect(auditCatalog).toHaveProperty("sla_calendar");
    expect(auditCatalog).toHaveProperty("sla_holiday");
    expect(auditCatalog).toHaveProperty("sla_alert_rule");
  });

  it("registra as ações de criação, ativação, calendário, feriado e limiar", () => {
    expect(auditCatalog.sla_policy.actions).toEqual(expect.arrayContaining(["create", "activate"]));
    expect(auditCatalog.sla_calendar.actions).toEqual(expect.arrayContaining(["update"]));
    expect(auditCatalog.sla_holiday.actions).toEqual(expect.arrayContaining(["create", "remove"]));
    expect(auditCatalog.sla_alert_rule.actions).toEqual(expect.arrayContaining(["update"]));
  });

  it("não cria ações fora do escopo da fundação", () => {
    expect(auditCatalog.sla_policy.actions).not.toContain("update");
    expect(auditCatalog.sla_policy.actions).not.toContain("remove");
  });
});
