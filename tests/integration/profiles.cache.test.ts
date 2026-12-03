import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProfileWithUserCountRow } from "../../src/shared/types/profile.ts";
import { makeAuthState } from "../helpers/factories.ts";
import { fakeDbState, resetFakeDb } from "../helpers/fakeDb.ts";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import {
  getCachedAuthState,
  getCachedProfilePermissions,
} from "../../src/modules/auth/auth.cache.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { createFakeDb } = await import("../helpers/fakeDb.ts");
  return { default: createFakeDb() };
});

vi.mock("../../src/modules/profiles/profiles.audit.ts", () => ({
  recordProfileAudit: vi.fn(),
}));

vi.mock("../../src/modules/profiles/profiles.repository.ts", () => ({
  findProfileById: vi.fn(),
  listPermissionsByProfileIds: vi.fn(),
  findActiveProfileByName: vi.fn(),
  updateProfileFields: vi.fn(),
  isActorRoot: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.repository.ts", () => ({
  getAuthState: vi.fn(),
  listProfilePermissions: vi.fn(),
}));

const repository = await import("../../src/modules/profiles/profiles.repository.ts");
const authRepository = await import("../../src/modules/auth/auth.repository.ts");
const profilesService = await import("../../src/modules/profiles/profiles.service.ts");

function profileRow(overrides: Partial<ProfileWithUserCountRow> = {}): ProfileWithUserCountRow {
  return {
    profile_id: 2,
    name: "Analista",
    description: null,
    is_active: true,
    is_root: false,
    is_assignable_triage: false,
    is_assignable_mapping: false,
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    updated_at: new Date("2026-01-01T00:00:00.000Z"),
    user_count: 0,
    ...overrides,
  };
}

const actor = { userId: 1, permissions: [] };

function arrangeWarmCache(): void {
  vi.mocked(authRepository.getAuthState).mockResolvedValue(makeAuthState());
  vi.mocked(authRepository.listProfilePermissions).mockResolvedValue([
    { permission_key: "request:track", custody: "own" },
  ]);
}

beforeEach(() => {
  vi.resetAllMocks();
  resetFakeDb();
  clearAllCaches();
});

describe("profiles service cache invalidation", () => {
  it("edição de Perfil invalida as Permissões do Perfil e o estado de auth", async () => {
    const row = profileRow();
    vi.mocked(repository.findProfileById).mockResolvedValue(row);
    vi.mocked(repository.listPermissionsByProfileIds).mockResolvedValue([
      {
        profile_id: 2,
        permission_key: "request:track",
        custody: "own",
      },
    ]);
    vi.mocked(repository.updateProfileFields).mockResolvedValue(undefined);
    arrangeWarmCache();

    await getCachedAuthState(1);
    await getCachedProfilePermissions(2);

    await profilesService.updateProfile("2", { description: "Nova descrição" }, actor, undefined);

    await getCachedAuthState(1);
    await getCachedProfilePermissions(2);

    expect(authRepository.getAuthState).toHaveBeenCalledTimes(2);
    expect(authRepository.listProfilePermissions).toHaveBeenCalledTimes(2);
    expect(fakeDbState.commits).toBe(1);
  });

  it("mudança de status do Perfil invalida as mesmas chaves", async () => {
    vi.mocked(repository.findProfileById).mockResolvedValue(profileRow({ is_active: false }));
    vi.mocked(repository.findActiveProfileByName).mockResolvedValue(undefined);
    vi.mocked(repository.listPermissionsByProfileIds).mockResolvedValue([
      {
        profile_id: 2,
        permission_key: "request:track",
        custody: "own",
      },
    ]);
    vi.mocked(repository.updateProfileFields).mockResolvedValue(undefined);
    arrangeWarmCache();

    await getCachedAuthState(1);
    await getCachedProfilePermissions(2);

    await profilesService.changeProfileStatus("2", { isActive: true }, actor, undefined);

    await getCachedAuthState(1);
    await getCachedProfilePermissions(2);

    expect(authRepository.getAuthState).toHaveBeenCalledTimes(2);
    expect(authRepository.listProfilePermissions).toHaveBeenCalledTimes(2);
    expect(fakeDbState.commits).toBe(1);
  });
});
