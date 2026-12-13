import { inspect } from "node:util";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { DemandBlock, InternalRequestRow } from "../../src/shared/types/requests.ts";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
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

// A recusa por Permissão é auditada pelo gate; aqui o foco é o gate HTTP.
vi.mock("../../src/shared/audit/accessDenied.ts", () => ({
  recordAccessDeniedAttempt: vi.fn(),
}));

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
}));

vi.mock("../../src/modules/duplicates/duplicates.repository.ts", () => ({
  isDuplicateDetectionEnabled: vi.fn(),
  findPublishedPublicIdByRequestId: vi.fn(),
}));

vi.mock("../../src/modules/duplicates/indexLifecycle.ts", () => ({
  searchDuplicateIndex: vi.fn(),
}));

vi.mock("../../src/modules/requests/requests.repository.ts", () => ({
  findInternalRequestByProtocol: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalConfigRepository =
  await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const duplicatesRepository = await import("../../src/modules/duplicates/duplicates.repository.ts");
const indexLifecycle = await import("../../src/modules/duplicates/indexLifecycle.ts");
const requestsRepository = await import("../../src/modules/requests/requests.repository.ts");
const accessDenied = await import("../../src/shared/audit/accessDenied.ts");

function permissionRowsFor(profileName: string) {
  const profile = BASE_PROFILES.find(
    (candidate) => candidate.profileName.toLowerCase() === profileName.toLowerCase(),
  );

  return (profile?.permissions ?? []).map(({ key, custody }) => ({
    permission_key: key,
    custody,
  }));
}

const DEMAND: DemandBlock = {
  title: "Automatizar conciliação bancária",
  requestType: "Automação",
  category: "Automação",
  processName: "Conciliação bancária mensal",
  description: "Conferência manual de extratos.",
  problem: "Retrabalho no fechamento.",
  expectedResult: "Conciliação automática.",
  justification: "Reduzir esforço manual.",
};

const ITEM = {
  publicId: "8f14e45f-ea3a-4b2c-9c1d-1f7a5e6b2c90",
  title: "Automatizar conciliação bancária",
  summary: "Conferência manual de extratos.\n\nRetrabalho no fechamento.",
  category: "Automação",
  status: "Em andamento",
  period: "2026-Q4",
};

const SECOND_ITEM = {
  ...ITEM,
  publicId: "22222222-2222-4222-8222-222222222222",
  title: "Conciliação bancária automática",
};

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("PUBLIC");
  vi.mocked(duplicatesRepository.isDuplicateDetectionEnabled).mockResolvedValue(true);
  vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([]);
  // Sessão válida tem `request:track` por padrão; o caso 403 sobrescreve.
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    permissionRowsFor("Solicitante"),
  );
});

afterEach(() => {
  vi.resetAllMocks();
});

afterAll(async () => {
  await server.close();
});

