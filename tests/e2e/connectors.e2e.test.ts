import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { encryptCredential } from "../../src/shared/crypto/credentialCipher.ts";
import type { ConnectorConfigRow } from "../../src/modules/connectors/connectors.repository.ts";
import type { OperationRow } from "../../src/modules/connectors/connectors.repository.ts";
import { makeAuthState, makeToken } from "../helpers/factories.ts";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type HttpResult,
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

vi.mock("../../src/modules/portalConfig/portalConfig.service.ts", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../src/modules/portalConfig/portalConfig.service.ts")>();
  return {
    ...actual,
    getPortalConfig: vi.fn(async () => ({
      theme: { light: { primary: "#123456" } },
      assets: { logoLightUrl: null },
      platformName: "MAAT",
    })),
  };
});

// Fronteiras: repository, auditoria e SMTP. Controller + service reais.
vi.mock("../../src/modules/connectors/connectors.repository.ts", () => ({
  findRecipientEmails: vi.fn(),
  getConnectorConfig: vi.fn(),
  insertOperations: vi.fn(),
  lockConnectorConfig: vi.fn(),
  lockEmailOperation: vi.fn(),
  listPendingOperations: vi.fn(),
  recordConnectorTestResult: vi.fn(),
  resetOperations: vi.fn(),
  upsertConnectorConfig: vi.fn(),
}));

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

vi.mock("../../src/shared/email/smtpClient.ts", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/shared/email/smtpClient.ts")>();
  return { ...actual, sendEmail: vi.fn() };
});

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalConfigRepository =
  await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const repository = await import("../../src/modules/connectors/connectors.repository.ts");
const smtp = await import("../../src/shared/email/smtpClient.ts");
const { resetEmailTestRateLimit } =
  await import("../../src/modules/connectors/connectors.rateLimit.ts");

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

async function authenticatedSession(profileLabel = "Administrador", tokenId = "1") {
  vi.mocked(portalConfigRepository.getSolicitationMode).mockResolvedValue("PUBLIC");
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({ full_name: "Admin", email: "admin@neo.com" }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    permissionRowsFor(profileLabel),
  );
  clearAllCaches();
  return { cookie: `session_id=${makeToken({ id: tokenId })}` };
}

function configRow(): ConnectorConfigRow {
  return {
    connector_id: "f0000000-0000-4000-8000-000000000001",
    kind: "email",
    provider: "smtp",
    host: "smtp.example.com",
    port: 587,
    sender_email: "maat@example.com",
    sender_name: "MAAT",
    credential_ciphertext: "cipher",
    credential_iv: "iv",
    credential_tag: "tag",
    is_active: true,
    last_sync_at: null,
    last_error: null,
    last_error_kind: null,
    has_tested: false,
    last_test_at: null,
    last_test_result: null,
    updated_by: 1,
    updated_at: new Date("2026-12-20T12:00:00.000Z"),
  };
}

function pendingOperation(): OperationRow {
  return {
    operation_id: "f0000000-0000-4000-8000-000000000002",
    connector_kind: "email",
    event_type: "status_changed",
    event_key: "request.status_change:1",
    dedup_key: "email:request.status_change:1:7",
    recipient_email: "solicitante@example.com",
    recipient_user_id: 7,
    request_id: "1",
    protocol: "MAAT-ABCD-EFGH",
    payload: {},
    status: "pending",
    claim_token: null,
    leased_until: null,
    attempts: 0,
    next_attempt_at: new Date("2026-12-20T12:00:00.000Z"),
    last_error: null,
    last_error_kind: null,
    alert_pending: false,
    alert_reason: null,
    alert_attempts: 0,
    alert_quarantined: false,
    provider_message_id: null,
    created_at: new Date("2026-12-20T12:00:00.000Z"),
    completed_at: null,
  };
}

beforeEach(() => {
  clearAllCaches();
  resetEmailTestRateLimit();
  vi.clearAllMocks();
  vi.mocked(repository.getConnectorConfig).mockResolvedValue(undefined);
  vi.mocked(repository.listPendingOperations).mockResolvedValue([]);
  vi.mocked(repository.lockConnectorConfig).mockResolvedValue(configRow());
  vi.mocked(repository.upsertConnectorConfig).mockImplementation(async (input) => ({
    ...configRow(),
    host: input.host ?? configRow().host,
    port: input.port ?? configRow().port,
    is_active: input.isActive,
  }));
  vi.mocked(repository.lockEmailOperation).mockResolvedValue(pendingOperation());
  vi.mocked(repository.resetOperations).mockResolvedValue(0);
  vi.mocked(repository.recordConnectorTestResult).mockResolvedValue(undefined);
  vi.mocked(smtp.sendEmail).mockResolvedValue({ providerMessageId: "uuid-local" });
});

