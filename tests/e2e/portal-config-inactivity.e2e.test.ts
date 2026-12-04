import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { BASE_PROFILES } from "../../src/shared/catalog/baseProfiles.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import type { SystemSettingsRow } from "../../src/shared/types/systemSettings.ts";
import {
  makeAuthState,
  makeToken,
  PROFILE_IDS,
  profileLabelForName,
} from "../helpers/factories.ts";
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
  lockSettings: vi.fn(),
  getSettingsRow: vi.fn(),
  updateInactivityThreshold: vi.fn(),
}));

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({
  recordAudit: vi.fn(),
}));

const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const portalRepository = await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const auditLogger = await import("../../src/shared/audit/auditLogger.ts");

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

function permissionsFor(profileName: "Analista" | "Administrador") {
  const profile = BASE_PROFILES.find((item) => item.profileName === profileName);
  return (profile?.permissions ?? []).map(({ key, custody }) => ({
    permission_key: key,
    custody,
  }));
}

function sessionFor(profileName: "Analista" | "Administrador") {
  const profileLabel = profileLabelForName(profileName);
  vi.mocked(authRepository.getAuthState).mockResolvedValue(
    makeAuthState({
      profile_id: PROFILE_IDS[profileLabel] as number,
      profile_name: profileName.toLowerCase(),
    }),
  );
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue(permissionsFor(profileName));
  return { cookie: `session_id=${makeToken()}` };
}

function settingsRow(): SystemSettingsRow {
  return {
    settings_id: 1,
    platform_name: "MAAT",
    solicitation_mode: "PUBLIC",
    protocol_mask: "MAAT",
    duplicate_detection_enabled: false,
    duplicate_completed_window_months: 3,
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

describe("E2E — PATCH /portal-config/inactivity-threshold", () => {
  it("exige sessão", async () => {
    const response = await new TestClient(server.baseUrl).request(
      "PATCH",
      "/portal-config/inactivity-threshold",
      { body: { inactivityThresholdMs: 86400000 } },
    );

    expectErrorEnvelope(response, { statusCode: 401 });
    expect(portalRepository.updateInactivityThreshold).not.toHaveBeenCalled();
  });

  it("nega usuário sem a permissão administrativa", async () => {
    const response = await new TestClient(server.baseUrl).request(
      "PATCH",
      "/portal-config/inactivity-threshold",
      {
        body: { inactivityThresholdMs: 86400000 },
        headers: sessionFor("Analista"),
      },
    );

    expectErrorEnvelope(response, { statusCode: 403 });
    expect(portalRepository.updateInactivityThreshold).not.toHaveBeenCalled();
  });

  it("permite Administrador e registra settings.update", async () => {
    vi.mocked(portalRepository.getSettingsRow).mockResolvedValue(settingsRow());
    vi.mocked(portalRepository.updateInactivityThreshold).mockResolvedValue(undefined);
    const response = await new TestClient(server.baseUrl).request(
      "PATCH",
      "/portal-config/inactivity-threshold",
      {
        body: { inactivityThresholdMs: 86400000 },
        headers: sessionFor("Administrador"),
      },
    );

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ inactivityThresholdMs: 86400000 });
    expect(portalRepository.updateInactivityThreshold).toHaveBeenCalledWith(
      expect.anything(),
      86400000,
      1,
    );
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: "settings",
        actionType: "settings.update",
        userId: 1,
      }),
    );
  });
});
