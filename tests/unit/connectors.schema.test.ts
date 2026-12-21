import { describe, expect, it } from "vitest";
import { updateEmailConfigSchema } from "../../src/modules/connectors/connectors.schema.ts";

describe("schema de configuração do Conector", () => {
  it("aceita credencial vazia, que na service mantém a atual", () => {
    const parsed = updateEmailConfigSchema.safeParse({ credential: "" });
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.credential).toBe("");
  });

  it("rejeita campos fora do contrato", () => {
    expect(updateEmailConfigSchema.safeParse({ secret: "x" }).success).toBe(false);
  });
});
