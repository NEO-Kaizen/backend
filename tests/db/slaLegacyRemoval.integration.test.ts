import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

const migracao = (await import(
  new URL("../../migrations/20261218180000_drop_legacy_sla_evaluation_tables.js", import.meta.url)
    .href
)) as { up: (db: unknown) => Promise<void>; down: (db: unknown) => Promise<void> };
const legadas = [
  "sla_evaluations",
  "sla_evaluation_dispatch",
  "sla_evaluation_work",
  "sla_evaluation_receipts",
] as const;

beforeAll(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

it("remove as estruturas legadas e a reversão as recria", async () => {
  for (const tabela of legadas) expect(await testDb.schema.hasTable(tabela)).toBe(false);

  await migracao.down(testDb);
  for (const tabela of legadas) expect(await testDb.schema.hasTable(tabela)).toBe(true);

  await migracao.up(testDb);
  for (const tabela of legadas) expect(await testDb.schema.hasTable(tabela)).toBe(false);
});
