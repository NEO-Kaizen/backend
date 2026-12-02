import { describe, expect, it } from "vitest";
import path from "node:path";
import { crc32 } from "node:zlib";
import { buildZipArchive, toUniqueEntryNames } from "../../src/shared/storage/zipArchive.ts";
import { resolveStoredFilePath } from "../../src/shared/storage/fileStorage.ts";
import { buildContentDisposition } from "../../src/shared/utils/contentDisposition.ts";
import {
  buildAttachmentDownloadPath,
  buildAttachmentsArchivePath,
} from "../../src/shared/utils/attachmentUrls.ts";
import { isRequestOwner } from "../../src/shared/utils/requestOwnership.ts";

interface ParsedEntry {
  name: string;
  content: Buffer;
  crc: number;
  flags: number;
  method: number;
}

/** Leitor mínimo de ZIP (só STORE) guiado pelo diretório central. */
function readZip(archive: Buffer): ParsedEntry[] {
  const endOffset = archive.length - 22;
  expect(archive.readUInt32LE(endOffset)).toBe(0x06054b50);
  const count = archive.readUInt16LE(endOffset + 10);
  let cursor = archive.readUInt32LE(endOffset + 16);

  const entries: ParsedEntry[] = [];
  for (let i = 0; i < count; i++) {
    expect(archive.readUInt32LE(cursor)).toBe(0x02014b50);
    const flags = archive.readUInt16LE(cursor + 8);
    const method = archive.readUInt16LE(cursor + 10);
    const crc = archive.readUInt32LE(cursor + 16);
    const size = archive.readUInt32LE(cursor + 24);
    const nameLength = archive.readUInt16LE(cursor + 28);
    const localOffset = archive.readUInt32LE(cursor + 42);
    const name = archive.subarray(cursor + 46, cursor + 46 + nameLength).toString("utf8");

    expect(archive.readUInt32LE(localOffset)).toBe(0x04034b50);
    const localNameLength = archive.readUInt16LE(localOffset + 26);
    const dataStart = localOffset + 30 + localNameLength;
    entries.push({
      name,
      content: archive.subarray(dataStart, dataStart + size),
      crc,
      flags,
      method,
    });
    cursor += 46 + nameLength;
  }
  return entries;
}

describe("zipArchive.buildZipArchive", () => {
  it("gera um ZIP STORE legível, com CRC-32 e nomes UTF-8", () => {
    const archive = buildZipArchive([
      {
        name: "relatório.pdf",
        content: Buffer.from("%PDF-1.4 conteúdo"),
        modifiedAt: new Date("2026-09-01T10:10:10Z"),
      },
      { name: "planilha.xlsx", content: Buffer.alloc(0), modifiedAt: new Date("1970-01-01Z") },
    ]);

    const entries = readZip(archive);

    expect(entries.map((entry) => entry.name)).toEqual(["relatório.pdf", "planilha.xlsx"]);
    expect(entries[0]?.content.toString()).toBe("%PDF-1.4 conteúdo");
    expect(entries[0]?.crc).toBe(crc32(Buffer.from("%PDF-1.4 conteúdo")));
    expect(entries[0]?.method).toBe(0);
    expect((entries[0]?.flags ?? 0) & 0x0800).toBe(0x0800);
    expect(entries[1]?.content.length).toBe(0);
  });

  it("gera um ZIP vazio válido quando não há entradas", () => {
    expect(readZip(buildZipArchive([]))).toEqual([]);
  });
});

describe("zipArchive.toUniqueEntryNames", () => {
  it("desambigua nomes repetidos sem diferenciar caixa", () => {
    expect(toUniqueEntryNames(["a.pdf", "A.pdf", "a.pdf", "b"])).toEqual([
      "a.pdf",
      "A (2).pdf",
      "a (3).pdf",
      "b",
    ]);
  });

  it("remove separadores de caminho e caracteres de controle", () => {
    expect(toUniqueEntryNames(["../../etc/passwd", "a\\b:c\u0000.pdf", "   "])).toEqual([
      ".._.._etc_passwd",
      "a_b_c_.pdf",
      "anexo",
    ]);
  });
});

describe("contentDisposition.buildContentDisposition", () => {
  it("emite fallback ASCII e filename* UTF-8", () => {
    expect(buildContentDisposition("attachment", "relatório final.pdf")).toBe(
      "attachment; filename=\"relatorio final.pdf\"; filename*=UTF-8''relat%C3%B3rio%20final.pdf",
    );
  });

  it("neutraliza aspas e quebras de linha no nome", () => {
    const header = buildContentDisposition("inline", 'a"b\r\nc.png');
    expect(header).toMatch(/^inline; filename="a_b__c\.png"; filename\*=UTF-8''/);
    expect(header).not.toMatch(/[\r\n]/);
  });
});

describe("fileStorage.resolveStoredFilePath", () => {
  const base = path.resolve("/srv/uploads");

  it("resolve a chave atual e o formato legado dentro do diretório", () => {
    expect(resolveStoredFilePath("abc.pdf", base)).toBe(path.join(base, "abc.pdf"));
    expect(resolveStoredFilePath("/uploads/MAAT-1/fluxo.pdf", base)).toBe(
      path.join(base, "MAAT-1", "fluxo.pdf"),
    );
  });

  it("recusa chaves que escapam do diretório", () => {
    expect(resolveStoredFilePath("../segredo.txt", base)).toBeNull();
    expect(resolveStoredFilePath("/etc/passwd", base)).toBeNull();
    expect(resolveStoredFilePath("", base)).toBeNull();
  });
});

describe("attachmentUrls", () => {
  it("monta os caminhos relativos das rotas de download", () => {
    expect(buildAttachmentDownloadPath("MAAT-ABCD-EFGH", "id-1")).toBe(
      "/requests/MAAT-ABCD-EFGH/attachments/id-1",
    );
    expect(buildAttachmentsArchivePath("MAAT-ABCD-EFGH")).toBe(
      "/requests/MAAT-ABCD-EFGH/attachments/archive",
    );
  });
});

describe("requestOwnership.isRequestOwner", () => {
  it("usa o vínculo direto quando existe e o e-mail como fallback", () => {
    const user = { id: "7", email: "Maria@NEO.com" };
    expect(isRequestOwner({ requester_user_id: 7, requester_email: "x@neo.com" }, user)).toBe(true);
    expect(isRequestOwner({ requester_user_id: 8, requester_email: "maria@neo.com" }, user)).toBe(
      false,
    );
    expect(
      isRequestOwner({ requester_user_id: null, requester_email: "maria@neo.com" }, user),
    ).toBe(true);
  });
});