describe("E2E — POST /requests/duplicates/check", () => {
  it("responde 200 com o contrato exato e Cache-Control: no-store", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([{ ...ITEM, score: 1000 }]);

    const client = new TestClient(server.baseUrl);
    const response = await client.post("/requests/duplicates/check", { demand: DEMAND });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.body).toEqual({ confidence: "high", items: [ITEM] });

    const body = response.body as { items: Record<string, unknown>[] };
    expect(Object.keys(body).sort()).toEqual(["confidence", "items"]);
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual([
      "category",
      "period",
      "publicId",
      "status",
      "summary",
      "title",
    ]);
    expect(indexLifecycle.searchDuplicateIndex).toHaveBeenCalledWith(expect.any(String), 20);
  });

  it("mantém high para dois hits empatados e devolve os dois itens", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      { ...ITEM, score: 1000 },
      { ...SECOND_ITEM, score: 1000 },
    ]);

    const client = new TestClient(server.baseUrl);
    const response = await client.post("/requests/duplicates/check", { demand: DEMAND });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ confidence: "high", items: [ITEM, SECOND_ITEM] });
  });

  it("mantém high e filtra candidato fora da margem de proximidade", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      { ...ITEM, score: 1000 },
      { ...SECOND_ITEM, score: 100 },
    ]);

    const client = new TestClient(server.baseUrl);
    const response = await client.post("/requests/duplicates/check", { demand: DEMAND });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ confidence: "high", items: [ITEM] });
  });

  it("topo abaixo do piso devolve none, sem faixa média", async () => {
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([{ ...ITEM, score: 50 }]);

    const client = new TestClient(server.baseUrl);
    const response = await client.post("/requests/duplicates/check", { demand: DEMAND });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ confidence: "none", items: [] });
  });

  it("degrada para 200 vazio e loga a causa quando a busca falha", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(duplicatesRepository.isDuplicateDetectionEnabled).mockRejectedValue(
      new Error("banco indisponível"),
    );

    const client = new TestClient(server.baseUrl);
    const response = await client.post("/requests/duplicates/check", { demand: DEMAND });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.body).toEqual({ confidence: "none", items: [] });
    expect(consoleError).toHaveBeenCalledOnce();
  });

  it("recusa body inválido com 422 e fields", async () => {
    const client = new TestClient(server.baseUrl);

    const missing = await client.post("/requests/duplicates/check", {
      demand: { ...DEMAND, title: undefined },
    });
    expectErrorEnvelope(missing, { statusCode: 422 });
    expect((missing.body as { fields?: Record<string, string> }).fields).toHaveProperty(
      "demand.title",
    );

    const unknownDemandKey = await client.post("/requests/duplicates/check", {
      demand: { ...DEMAND, protocol: "MAAT-ABCD-EFGH" },
    });
    expectErrorEnvelope(unknownDemandKey, { statusCode: 422 });

    const unknownRootKey = await client.post("/requests/duplicates/check", {
      demand: DEMAND,
      email: "maria@neo.com",
    });
    expectErrorEnvelope(unknownRootKey, { statusCode: 422 });

    expect(duplicatesRepository.isDuplicateDetectionEnabled).not.toHaveBeenCalled();
    expect(indexLifecycle.searchDuplicateIndex).not.toHaveBeenCalled();
  });

  it("exige sessão no modo AUTHENTICATED (401)", async () => {
    vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("AUTHENTICATED");

    const client = new TestClient(server.baseUrl);
    const response = await client.post("/requests/duplicates/check", { demand: DEMAND });

    expectErrorEnvelope(response, { statusCode: 401 });
    expect(duplicatesRepository.isDuplicateDetectionEnabled).not.toHaveBeenCalled();
    expect(indexLifecycle.searchDuplicateIndex).not.toHaveBeenCalled();
  });
});

describe("E2E — JSON malformado", () => {
  const CANARY = "segredoQA208";
  const MALFORMED = `{"demand":{"title":"${CANARY} conciliação", "description": 1`;

  function captureConsole() {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const logged = () =>
      [...errorSpy.mock.calls, ...warnSpy.mock.calls]
        .map((args) => inspect(args, { depth: 6 }))
        .join("\n");

    return { errorSpy, warnSpy, logged };
  }

  it("POST /requests/duplicates/check responde genérico e não loga o corpo", async () => {
    const { warnSpy, logged } = captureConsole();

    const client = new TestClient(server.baseUrl);
    const response = await client.request("POST", "/requests/duplicates/check", {
      rawBody: MALFORMED,
      headers: { "content-type": "application/json" },
    });

    expectErrorEnvelope(response, { statusCode: 400, message: "JSON inválido." });
    expect(response.text).not.toContain(CANARY);
    expect(response.text).not.toMatch(/property value|at position/i);
    expect(warnSpy).toHaveBeenCalledWith("[JSON inválido]", "POST", "/requests/duplicates/check");
    expect(logged()).not.toContain(CANARY);
  });

  it("POST /requests com JSON malformado responde genérico e não loga o corpo", async () => {
    const { warnSpy, logged } = captureConsole();

    const client = new TestClient(server.baseUrl);
    const response = await client.request("POST", "/requests", {
      rawBody: MALFORMED,
      headers: { "content-type": "application/json" },
    });

    expectErrorEnvelope(response, { statusCode: 400, message: "JSON inválido." });
    expect(response.text).not.toContain(CANARY);
    expect(response.text).not.toMatch(/property value|at position/i);
    expect(warnSpy).toHaveBeenCalledWith("[JSON inválido]", "POST", "/requests");
    expect(logged()).not.toContain(CANARY);
  });
});

function makeRequestRow(overrides: Partial<InternalRequestRow> = {}): InternalRequestRow {
  return {
    request_id: "42",
    requester_user_id: 1,
    requester_name: "Maria Solicitante",
    requester_email: "maria@neo.com",
    title: DEMAND.title,
    request_type: DEMAND.requestType,
    category: DEMAND.category,
    process_name: DEMAND.processName,
    need_description: DEMAND.description,
    problem_opportunity: DEMAND.problem,
    expected_result: DEMAND.expectedResult,
    justification: DEMAND.justification,
    ...overrides,
  } as unknown as InternalRequestRow;
}

