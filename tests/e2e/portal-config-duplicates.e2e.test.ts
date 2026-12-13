import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import type { SystemSettingsRow } from "../../src/shared/types/systemSettings.ts";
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
  getSettingsRow: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalRepository = await import("../../src/modules/portalConfig/portalConfig.repository.ts");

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

function settingsRow(): SystemSettingsRow {
  return {
    settings_id: 1,
    platform_name: "MAAT",
    solicitation_mode: "PUBLIC",
    protocol_mask: "MAAT",
    duplicate_detection_enabled: true,
    duplicate_completed_window_months: 9,
    theme_id: 1,
    logo_light_url: null,
    logo_dark_url: null,
    logo_use_primary_color: false,
    avatar_light_url: null,
    avatar_dark_url: null,
    login_image_light_url: null,
    login_image_dark_url: null,
    favicon_light_url: null,
    favicon_dark_url: null,
    inactivity_threshold_ms: 432000000,
    updated_by: null,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: null,
  };
}

function sessionWithPermissions(permissionKeys: readonly string[]): { cookie: string } {
  vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(
    permissionKeys.map((permissionKey) => ({
      permission_key: permissionKey,
      custody: "global",
    })),
  );
  return { cookie: `session_id=${makeToken()}` };
}

describe("E2E — GET /portal-config/duplicates", () => {
  it("exige sessão", async () => {
    const response = await new TestClient(server.baseUrl).get("/portal-config/duplicates");

    expectErrorEnvelope(response, { statusCode: 401 });
    expect(portalRepository.getSettingsRow).not.toHaveBeenCalled();
  });

  it("nega sessão sem a permissão de leitura", async () => {
    const response = await new TestClient(server.baseUrl).get(
      "/portal-config/duplicates",
      sessionWithPermissions(["category:read"]),
    );

    expectErrorEnvelope(response, { statusCode: 403 });
    expect(portalRepository.getSettingsRow).not.toHaveBeenCalled();
  });

  it("devolve o estado vigente para quem tem portal_setting:read", async () => {
    vi.mocked(portalRepository.getSettingsRow).mockResolvedValue(settingsRow());
    const response = await new TestClient(server.baseUrl).get(
      "/portal-config/duplicates",
      sessionWithPermissions(["portal_setting:read"]),
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ enabled: true, completedWindowMonths: 9 });
    expect(portalRepository.getSettingsRow).toHaveBeenCalledTimes(1);
  });

  it("Administrador com portal_setting:manage também lê", async () => {
    vi.mocked(portalRepository.getSettingsRow).mockResolvedValue(settingsRow());
    const response = await new TestClient(server.baseUrl).get(
      "/portal-config/duplicates",
      sessionWithPermissions(["portal_setting:read", "portal_setting:manage"]),
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ enabled: true, completedWindowMonths: 9 });
  });
});
