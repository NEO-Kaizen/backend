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
const MANIFEST = ".private-attachment-storage-rollback.json";

beforeEach(resetTestDb);
afterAll(async () => {
  await closeTestDb();
  await cleanupTestUploads();
});

it("move os anexos para o diretório privado e restaura o caminho original no rollback", async () => {
  let migrationIsDown = false;

  try {
    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    const { protocol } = await requestsService.registerRequest(makeRequestPayload(), []);
    const request = await testDb("requests").where({ protocol }).first("request_id");
    const basenameAttachmentId = randomUUID();
    const legacyPathAttachmentId = randomUUID();
    const absolutePathAttachmentId = randomUUID();
    const missingFileAttachmentId = randomUUID();
    const basename = "legado.pdf";
    const legacyPath = `/uploads/${protocol}/antigo.pdf`;
    const absolutePath = path.resolve(Config.UPLOAD_DIR, "importados", "absoluto.pdf");

    await testDb("attachments").insert([
      {
        attachment_id: basenameAttachmentId,
        request_id: request.request_id,
        file_name: basename,
        file_path: basename,
        content_type: "application/pdf",
        size_bytes: 12,
        uploaded_by: "maria@neo.com",
      },
      {
        attachment_id: legacyPathAttachmentId,
        request_id: request.request_id,
        file_name: "antigo.pdf",
        file_path: legacyPath,
        content_type: "application/pdf",
        size_bytes: 13,
        uploaded_by: "maria@neo.com",
      },
      {
        attachment_id: absolutePathAttachmentId,
        request_id: request.request_id,
        file_name: "absoluto.pdf",
        file_path: absolutePath,
        content_type: "application/pdf",
        size_bytes: 14,
        uploaded_by: "maria@neo.com",
      },
      {
        attachment_id: missingFileAttachmentId,
        request_id: request.request_id,
        file_name: "sumiu.pdf",
        file_path: "sumiu.pdf",
        content_type: "application/pdf",
        size_bytes: 15,
        uploaded_by: "maria@neo.com",
      },
    ]);

    await fs.mkdir(path.resolve(Config.UPLOAD_DIR, protocol), { recursive: true });
    await fs.mkdir(path.dirname(absolutePath), { recursive: true });
    await fs.writeFile(path.resolve(Config.UPLOAD_DIR, basename), "%PDF-1.4 legado");
    await fs.writeFile(path.resolve(Config.UPLOAD_DIR, protocol, "antigo.pdf"), "%PDF-1.4 antigo");
    await fs.writeFile(absolutePath, "%PDF-1.4 absoluto");

    await testDb.migrate.up(MIGRATION);
    migrationIsDown = false;

    const basenameMigrated = await testDb("attachments")
      .where({ attachment_id: basenameAttachmentId })
      .first("file_path");
    expect(basenameMigrated?.file_path).toBe(`${basenameAttachmentId}.pdf`);
    await expect(
      fs.readFile(path.join(Config.ATTACHMENT_DIR, basenameMigrated.file_path), "utf8"),
    ).resolves.toBe("%PDF-1.4 legado");
    await expect(fs.access(path.resolve(Config.UPLOAD_DIR, basename))).rejects.toThrow();

    const legacyPathMigrated = await testDb("attachments")
      .where({ attachment_id: legacyPathAttachmentId })
      .first("file_path");
    expect(legacyPathMigrated?.file_path).toBe(`${legacyPathAttachmentId}.pdf`);
    await expect(
      fs.readFile(path.join(Config.ATTACHMENT_DIR, legacyPathMigrated.file_path), "utf8"),
    ).resolves.toBe("%PDF-1.4 antigo");

    const absolutePathMigrated = await testDb("attachments")
      .where({ attachment_id: absolutePathAttachmentId })
      .first("file_path");
    expect(absolutePathMigrated?.file_path).toBe(`${absolutePathAttachmentId}.pdf`);
    await expect(
      fs.readFile(path.join(Config.ATTACHMENT_DIR, absolutePathMigrated.file_path), "utf8"),
    ).resolves.toBe("%PDF-1.4 absoluto");

    const missingFile = await testDb("attachments")
      .where({ attachment_id: missingFileAttachmentId })
      .first("file_path");
    expect(missingFile?.file_path).toBe(`${missingFileAttachmentId}.pdf`);

    await testDb.migrate.down(MIGRATION);
    migrationIsDown = true;

    const basenameRolledBack = await testDb("attachments")
      .where({ attachment_id: basenameAttachmentId })
      .first("file_path");
    expect(basenameRolledBack?.file_path).toBe(basename);
    await expect(fs.readFile(path.resolve(Config.UPLOAD_DIR, basename), "utf8")).resolves.toBe(
      "%PDF-1.4 legado",
    );

    const legacyPathRolledBack = await testDb("attachments")
      .where({ attachment_id: legacyPathAttachmentId })
      .first("file_path");
    expect(legacyPathRolledBack?.file_path).toBe(legacyPath);
    await expect(
      fs.readFile(path.resolve(Config.UPLOAD_DIR, protocol, "antigo.pdf"), "utf8"),
    ).resolves.toBe("%PDF-1.4 antigo");

    const absolutePathRolledBack = await testDb("attachments")
      .where({ attachment_id: absolutePathAttachmentId })
      .first("file_path");
    expect(absolutePathRolledBack?.file_path).toBe(absolutePath);
    await expect(fs.readFile(absolutePath, "utf8")).resolves.toBe("%PDF-1.4 absoluto");

    const missingFileRolledBack = await testDb("attachments")
      .where({ attachment_id: missingFileAttachmentId })
      .first("file_path");
    expect(missingFileRolledBack?.file_path).toBe("sumiu.pdf");

    await expect(fs.access(path.join(Config.ATTACHMENT_DIR, MANIFEST))).rejects.toThrow();
  } finally {
    if (migrationIsDown) await testDb.migrate.up(MIGRATION);
  }
});
