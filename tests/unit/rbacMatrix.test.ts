import { describe, expect, it } from "vitest";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { PERMISSION_CATALOG } from "../../src/shared/catalog/permissionCatalog.ts";

function profile(name: string) {
  const found = BASE_PROFILES.find((candidate) => candidate.profileName === name);
  if (!found) throw new Error(`Perfil base ausente: ${name}`);
  return found;
}

function grantOf(profileName: string, key: string) {
  return profile(profileName).permissions.find((permission) => permission.key === key);
}

describe("matriz de perfis base — atribuição", () => {
  it("o Analista não recebe request:assign", () => {
    expect(grantOf("Analista", "request:assign")).toBeUndefined();
  });

  it("o perfil de leitura (Visualizador) não recebe request:assign", () => {
    expect(grantOf("Visualizador", "request:assign")).toBeUndefined();
  });

  it("Administrador e Admin Root atribuem qualquer solicitação", () => {
    expect(grantOf("Administrador", "request:assign")).toEqual({
      key: "request:assign",
      custody: "all",
    });
    expect(grantOf("Admin Root", "request:assign")).toEqual({
      key: "request:assign",
      custody: "all",
    });
  });
});

describe("matriz de perfis base — Política de SLA", () => {
  it("expõe apenas as duas chaves sla_policy no catálogo", () => {
    expect(PERMISSION_CATALOG.filter((entry) => entry.key.startsWith("sla:"))).toEqual([]);
    expect(PERMISSION_CATALOG.filter((entry) => entry.key.startsWith("sla_policy:"))).toHaveLength(
      2,
    );
  });

  it("o Visualizador lê a política sem gerenciá-la", () => {
    expect(grantOf("Visualizador", "sla_policy:read")).toEqual({
      key: "sla_policy:read",
      custody: "global",
    });
    expect(grantOf("Visualizador", "sla_policy:manage")).toBeUndefined();
  });

  it("Administrador e Admin Root leem e gerenciam a política", () => {
    for (const name of ["Administrador", "Admin Root"]) {
      expect(grantOf(name, "sla_policy:read")).toEqual({
        key: "sla_policy:read",
        custody: "global",
      });
      expect(grantOf(name, "sla_policy:manage")).toEqual({
        key: "sla_policy:manage",
        custody: "global",
      });
    }
  });

  it("Solicitante e Analista não recebem chave de política", () => {
    for (const name of ["Solicitante", "Analista"]) {
      expect(grantOf(name, "sla_policy:read")).toBeUndefined();
      expect(grantOf(name, "sla_policy:manage")).toBeUndefined();
    }
  });
});

describe("matriz de perfis base — composição", () => {
  it("cobre exatamente o catálogo para os perfis com todas as chaves", () => {
    for (const name of ["Administrador", "Admin Root"]) {
      expect(profile(name).permissions.map((permission) => permission.key)).toEqual(
        PERMISSION_CATALOG.map((entry) => entry.key),
      );
    }
  });

  it("o Analista não recebe audit:read", () => {
    expect(grantOf("Analista", "audit:read")).toBeUndefined();
  });

  it("o Analista mantém as chaves de escrita da solicitação sem atribuir", () => {
    expect(grantOf("Analista", "request:write")?.custody).toBe("assigned");
    expect(grantOf("Analista", "request:status_change")?.custody).toBe("assigned");
    expect(grantOf("Analista", "triage:write")?.custody).toBe("assigned");
    expect(grantOf("Analista", "pending_item:review")?.custody).toBe("assigned");
  });

  it("a pausa de SLA fica com o Analista (assigned) e os administradores (all)", () => {
    expect(grantOf("Analista", "request:sla_pause")).toEqual({
      key: "request:sla_pause",
      custody: "assigned",
    });
    expect(grantOf("Administrador", "request:sla_pause")?.custody).toBe("all");
    expect(grantOf("Admin Root", "request:sla_pause")?.custody).toBe("all");
    expect(grantOf("Visualizador", "request:sla_pause")).toBeUndefined();
    expect(grantOf("Solicitante", "request:sla_pause")).toBeUndefined();
  });

  it("distribui as chaves da Conversa conforme a fase ativa", () => {
    expect(grantOf("Solicitante", "conversation:read")).toBeUndefined();
    expect(grantOf("Solicitante", "conversation:write")).toBeUndefined();
    expect(grantOf("Analista", "conversation:read")?.custody).toBe("assigned");
    expect(grantOf("Analista", "conversation:write")?.custody).toBe("assigned");
    expect(grantOf("Visualizador", "conversation:read")?.custody).toBe("all");
    expect(grantOf("Visualizador", "conversation:write")).toBeUndefined();
    expect(grantOf("Administrador", "conversation:read")?.custody).toBe("all");
    expect(grantOf("Administrador", "conversation:write")?.custody).toBe("all");
    expect(grantOf("Admin Root", "conversation:write")?.custody).toBe("all");
  });

  it("todo perfil base responde na própria Conversa pela posse de conversation:reply", () => {
    for (const name of ["Solicitante", "Analista", "Visualizador", "Administrador", "Admin Root"]) {
      expect(grantOf(name, "conversation:reply")).toEqual({
        key: "conversation:reply",
        custody: "own",
      });
    }
  });
});