afterEach(() => {
  vi.resetAllMocks();
  clearAllCaches();
});

afterAll(async () => {
  await server.close();
});

describe("E2E — /connectors (RF31)", () => {
  it("exige sessão e connector:manage nas cinco rotas", async () => {
    const client = new TestClient(server.baseUrl);
    const protectedRequests: Array<(headers?: Record<string, string>) => Promise<HttpResult>> = [
      (headers) => client.get("/connectors/email", headers),
      (headers) => client.patch("/connectors/email", { isActive: false }, headers),
      (headers) => client.post("/connectors/email/test", { to: "destino@example.com" }, headers),
      (headers) => client.get("/connectors/email/pending", headers),
      (headers) => client.post("/connectors/email/reprocess", {}, headers),
    ];

    for (const request of protectedRequests) {
      expectErrorEnvelope(await request(), { statusCode: 401 });
    }

    const headers = await authenticatedSession("Solicitante");
    vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([]);
    clearAllCaches();
    for (const request of protectedRequests) {
      expectErrorEnvelope(await request(headers), { statusCode: 403 });
    }
    expect(repository.getConnectorConfig).not.toHaveBeenCalled();
    expect(repository.listPendingOperations).not.toHaveBeenCalled();
  });

  it("exerce controller + service reais em configuração, pendências e reprocesso", async () => {
    const headers = await authenticatedSession();
    const client = new TestClient(server.baseUrl);

    const config = await client.get("/connectors/email", headers);
    expect(config.status).toBe(200);
    expect(config.body).toMatchObject({ kind: "email", state: "inactive" });

    const patch = await client.patch("/connectors/email", { isActive: false }, headers);
    expect(patch.status).toBe(200);
    expect(repository.lockConnectorConfig).toHaveBeenCalled();
    expect(repository.upsertConnectorConfig).toHaveBeenCalled();

    const pending = await client.get("/connectors/email/pending", headers);
    expect(pending.status).toBe(200);
    expect(pending.body).toEqual({ items: [] });

    const reprocess = await client.post(
      "/connectors/email/reprocess",
      { operationId: pendingOperation().operation_id },
      headers,
    );
    expectErrorEnvelope(reprocess, {
      statusCode: 409,
      code: "connector_operation_not_reprocessable",
    });
    expect(repository.resetOperations).not.toHaveBeenCalled();
  });

  it("rejeita corpo vazio sem consumir cota e limita testes a 5 por conta", async () => {
    const headers = await authenticatedSession();
    const client = new TestClient(server.baseUrl);
    const sealed = await encryptCredential("app-password");
    vi.mocked(repository.getConnectorConfig).mockResolvedValue({
      ...configRow(),
      credential_ciphertext: sealed.ciphertext,
      credential_iv: sealed.iv,
      credential_tag: sealed.tag,
    });

    for (let index = 0; index < 5; index += 1) {
      expectErrorEnvelope(await client.post("/connectors/email/test", {}, headers), {
        statusCode: 400,
      });
    }

    for (let index = 0; index < 5; index += 1) {
      const response = await client.post(
        "/connectors/email/test",
        { to: "destino@example.com" },
        headers,
      );
      expect(response.status).toBe(200);
    }
    expect(smtp.sendEmail).toHaveBeenCalledTimes(5);

    expectErrorEnvelope(
      await client.post("/connectors/email/test", { to: "destino@example.com" }, headers),
      { statusCode: 429, code: "rate_limited" },
    );

    // O limite é por conta: outra identidade começa com cota cheia.
    const otherHeaders = await authenticatedSession("Administrador", "2");
    const otherResponse = await client.post(
      "/connectors/email/test",
      { to: "destino@example.com" },
      otherHeaders,
    );
    expect(otherResponse.status).toBe(200);
    expect(smtp.sendEmail).toHaveBeenCalledTimes(6);
  });
});
