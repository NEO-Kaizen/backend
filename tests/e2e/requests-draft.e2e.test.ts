import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { makeAuthState, makeRequestDraftPayload, makeToken } from "../helpers/factories.ts";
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

vi.mock("../../src/modules/requests/requests.service.ts", () => ({
  findRequest: vi.fn(),
  registerRequest: vi.fn(),
  listRequestsByEmail: vi.fn(),
  findInternalByProtocol: vi.fn(),
  getTracking: vi.fn(),
  updateInternalRequest: vi.fn(),
  listAssignees: vi.fn(),
  assignResponsible: vi.fn(),
  assignAnalyst: vi.fn(),
  updateRequestStatus: vi.fn(),
  getRequestDraft: vi.fn(),
  saveRequestDraft: vi.fn(),
  discardRequestDraft: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalConfigRepository =
  await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const service = await import("../../src/modules/requests/requests.service.ts");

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

async function authenticatedSession(profileLabel = "Solicitante") {
  vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("PUBLIC");
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ full_name: "Ana Conta", email: "ana.conta@neo.com" }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    permissionRowsFor(profileLabel),
  );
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

describe("E2E — /requests/draft (RF19)", () => {
  it("exige sessão em GET, PUT e DELETE", async () => {
    const client = new TestClient(server.baseUrl);

    expectErrorEnvelope(await client.get("/requests/draft"), { statusCode: 401 });
    expectErrorEnvelope(await client.put("/requests/draft", { draft: makeRequestDraftPayload() }), {
      statusCode: 401,
    });
    expectErrorEnvelope(await client.del("/requests/draft"), { statusCode: 401 });
  });

  it("exige a permissão request:create", async () => {
    const headers = await authenticatedSession();
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([]);
    clearAllCaches();
    const client = new TestClient(server.baseUrl);

    const response = await client.get("/requests/draft", headers);

    expectErrorEnvelope(response, { statusCode: 403 });
    expect(service.getRequestDraft).not.toHaveBeenCalled();
  });

  it("carrega o rascunho do usuário autenticado sem cache", async () => {
    const headers = await authenticatedSession();
    const responseBody = {
      draft: makeRequestDraftPayload(),
      updatedAt: "2026-12-19T12:00:00.000Z",
    };
    vi.mocked(service.getRequestDraft).mockResolvedValue(responseBody);
    const client = new TestClient(server.baseUrl);

    const response = await client.get("/requests/draft", headers);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(responseBody);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(service.getRequestDraft).toHaveBeenCalledWith(1);
  });

  it("valida e salva o rascunho vindo do frontend", async () => {
    const headers = await authenticatedSession();
    const draft = makeRequestDraftPayload({
      demand: { ...makeRequestDraftPayload().demand, title: "Título do rascunho" },
      currentStep: 2,
    });
    const responseBody = { draft, updatedAt: "2026-12-19T12:00:00.000Z" };
    vi.mocked(service.saveRequestDraft).mockResolvedValue(responseBody);
    const client = new TestClient(server.baseUrl);

    const response = await client.put("/requests/draft", { draft }, headers);

    expect(response.status).toBe(200);
    expect(response.body).toEqual(responseBody);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(service.saveRequestDraft).toHaveBeenCalledWith(1, draft);
  });

  it("responde 422 com fields quando o rascunho é inválido", async () => {
    const headers = await authenticatedSession();
    const draft = makeRequestDraftPayload();
    const { hasManualControlsDetail: _ignored, ...operational } = draft.operational;
    const client = new TestClient(server.baseUrl);

    const response = await client.put(
      "/requests/draft",
      { draft: { ...draft, operational } },
      headers,
    );

    expectErrorEnvelope(response, {
      statusCode: 422,
      fields: { "draft.operational.hasManualControlsDetail": "Campo obrigatório." },
    });
    expect(service.saveRequestDraft).not.toHaveBeenCalled();
  });

  it("descarta o rascunho e responde 204", async () => {
    const headers = await authenticatedSession();
    vi.mocked(service.discardRequestDraft).mockResolvedValue(undefined);
    const client = new TestClient(server.baseUrl);

    const response = await client.del("/requests/draft", headers);

    expect(response.status).toBe(204);
    expect(response.text).toBe("");
    expect(service.discardRequestDraft).toHaveBeenCalledWith(1);
  });
});
