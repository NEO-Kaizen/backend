import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SystemSettingsRow } from "../../src/shared/types/systemSettings.ts";
import type { PortalStatusPatch, StatusRow } from "../../src/shared/types/portalConfig.ts";
import { CORE_STATUS_IDS } from "../../src/shared/types/portalConfig.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { fakeDbState, resetFakeDb } from "../helpers/fakeDb.ts";
import { makePortalConfig } from "../helpers/factories.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/shared/audit/auditLogger.ts", () => ({
  recordAudit: vi.fn(),
}));

vi.mock("../../src/modules/duplicates/duplicates.republish.ts", () => ({
  republishAffectedProjections: vi.fn(),
}));

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
  lockSettings: vi.fn(),
  lockTheme: vi.fn(),
  getSettingsRow: vi.fn(),
  getThemeRow: vi.fn(),
  listCategories: vi.fn(),
  listStatuses: vi.fn(),
  listCriteria: vi.fn(),
  updateSettingsAccess: vi.fn(),
  updateInactivityThreshold: vi.fn(),
  updateSettingsIdentity: vi.fn(),
  updateTheme: vi.fn(),
  updateAssets: vi.fn(),
  upsertCategories: vi.fn(),
  upsertStatuses: vi.fn(),
  updateCriteriaWeights: vi.fn(),
}));

const repository = await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const auditLogger = await import("../../src/shared/audit/auditLogger.ts");
const portalService = await import("../../src/modules/portalConfig/portalConfig.service.ts");
const { getCachedPortalConfig, getCachedSolicitationMode } =
  await import("../../src/modules/portalConfig/portalConfig.cache.ts");

function settingsRow(overrides: Partial<SystemSettingsRow> = {}): SystemSettingsRow {
  return {
    settings_id: 1,
    platform_name: "NEO",
    solicitation_mode: "PUBLIC",
    protocol_mask: "MAAT-XXXX-XXXX",
    duplicate_detection_enabled: true,
    duplicate_completed_window_months: 12,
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
    ...overrides,
  };
}

function arrangeWrite(): void {
  vi.mocked(repository.lockSettings).mockResolvedValue(undefined);
  vi.mocked(repository.lockTheme).mockResolvedValue(undefined);
  vi.mocked(repository.getSettingsRow).mockResolvedValue(settingsRow());
  vi.mocked(repository.getThemeRow).mockResolvedValue(undefined);
  vi.mocked(repository.listCategories).mockResolvedValue([]);
  vi.mocked(repository.listStatuses).mockResolvedValue([]);
  vi.mocked(repository.listCriteria).mockResolvedValue([]);
  vi.mocked(repository.updateSettingsAccess).mockResolvedValue(undefined);
  vi.mocked(repository.updateInactivityThreshold).mockResolvedValue(undefined);
  vi.mocked(repository.updateSettingsIdentity).mockResolvedValue(undefined);
  vi.mocked(repository.updateTheme).mockResolvedValue(undefined);
  vi.mocked(repository.updateAssets).mockResolvedValue(undefined);
  vi.mocked(repository.upsertCategories).mockResolvedValue(undefined);
  vi.mocked(repository.upsertStatuses).mockResolvedValue(undefined);
  vi.mocked(repository.updateCriteriaWeights).mockResolvedValue(undefined);
}

function configLoader() {
  return vi.fn(async () => makePortalConfig());
}

const CORE_STATUS_FIXTURES: StatusRow[] = CORE_STATUS_IDS.map((statusId, index) => ({
  status_id: statusId,
  name: `Status core ${statusId}`,
  is_public: true,
  is_core: true,
  is_restricted: false,
  is_terminal: false,
  is_paused: false,
  triage_mode: "none",
  mapping_mode: "none",
  tone: "info",
  order_number: index + 1,
  is_active: true,
  is_duplicate_corpus_eligible: true,
}));

function toStatusPatch(row: StatusRow): PortalStatusPatch {
  return {
    id: row.status_id,
    name: row.name,
    isCore: row.is_core,
    isPublic: row.is_public,
    isTerminal: row.is_terminal,
    triageMode: row.triage_mode,
    mappingMode: row.mapping_mode,
    isRestricted: row.is_restricted,
    tone: row.tone,
    isActive: row.is_active,
    isDuplicateCorpusEligible: row.is_duplicate_corpus_eligible,
  };
}

interface PortalSectionWrite {
  name: string;
  arrange: () => void;
  run: () => Promise<unknown>;
}

/** As demais seções compartilham `runPortalWrite`; acesso e identidade têm casos próprios. */
const PORTAL_SECTION_WRITES: PortalSectionWrite[] = [
  {
    name: "updateTheme",
    arrange: () => undefined,
    run: () => portalService.updateTheme({ theme: makePortalConfig().theme }, 1),
  },
  {
    name: "updateAssetsUrl",
    arrange: () => undefined,
    run: () => portalService.updateAssetsUrl({}, 1),
  },
  {
    name: "updateCategories",
    arrange: () => undefined,
    run: () => portalService.updateCategories(makePortalConfig().categories, 1),
  },
  {
    name: "updateStatuses",
    arrange: () => {
      vi.mocked(repository.listStatuses).mockResolvedValue(CORE_STATUS_FIXTURES);
    },
    run: () => portalService.updateStatuses(CORE_STATUS_FIXTURES.map(toStatusPatch), 1),
  },
  {
    name: "updateCriteriaWeights",
    arrange: () => undefined,
    run: () => portalService.updateCriteriaWeights(makePortalConfig().prioritizationWeights, 1),
  },
];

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

  it("audita a alteração do limite de inatividade como settings.update", async () => {
    arrangeWrite();

    await expect(portalService.updateDashboardInactivityThreshold(86400000, 7)).resolves.toEqual({
      inactivityThresholdMs: 86400000,
    });

    expect(repository.updateInactivityThreshold).toHaveBeenCalledWith(
      expect.anything(),
      86400000,
      7,
    );
    expect(auditLogger.recordAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        entityType: "settings",
        entityId: "settings",
        actionType: "settings.update",
        userId: 7,
        previousValue: '{"inactivityThresholdMs":432000000}',
        newValue: '{"inactivityThresholdMs":86400000}',
      }),
    );
  });

  it.each(PORTAL_SECTION_WRITES)(
    "$name invalida a projeção e preserva o modo depois do commit",
    async ({ arrange, run }) => {
      arrangeWrite();
      arrange();
      vi.mocked(repository.getSolicitationMode).mockResolvedValue("PUBLIC");
      const loader = configLoader();

      await getCachedSolicitationMode();
      await getCachedPortalConfig(loader);

      await run();

      await getCachedSolicitationMode();
      await getCachedPortalConfig(loader);

      expect(repository.getSolicitationMode).toHaveBeenCalledTimes(1);
      expect(loader).toHaveBeenCalledTimes(2);
      expect(fakeDbState.commits).toBe(1);
    },
  );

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
