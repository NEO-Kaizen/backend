import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { makeAuthState, makeToken, PROFILE_IDS } from "../helpers/factories.ts";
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

vi.mock("../../src/modules/reports/reports.service.ts", () => ({
  getDashboard: vi.fn(),
  exportQueueCsv: vi.fn(),
}));

vi.mock("../../src/shared/audit/accessDenied.ts", () => ({
  recordAccessDeniedAttempt: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const reportsService = await import("../../src/modules/reports/reports.service.ts");

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

afterEach(() => {
  vi.clearAllMocks();
  clearAllCaches();
});

afterAll(async () => {
  await server.close();
});

function visualizerSession() {
  const profile = BASE_PROFILES.find((item) => item.profileName === "Visualizador");
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ profile_id: PROFILE_IDS.Visualizador, profile_name: "visualizador" }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    (profile?.permissions ?? []).map(({ key, custody }) => ({
      permission_key: key,
      custody,
    })),
  );
  return { cookie: `session_id=${makeToken()}` };
}

function sessionWithoutReportsPermission() {
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ profile_id: PROFILE_IDS.Solicitante, profile_name: "solicitante" }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
    { permission_key: "request:track", custody: "own" },
  ]);
  return { cookie: `session_id=${makeToken()}` };
}

describe("E2E — GET /reports/dashboard", () => {
  it("aplica Cache-Control também para erros de autenticação", async () => {
    const response = await new TestClient(server.baseUrl).get("/reports/dashboard");

    expectErrorEnvelope(response, { statusCode: 401 });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("retorna uma mensagem amigável para intervalo invertido e preserva o header", async () => {
    const response = await new TestClient(server.baseUrl).get(
      "/reports/dashboard?from=2026-02-02&to=2026-02-01",
      visualizerSession(),
    );

    expectErrorEnvelope(response, {
      statusCode: 400,
      message: "A data inicial não pode ser posterior à data final.",
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(reportsService.getDashboard).not.toHaveBeenCalled();
  });

  it("rejeita datas em formato inválido separadamente do intervalo invertido", async () => {
    const response = await new TestClient(server.baseUrl).get(
      "/reports/dashboard?from=data-invalida",
      visualizerSession(),
    );

    expectErrorEnvelope(response, {
      statusCode: 400,
      message: "Data inválida — use o formato AAAA-MM-DD.",
    });
    expect(reportsService.getDashboard).not.toHaveBeenCalled();
  });

  it("retorna 403 para sessão autenticada sem reports:read", async () => {
    const response = await new TestClient(server.baseUrl).get(
      "/reports/dashboard",
      sessionWithoutReportsPermission(),
    );

    expectErrorEnvelope(response, {
      statusCode: 403,
      message: "Acesso restrito à permissão reports:read",
    });
    expect(reportsService.getDashboard).not.toHaveBeenCalled();
  });

  it("rejeita data inicial futura com mensagem limpa", async () => {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const futureDate = tomorrow.toISOString().slice(0, 10);
    const response = await new TestClient(server.baseUrl).get(
      `/reports/dashboard?from=${futureDate}`,
      visualizerSession(),
    );

    expectErrorEnvelope(response, {
      statusCode: 400,
      message: "A data inicial não pode estar no futuro.",
    });
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("retorna 200 sem cache e encaminha os filtros validados", async () => {
    vi.mocked(reportsService.getDashboard).mockResolvedValue({} as never);
    const response = await new TestClient(server.baseUrl).get(
      "/reports/dashboard?from=2026-02-01&to=2026-02-28",
      visualizerSession(),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(reportsService.getDashboard).toHaveBeenCalledWith({
      from: "2026-02-01",
      to: "2026-02-28",
    });
  });
});
