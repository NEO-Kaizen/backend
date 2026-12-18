import { expect, it } from "vitest";
import { monitoringContext } from "../../src/modules/queue/queueMonitoring.repository.ts";
import type { EffectivePermission } from "../../src/shared/catalog/permissionCatalog.ts";

const req = (permissions?: EffectivePermission[]) =>
  ({
    user: { profileName: "Qualquer", id: "1" },
    permissions,
    app: { locals: {} },
  }) as never;

it("autoriza o monitoramento pela custódia existente de queue:read", () => {
  expect(monitoringContext(req([{ key: "queue:read", custody: "all" }]))?.custodia).toBe("all");
  expect(monitoringContext(req([{ key: "queue:read", custody: "assigned" }]))?.custodia).toBe(
    "assigned",
  );
});

it("recusa sem queue:read ou sem sessão, independentemente do nome do Perfil", () => {
  expect(monitoringContext(req([]))).toBeUndefined();
  expect(monitoringContext(req())).toBeUndefined();
  expect(monitoringContext({ app: { locals: {} } } as never)).toBeUndefined();
});
