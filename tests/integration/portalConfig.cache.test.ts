import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PortalConfigResponse } from "../../src/modules/DTOs/portalConfig/PortalConfigResponse.dto.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";

vi.mock("../../src/modules/portalConfig/portalConfig.repository.ts", () => ({
  getSolicitationMode: vi.fn(),
}));

const repository = await import("../../src/modules/portalConfig/portalConfig.repository.ts");
const {
  getCachedPortalConfig,
  getCachedSolicitationMode,
  invalidatePortalAccessCache,
  invalidatePortalConfigCache,
} = await import("../../src/modules/portalConfig/portalConfig.cache.ts");

beforeEach(() => {
  vi.resetAllMocks();
  clearAllCaches();
});

describe("portal config cache", () => {
  it("serve o modo de abertura do cache e relê após invalidar o acesso", async () => {
    vi.mocked(repository.getSolicitationMode).mockResolvedValue("PUBLIC");

    await getCachedSolicitationMode();
    await getCachedSolicitationMode();
    expect(repository.getSolicitationMode).toHaveBeenCalledTimes(1);

    invalidatePortalAccessCache();
    await getCachedSolicitationMode();
    expect(repository.getSolicitationMode).toHaveBeenCalledTimes(2);
  });

  it("serve a projeção consolidada do cache e relê após invalidar a configuração", async () => {
    const config = { platformName: "NEO" } as unknown as PortalConfigResponse;
    const loader = vi.fn(async () => config);

    await getCachedPortalConfig(loader);
    await getCachedPortalConfig(loader);
    expect(loader).toHaveBeenCalledTimes(1);

    invalidatePortalConfigCache();
    await getCachedPortalConfig(loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("invalidar a projeção não descarta o modo de abertura", async () => {
    vi.mocked(repository.getSolicitationMode).mockResolvedValue("AUTHENTICATED");
    const loader = vi.fn(async () => ({ platformName: "NEO" }) as unknown as PortalConfigResponse);

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);
    invalidatePortalConfigCache();

    await getCachedSolicitationMode();
    await getCachedPortalConfig(loader);

    expect(repository.getSolicitationMode).toHaveBeenCalledTimes(1);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
