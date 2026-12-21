import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { AppError } from "../../src/shared/errors/AppError.ts";
import { makeAuthState, makeToken } from "../helpers/factories.ts";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listProfilePermissions: vi.fn(),
}));

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
}));

vi.mock("../../src/modules/connectors/connectors.service.ts", () => ({
  getEmailConfig: vi.fn(),
  updateEmailConfig: vi.fn(),
  listPendingOperations: vi.fn(),
  reprocessOperations: vi.fn(),
  testEmailConnection: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalConfigRepository =
  await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const service = await import("../../src/modules/connectors/connectors.service.ts");

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

function permissionRowsFor(profileLabel: string) {
  const profile = BASE_PROFILES.find(
    (candidate) => candidate.profileName.toLowerCase() === profileLabel.toLowerCase(),
  );

  return (profile?.permissions ?? []).map(({ key, custody }) => ({
    permission_key: key,
    custody,
  }));
}

async function authenticatedSession(profileLabel = "Administrador") {
  vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("PUBLIC");
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ full_name: "Admin", email: "admin@neo.com" }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    permissionRowsFor(profileLabel),
  );
  clearAllCaches();
  return { cookie: `session_id=${makeToken()}` };
}

beforeEach(() => {
  clearAllCaches();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.resetAllMocks();
  clearAllCaches();
});

afterAll(async () => {
  await server.close();
});

describe("E2E — /connectors (RF31)", () => {
  it("exige sessão e connector:manage em todas as rotas", async () => {
    const client = new TestClient(server.baseUrl);

    expectErrorEnvelope(await client.get("/connectors/email"), { statusCode: 401 });
    expectErrorEnvelope(await client.patch("/connectors/email", { host: "smtp.example.com" }), {
      statusCode: 401,
    });
    expectErrorEnvelope(await client.post("/connectors/email/test", { to: "a@example.com" }), {
      statusCode: 401,
    });

    const headers = await authenticatedSession("Solicitante");
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([]);
    clearAllCaches();
    expectErrorEnvelope(await client.get("/connectors/email", headers), { statusCode: 403 });
    expect(service.getEmailConfig).not.toHaveBeenCalled();
  });

  it("rejeita PATCH vazio e propaga 409 de reprocesso na borda HTTP", async () => {
    const headers = await authenticatedSession();
    const client = new TestClient(server.baseUrl);

    expectErrorEnvelope(await client.patch("/connectors/email", {}, headers), { statusCode: 400 });
    expect(service.updateEmailConfig).not.toHaveBeenCalled();

    vi.mocked(service.reprocessOperations).mockRejectedValue(
      new AppError("Operação ainda não é elegível.", 409, "connector_operation_not_reprocessable"),
    );
    expectErrorEnvelope(
      await client.post("/connectors/email/reprocess", { operationId: undefined }, headers),
      { statusCode: 409, code: "connector_operation_not_reprocessable" },
    );
  });

  it("limita o teste de e-mail a 5 envios por janela", async () => {
    const headers = await authenticatedSession();
    const client = new TestClient(server.baseUrl);
    vi.mocked(service.testEmailConnection).mockResolvedValue({ sent: true, provider: "smtp" });

    for (let index = 0; index < 5; index += 1) {
      const response = await client.post(
        "/connectors/email/test",
        { to: "destino@example.com" },
        headers,
      );
      expect(response.status).toBe(200);
    }
    expect(service.testEmailConnection).toHaveBeenCalledTimes(5);

    expectErrorEnvelope(
      await client.post("/connectors/email/test", { to: "destino@example.com" }, headers),
      { statusCode: 429, code: "rate_limited" },
    );
  });
});
