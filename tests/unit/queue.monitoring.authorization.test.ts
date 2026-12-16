import { expect, it } from "vitest";
import { monitoringContext } from "../../src/modules/queue/queueMonitoring.repository.ts";

const req = (profileName?: string) =>
  ({
    user: profileName === undefined ? undefined : { profileName, id: "1" },
    app: { locals: {} },
  }) as never;

it("aceita Administrador, Analista e Visualizador no monitoramento", () => {
  for (const p of ["Administrador", "Analista", "Visualizador"]) {
    expect(monitoringContext(req(p))?.profile).toBe(p);
  }
});

it("recusa Solicitante e sessão sem perfil", () => {
  expect(monitoringContext(req("Solicitante"))).toBeUndefined();
  expect(monitoringContext(req())).toBeUndefined();
});
