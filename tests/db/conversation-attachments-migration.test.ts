import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const MIGRATION = { name: "20261205150000_add_conversation_message_attachments.js" };

beforeEach(resetTestDb);
afterAll(closeTestDb);

it("reverte e reaplica a migration de anexos da Conversa", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    expect(await testDb.schema.hasColumn("attachments", "conversation_message_id")).toBe(false);
    expect(await testDb.schema.hasColumn("attachments", "removed_at")).toBe(false);

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    expect(await testDb.schema.hasColumn("attachments", "conversation_message_id")).toBe(true);
    expect(await testDb.schema.hasColumn("attachments", "removed_at")).toBe(true);
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});
