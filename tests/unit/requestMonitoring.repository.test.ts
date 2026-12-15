import { describe, expect, it } from "vitest";
import {
  buildLastActivityAtSql,
  buildLastActivityLeftJoinSql,
  buildLastActivityLateralSql,
} from "../../src/shared/requestMonitoring.repository.ts";

describe("requestMonitoring repository — última movimentação compartilhada", () => {
  it("reutiliza todas as fontes reconhecidas, inclui reabertura e exclui acesso negado", () => {
    const sql = buildLastActivityLateralSql("requests", "?");

    expect(sql).toContain("a.entity_type = 'request'");
    expect(sql).toContain("a.action_type <> 'request.access_denied'");
    expect(sql).toContain("a.entity_type = 'mapping'");
    expect(sql).toContain("a.entity_type = 'pending_item'");
    expect(sql).toContain("request_internal_notes");
    expect(sql).toContain("a.entity_type IN ('conversation', 'conversation_message')");
    expect(sql).toContain("a.request_protocol = requests.protocol");
    expect(sql).toContain("activity.occurred_at <= ?");
  });

  it("última movimentação é MAX; sem evento próprio usa a abertura original", () => {
    expect(buildLastActivityLateralSql("r", "parameters.end_at")).toContain(
      "SELECT MAX(activity.occurred_at) AS occurred_at",
    );
    expect(buildLastActivityAtSql("requests")).toBe(
      "GREATEST(requests.created_at, COALESCE(last_activity.occurred_at, requests.created_at))",
    );
  });

  it("LEFT JOIN completo reutiliza o mesmo LATERAL", () => {
    expect(buildLastActivityLeftJoinSql("r", "parameters.end_at")).toBe(
      `LEFT JOIN ${buildLastActivityLateralSql("r", "parameters.end_at")}`,
    );
  });
});
