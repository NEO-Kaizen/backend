import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { applyBaseProfiles } from "../../src/bootstrap/baseProfiles.ts";
import { BASE_PROFILES, type BaseProfile } from "../../src/shared/catalog/baseProfiles.ts";
import { comparePassword } from "../../src/shared/utils/passwordHandler.ts";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { ensureAdminRootAccount } = await import("../../src/bootstrap/adminRootAccount.ts");

interface ProfileRow {
  profile_id: number;
  name: string;
  is_active: boolean;
  is_root: boolean;
  is_assignable_triage: boolean;
  is_assignable_mapping: boolean;
}

interface GrantRow {
  permission_key: string;
  custody: string;
}

interface RootAccountRow {
  user_id: number;
  email: string;
  full_name: string;
  must_change_password: boolean;
  password_hash: string;
}

beforeEach(resetTestDb);

afterAll(closeTestDb);

async function baseProfileId(baseProfile: BaseProfile): Promise<number> {
  const row = (
    baseProfile.isRoot
      ? await testDb("profiles").where({ is_root: true }).first("profile_id")
      : await testDb("profiles")
          .whereRaw("lower(name) = lower(?)", [baseProfile.profileName])
          .where({ is_root: false })
          .first("profile_id")
  ) as { profile_id: number } | undefined;

  if (!row) {
    throw new Error(`Perfil base ausente: ${baseProfile.profileName}`);
  }

  return row.profile_id;
}

async function expectMatrixApplied(): Promise<void> {
  for (const baseProfile of BASE_PROFILES) {
    const profileId = await baseProfileId(baseProfile);
    const profile = (await testDb("profiles")
      .where({ profile_id: profileId })
      .first("is_active", "is_assignable_triage", "is_assignable_mapping")) as Pick<
      ProfileRow,
      "is_active" | "is_assignable_triage" | "is_assignable_mapping"
    >;

    expect(profile.is_assignable_triage).toBe(baseProfile.isAssignableTriage);
    expect(profile.is_assignable_mapping).toBe(baseProfile.isAssignableMapping);

    const grants = (await testDb("profile_permissions")
      .where({ profile_id: profileId })
      .select("permission_key", "custody")) as GrantRow[];

    const persisted = new Map(grants.map((grant) => [grant.permission_key, grant.custody]));

    for (const permission of baseProfile.permissions) {
      expect(persisted.get(permission.key)).toBe(permission.custody);
    }
  }

  await expect(testDb("profiles").where({ is_root: true })).resolves.toHaveLength(1);
}

async function rootAccount(): Promise<RootAccountRow | undefined> {
  return (await testDb("users as u")
    .join("profiles as p", "p.profile_id", "u.profile_id")
    .where("p.is_root", true)
    .first("u.user_id", "u.email", "u.full_name", "u.must_change_password", "u.password_hash")) as
    RootAccountRow | undefined;
}

describe("matriz de perfis base (migration)", () => {
  it("deixa os cinco perfis com a matriz de referência", async () => {
    await expectMatrixApplied();
  });

  it("restaura a matriz quando o banco perde as concessões", async () => {
    const profileIds = await Promise.all(BASE_PROFILES.map(baseProfileId));

    await testDb("profile_permissions").whereIn("profile_id", profileIds).del();

    await applyBaseProfiles(testDb);

    await expectMatrixApplied();
  });

  it("é idempotente", async () => {
    const before = await testDb("profile_permissions").count<{ count: string }[]>("*");

    await applyBaseProfiles(testDb);
    await applyBaseProfiles(testDb);

    const after = await testDb("profile_permissions").count<{ count: string }[]>("*");

    expect(after[0]?.count).toBe(before[0]?.count);
  });

  it("não reativa um perfil base desativado", async () => {
    const solicitante = BASE_PROFILES.find((profile) => !profile.isRoot);

    if (!solicitante) throw new Error("Perfil base não-root ausente");

    const profileId = await baseProfileId(solicitante);

    await testDb("profiles").where({ profile_id: profileId }).update({ is_active: false });
    await applyBaseProfiles(testDb);

    const profile = (await testDb("profiles")
      .where({ profile_id: profileId })
      .first("is_active")) as Pick<ProfileRow, "is_active">;

    expect(profile.is_active).toBe(false);
  });

  it("não sobrescreve o nome do Admin Root", async () => {
    const root = (await testDb("profiles").where({ is_root: true }).first("profile_id", "name")) as
      Pick<ProfileRow, "profile_id" | "name"> | undefined;

    if (!root) throw new Error("Admin Root ausente");

    try {
      await testDb("profiles").where({ profile_id: root.profile_id }).update({ name: "Dono" });
      await applyBaseProfiles(testDb);

      const renamed = (await testDb("profiles")
        .where({ profile_id: root.profile_id })
        .first("name")) as Pick<ProfileRow, "name">;

      expect(renamed.name).toBe("Dono");
    } finally {
      await testDb("profiles").where({ profile_id: root.profile_id }).update({ name: root.name });
    }
  });

  it("falha alto quando um perfil ativo já usa o nome do Admin Root", async () => {
    const root = (await testDb("profiles").where({ is_root: true }).first("profile_id")) as
      Pick<ProfileRow, "profile_id"> | undefined;

    if (!root) throw new Error("Admin Root ausente");

    try {
      await testDb("profile_permissions").where({ profile_id: root.profile_id }).del();
      await testDb("profiles").where({ profile_id: root.profile_id }).del();
      await testDb("profiles").insert({ name: "Admin Root", is_root: false });

      await expect(applyBaseProfiles(testDb)).rejects.toThrow(/já existe um perfil ativo/);
    } finally {
      await testDb("profiles").where({ name: "Admin Root", is_root: false }).del();
      await applyBaseProfiles(testDb);
    }
  });
});

describe("bootstrap da conta Admin Root", () => {
  it("não cria conta sem credenciais", async () => {
    await ensureAdminRootAccount({});

    await expect(rootAccount()).resolves.toBeUndefined();
  });

  it("cria a conta única com troca de senha obrigatória", async () => {
    await ensureAdminRootAccount({
      email: " ROOT@NEO.COM ",
      password: "SenhaRoot@123",
      name: "Root de Teste",
    });

    const account = await rootAccount();

    if (!account) throw new Error("Conta Admin Root não foi criada");

    expect(account).toMatchObject({
      email: "root@neo.com",
      full_name: "Root de Teste",
      must_change_password: true,
    });
    await expect(comparePassword("SenhaRoot@123", account.password_hash)).resolves.toBe(true);
  });

  it("é idempotente", async () => {
    await ensureAdminRootAccount({ email: "root@neo.com", password: "SenhaRoot@123" });
    await ensureAdminRootAccount({ email: "root@neo.com", password: "SenhaRoot@123" });

    const count = await testDb("users as u")
      .join("profiles as p", "p.profile_id", "u.profile_id")
      .where("p.is_root", true)
      .count<{ count: string }[]>("*");

    expect(Number(count[0]?.count)).toBe(1);
  });

  it("não promove um e-mail que já pertence a outra conta", async () => {
    await insertUser({ email: "root@neo.com", profileName: "Administrador" });

    await ensureAdminRootAccount({ email: "root@neo.com", password: "SenhaRoot@123" });

    await expect(rootAccount()).resolves.toBeUndefined();
  });
});
