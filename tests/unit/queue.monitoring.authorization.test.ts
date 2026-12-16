import { expect, it } from "vitest";
import { monitoringContext } from "../../src/modules/queue/queueMonitoring.repository.ts";

const req = (profileName?: string) =>
  ({
    user: profileName === undefined ? undefined : { profileName, id: "1" },
    app: { locals: {} },
  }) as never;

it("aceita apenas Analista e Visualizador no monitoramento RF01", () => {
  for (const p of ["Analista", "Visualizador"]) {
    expect(monitoringContext(req(p))?.profile).toBe(p);
  }
});

it("recusa Administrador, Solicitante e sessão sem perfil", () => {
  // Administrador conserva a fila comum; a exclusão é só do monitoramento RF01.
  expect(monitoringContext(req("Administrador"))).toBeUndefined();
  expect(monitoringContext(req("Solicitante"))).toBeUndefined();
  expect(monitoringContext(req())).toBeUndefined();
});
