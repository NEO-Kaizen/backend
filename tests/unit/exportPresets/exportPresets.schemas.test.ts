import { describe, expect, it } from "vitest";
import { createPresetSchema } from "../../../src/modules/exportPresets/exportPresets.schemas.ts";

describe("exportPresets.schemas", () => {
  it("aceita preset de fila com filtros e campos válidos", () => {
    const parsed = createPresetSchema.safeParse({
      resource: "queue",
      name: "Fila Alta",
      config: {
        filters: { priority: "Alta", sortBy: "priority" },
        fields: ["protocol", "priority"],
      },
    });

    expect(parsed.success).toBe(true);
  });

  it("aceita preset de logs com entityType e actorId coercível", () => {
    const parsed = createPresetSchema.safeParse({
      resource: "audit_logs",
      name: "Logs de solicitação",
      config: { filters: { entityType: "request", actorId: "102" }, fields: ["audit_id"] },
    });

    expect(parsed.success).toBe(true);
  });

  it("rejeita filtros inválidos para o recurso na criação", () => {
    const queue = createPresetSchema.safeParse({
      resource: "queue",
      name: "Fila inválida",
      config: { filters: { priority: "Prioridade inexistente" } },
    });
    expect(queue.success).toBe(false);

    const logs = createPresetSchema.safeParse({
      resource: "audit_logs",
      name: "Logs inválidos",
      config: { filters: { entityType: "nao_existe" } },
    });
    expect(logs.success).toBe(false);
  });

  it("rejeita campos fora da whitelist do recurso", () => {
    const parsed = createPresetSchema.safeParse({
      resource: "queue",
      name: "Campos inválidos",
      config: { filters: {}, fields: ["protocol", "ip_address"] },
    });

    expect(parsed.success).toBe(false);
  });
});
