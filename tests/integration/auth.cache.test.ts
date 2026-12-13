import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAuthState, PROFILE_IDS } from "../helpers/factories.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listProfilePermissions: vi.fn(),
  listUserPermissions: vi.fn(),
}));

const repository = await import("../../src/modules/auth/auth.repository.ts");
const {
  getCachedAuthState,
  getCachedProfilePermissions,
  invalidateAllAuthStates,
  invalidateAuthState,
  invalidateProfilePermissions,
} = await import("../../src/modules/auth/auth.cache.ts");

beforeEach(() => {
  vi.resetAllMocks();
  clearAllCaches();
});

describe("auth cache", () => {
  it("serve o estado de autenticação do cache e relê após invalidar", async () => {
    vi.mocked(repository.getAuthState).mockResolvedValue(makeAuthState());

    await getCachedAuthState(7);
    await getCachedAuthState(7);
    expect(repository.getAuthState).toHaveBeenCalledTimes(1);

    invalidateAuthState(7);
    await getCachedAuthState(7);
    expect(repository.getAuthState).toHaveBeenCalledTimes(2);
  });

  it("não transforma conta inexistente em hit do cache", async () => {
    vi.mocked(repository.getAuthState)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce(makeAuthState());

    await expect(getCachedAuthState(99)).resolves.toBeUndefined();
    await expect(getCachedAuthState(99)).resolves.toMatchObject({
      full_name: "Usuário de Teste",
    });
    expect(repository.getAuthState).toHaveBeenCalledTimes(2);
  });

  it("cacheia as Permissões por Perfil, não por usuário", async () => {
    vi.mocked(repository.listProfilePermissions).mockResolvedValue([
      { permission_key: "queue:read", custody: "assigned" },
    ]);

    await getCachedProfilePermissions(PROFILE_IDS.Analista as number);
    await getCachedProfilePermissions(PROFILE_IDS.Analista as number);

    expect(repository.listProfilePermissions).toHaveBeenCalledTimes(1);
    expect(repository.listProfilePermissions).toHaveBeenCalledWith(PROFILE_IDS.Analista);
    expect(repository.listUserPermissions).not.toHaveBeenCalled();
  });

  it("invalida as Permissões de um Perfil sem afetar os demais", async () => {
    vi.mocked(repository.listProfilePermissions).mockResolvedValue([
      { permission_key: "queue:read", custody: "assigned" },
    ]);

    await getCachedProfilePermissions(2);
    await getCachedProfilePermissions(3);
    invalidateProfilePermissions(2);

    await getCachedProfilePermissions(2);
    await getCachedProfilePermissions(3);

    expect(repository.listProfilePermissions).toHaveBeenCalledTimes(3);
  });

  it("invalidateAllAuthStates limpa somente o prefixo de usuário", async () => {
    vi.mocked(repository.getAuthState).mockResolvedValue(makeAuthState());
    vi.mocked(repository.listProfilePermissions).mockResolvedValue([
      { permission_key: "queue:read", custody: "assigned" },
    ]);

    await getCachedAuthState(1);
    await getCachedAuthState(2);
    await getCachedProfilePermissions(2);

    invalidateAllAuthStates();

    await getCachedAuthState(1);
    await getCachedProfilePermissions(2);

    expect(repository.getAuthState).toHaveBeenCalledTimes(3);
    expect(repository.listProfilePermissions).toHaveBeenCalledTimes(1);
  });
});
