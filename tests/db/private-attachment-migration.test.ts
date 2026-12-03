import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import Config from "../../src/configs.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import { cleanupTestUploads } from "../helpers/http.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const requestsService = await import("../../src/modules/requests/requests.service.ts");

const MIGRATION = { name: "20261203120000_private_attachment_storage.js" };

beforeEach(resetTestDb);
afterAll(async () => {
  await closeTestDb();
  await cleanupTestUploads();
});

it("move o anexo existente para o diretório privado e devolve no rollback", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    const { protocol } = await requestsService.registerRequest(makeRequestPayload(), []);
    const request = await testDb("requests").where({ protocol }).first("request_id");
    const attachmentId = randomUUID();
    const legacyPathAttachmentId = randomUUID();
    const missingFileAttachmentId = randomUUID();
    const legacyKey = "legado.pdf";
    const legacyPathKey = `/uploads/${protocol}/antigo.pdf`;

    await testDb("attachments").insert([
      {
        attachment_id: attachmentId,
        request_id: request.request_id,
        file_name: legacyKey,
        file_path: legacyKey,
        content_type: "application/pdf",
        size_bytes: 12,
        uploaded_by: "maria@neo.com",
      },
      {
        attachment_id: legacyPathAttachmentId,
        request_id: request.request_id,
        file_name: "antigo.pdf",
        file_path: legacyPathKey,
        content_type: "application/pdf",
        size_bytes: 13,
        uploaded_by: "maria@neo.com",
      },
      {
        attachment_id: missingFileAttachmentId,
        request_id: request.request_id,
        file_name: "sumiu.pdf",
        file_path: "sumiu.pdf",
        content_type: "application/pdf",
        size_bytes: 14,
        uploaded_by: "maria@neo.com",
      },
    ]);

    await fs.mkdir(path.resolve(Config.UPLOAD_DIR, protocol), { recursive: true });
    await fs.writeFile(path.join(Config.UPLOAD_DIR, legacyKey), "%PDF-1.4 legado");
    await fs.writeFile(path.join(Config.UPLOAD_DIR, protocol, "antigo.pdf"), "%PDF-1.4 antigo");

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    const migrated = await testDb("attachments")
      .where({ attachment_id: attachmentId })
      .first("file_path");
    expect(migrated?.file_path).toBe(`${attachmentId}.pdf`);
    await expect(
      fs.readFile(path.join(Config.ATTACHMENT_DIR, migrated.file_path), "utf8"),
    ).resolves.toBe("%PDF-1.4 legado");
    await expect(fs.access(path.join(Config.UPLOAD_DIR, legacyKey))).rejects.toThrow();

    const legacyPathMigrated = await testDb("attachments")
      .where({ attachment_id: legacyPathAttachmentId })
      .first("file_path");
    expect(legacyPathMigrated?.file_path).toBe(`${legacyPathAttachmentId}.pdf`);
    await expect(
      fs.readFile(path.join(Config.ATTACHMENT_DIR, legacyPathMigrated.file_path), "utf8"),
    ).resolves.toBe("%PDF-1.4 antigo");

    const missingFile = await testDb("attachments")
      .where({ attachment_id: missingFileAttachmentId })
      .first("file_path");
    expect(missingFile?.file_path).toBe(`${missingFileAttachmentId}.pdf`);

    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    const rolledBack = await testDb("attachments")
      .where({ attachment_id: attachmentId })
      .first("file_path");
    const rolledBackKey = `${attachmentId}.pdf`;
    expect(rolledBack?.file_path).toBe(rolledBackKey);
    await expect(fs.readFile(path.join(Config.UPLOAD_DIR, rolledBackKey), "utf8")).resolves.toBe(
      "%PDF-1.4 legado",
    );
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});