const OWN_PUBLIC_ID = "11111111-1111-4111-8111-111111111111";
const PROTOCOL = "MAAT-ABCD-EFGH";

function mockSolicitanteSession(): void {
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({
      profile_name: "solicitante",
      profile_id: PROFILE_IDS.Solicitante as number,
    }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    permissionRowsFor("Solicitante"),
  );
}

function solicitanteCookie(): Record<string, string> {
  return { cookie: `session_id=${makeToken({ id: "1" })}` };
}

describe("E2E — GET /requests/:protocol/duplicates", () => {
  it("exige identidade no modo PUBLIC (401 genérico)", async () => {
    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`);

    expectErrorEnvelope(response, { statusCode: 401 });
    expect(requestsRepository.findInternalRequestByProtocol).not.toHaveBeenCalled();
  });

  it("sessão sem request:track recebe 403 igual ao tracking", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({
        profile_name: "solicitante",
        profile_id: PROFILE_IDS.Solicitante as number,
      }),
    );
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([]);

    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`, solicitanteCookie());

    expectErrorEnvelope(response, {
      statusCode: 403,
      message: "Acesso restrito à permissão request:track",
      code: "INSUFFICIENT_ROLE_PERMISSIONS",
    });
    expect(requestsRepository.findInternalRequestByProtocol).not.toHaveBeenCalled();
    expect(duplicatesRepository.findPublishedPublicIdByRequestId).not.toHaveBeenCalled();
    expect(indexLifecycle.searchDuplicateIndex).not.toHaveBeenCalled();
    expect(accessDenied.recordAccessDeniedAttempt).toHaveBeenCalledOnce();
  });

  it("perfil interno dono da Solicitação usa a mesma autorização do Acompanhamento", async () => {
    vi.mocked(authRepository.getAuthState).mockResolvedValue(
      makeAuthState({
        profile_name: "analista",
        profile_id: PROFILE_IDS.Analista as number,
      }),
    );
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
      permissionRowsFor("Analista"),
    );
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(makeRequestRow());
    vi.mocked(duplicatesRepository.findPublishedPublicIdByRequestId).mockResolvedValue(
      OWN_PUBLIC_ID,
    );
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([{ ...ITEM, score: 1000 }]);

    const token = makeToken({ id: "1", email: "maria@neo.com" });
    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`, {
      cookie: `session_id=${token}`,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ confidence: "high", items: [ITEM] });
  });

  it("terceiro autenticado recebe 404 sem revelar a existência", async () => {
    mockSolicitanteSession();
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(
      makeRequestRow({ requester_user_id: 2 }),
    );

    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`, solicitanteCookie());

    expectErrorEnvelope(response, { statusCode: 404, message: /encontrado/ });
  });

  it("sessão do Solicitante com Posse devolve o DTO do alerta e exclui a própria Solicitação", async () => {
    mockSolicitanteSession();
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(makeRequestRow());
    vi.mocked(duplicatesRepository.findPublishedPublicIdByRequestId).mockResolvedValue(
      OWN_PUBLIC_ID,
    );
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([
      { ...ITEM, publicId: OWN_PUBLIC_ID, score: 2000 },
      { ...ITEM, score: 1000 },
    ]);

    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`, solicitanteCookie());

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.body).toEqual({ confidence: "high", items: [ITEM] });
  });

  it("responde vazio quando a própria Solicitação não está publicada", async () => {
    mockSolicitanteSession();
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(makeRequestRow());
    vi.mocked(duplicatesRepository.findPublishedPublicIdByRequestId).mockResolvedValue(undefined);
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([{ ...ITEM, score: 1000 }]);

    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`, solicitanteCookie());

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ confidence: "none", items: [] });
  });

  it("identidade pública válida devolve a seção no modo PUBLIC", async () => {
    vi.mocked(requestsRepository.findInternalRequestByProtocol).mockResolvedValue(makeRequestRow());
    vi.mocked(duplicatesRepository.findPublishedPublicIdByRequestId).mockResolvedValue(
      OWN_PUBLIC_ID,
    );
    vi.mocked(indexLifecycle.searchDuplicateIndex).mockReturnValue([{ ...ITEM, score: 1000 }]);

    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${PROTOCOL}/duplicates`, {
      "x-requester-identity": JSON.stringify({
        name: "Maria Solicitante",
        email: "maria@neo.com",
      }),
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ confidence: "high", items: [ITEM] });
  });
});
