import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const MIGRATION = { name: "20261216120000_backfill_sla_policy_permissions.js" };
const MIGRATION_URL = new URL(`../../migrations/${MIGRATION.name}`, import.meta.url).href;
const SLA_KEYS = ["sla_policy:read", "sla_policy:manage"];

type ProfileRow = {
  profile_id: number;
  name: string;
  is_root: boolean;
};

type GrantRow = {
  permission_key: string;
  custody: string;
};

async function profileByName(name: string): Promise<ProfileRow> {
  const profile = await testDb("profiles")
    .where("is_root", false)
    .whereRaw("lower(name) = lower(?)", [name])
    .first<ProfileRow>("profile_id", "name", "is_root");
  if (!profile) throw new Error(`Perfil não encontrado: ${name}`);
  return profile;
}

async function rootProfile(): Promise<ProfileRow> {
  const profile = await testDb("profiles")
    .where("is_root", true)
    .first<ProfileRow>("profile_id", "name", "is_root");
  if (!profile) throw new Error("Perfil Admin Root não encontrado.");
  return profile;
}

async function slaGrants(profileId: number): Promise<GrantRow[]> {
  return testDb("profile_permissions")
    .where({ profile_id: profileId })
    .whereIn("permission_key", SLA_KEYS)
    .orderBy("permission_key")
    .select<GrantRow[]>("permission_key", "custody");
}

beforeEach(resetTestDb);
afterAll(closeTestDb);

it("faz backfill da matriz de SLA nos perfis base de forma idempotente", async () => {
  await testDb.migrate.down(MIGRATION);

  const admin = await profileByName("administrador");
  const viewer = await profileByName("visualizador");
  const analyst = await profileByName("analista");
  const requester = await profileByName("solicitante");
  const root = await rootProfile();

  const [custom] = (await testDb("profiles")
    .insert({ name: "Perfil customizado SLA" })
    .returning("profile_id")) as Array<{ profile_id: number }>;
  if (!custom) throw new Error("Perfil customizado não criado.");

  try {
    await testDb("profile_permissions").insert([
      {
        profile_id: custom.profile_id,
        permission_key: "sla_policy:read",
        custody: "global",
      },
      {
        profile_id: admin.profile_id,
        permission_key: "sla_policy:read",
        custody: "global",
      },
    ]);

    await testDb.migrate.up(MIGRATION);

    // Reexecuta o up diretamente para garantir que o upsert é idempotente.
    const migration = (await import(MIGRATION_URL)) as {
      up: (knex: typeof testDb) => Promise<void>;
    };
    await migration.up(testDb);

    expect(await slaGrants(admin.profile_id)).toEqual([
      { permission_key: "sla_policy:manage", custody: "global" },
      { permission_key: "sla_policy:read", custody: "global" },
    ]);
    expect(await slaGrants(root.profile_id)).toEqual([
      { permission_key: "sla_policy:manage", custody: "global" },
      { permission_key: "sla_policy:read", custody: "global" },
    ]);
    expect(await slaGrants(viewer.profile_id)).toEqual([
      { permission_key: "sla_policy:read", custody: "global" },
    ]);
    expect(await slaGrants(analyst.profile_id)).toEqual([]);
    expect(await slaGrants(requester.profile_id)).toEqual([]);
    expect(await slaGrants(custom.profile_id)).toEqual([
      { permission_key: "sla_policy:read", custody: "global" },
    ]);
  } finally {
    await testDb("profile_permissions").where({ profile_id: custom.profile_id }).del();
    await testDb("profiles").where({ profile_id: custom.profile_id }).del();
  }
});

it("remove as concessões de SLA no rollback", async () => {
  const totalBefore = await testDb("profile_permissions")
    .whereIn("permission_key", SLA_KEYS)
    .count<{ count: string }[]>("* as count");
  expect(Number(totalBefore[0]?.count ?? 0)).toBeGreaterThan(0);

  await testDb.migrate.down(MIGRATION);

  const rows = await testDb("profile_permissions").whereIn("permission_key", SLA_KEYS);

  expect(rows).toEqual([]);
});
