import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PortalConfigResponse } from "../../src/modules/DTOs/portalConfig/PortalConfigResponse.dto.ts";
import type { SystemSettingsRow } from "../../src/shared/types/systemSettings.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { fakeDbState, resetFakeDb } from "../helpers/fakeDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({
  recordAudit: vi.fn(),
}));

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
  lockSettings: vi.fn(),
  getSettingsRow: vi.fn(),
  updateSettingsAccess: vi.fn(),
  updateSettingsIdentity: vi.fn(),
}));

const repository = await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const portalService = await import("../../src/modules/portalConfig/portalConfig.service.ts");
const { getCachedPortalConfig, getCachedSolicitationMode } =
  await import("../../src/modules/portalConfig/portalConfig.cache.ts");

function settingsRow(overrides: Partial<SystemSettingsRow> = {}): SystemSettingsRow {
  return {
    settings_id: 1,
    platform_name: "NEO",
    solicitation_mode: "PUBLIC",
    protocol_mask: "MAAT-XXXX-XXXX",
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
    updated_by: null,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: null,
    ...overrides,
  };
}

function arrangeWrite(): void {
  vi.mocked(repository.lockSettings).mockResolvedValue(undefined);
  vi.mocked(repository.getSettingsRow).mockResolvedValue(settingsRow());
  vi.mocked(repository.updateSettingsAccess).mockResolvedValue(undefined);
  vi.mocked(repository.updateSettingsIdentity).mockResolvedValue(undefined);
}

function configLoader() {
  return vi.fn(async () => ({ platformName: "NEO" }) as unknown as PortalConfigResponse);
}

beforeEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
  clearAllCaches();
});

describe("portal config service cache invalidation", () => {
  it("PATCH de acesso invalida o modo e a projeção depois do commit", async () => {
    arrangeWrite();
    vi.mocked(repository.getSolicitationMode).mockResolvedValue("PUBLIC");
    const loader = configLoader();

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    await portalService.updateAccess("AUTHENTICATED", 1);

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    expect(repository.getSolicitationMode).toHaveBeenCalledTimes(2);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(fakeDbState.commits).toBe(1);
  });

  it("PATCH de identidade invalida só a projeção e preserva o modo", async () => {
    arrangeWrite();
    vi.mocked(repository.getSolicitationMode).mockResolvedValue("AUTHENTICATED");
    const loader = configLoader();

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    await portalService.updateIdentity({ platformName: "NEO Nova" }, 1);

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    expect(repository.getSolicitationMode).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(fakeDbState.commits).toBe(1);
  });

  it("não invalida quando a transação falha antes do commit", async () => {
    arrangeWrite();
    vi.mocked(repository.getSolicitationMode).mockResolvedValue("PUBLIC");
    vi.mocked(repository.updateSettingsAccess).mockRejectedValue(new Error("falha no banco"));
    const loader = configLoader();

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    await expect(portalService.updateAccess("AUTHENTICATED", 1)).rejects.toThrow("falha no banco");

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    expect(repository.getSolicitationMode).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(fakeDbState.rollbacks).toBe(1);
  });
});
