import { crc32 } from "node:zlib";

/**
 * Gerador mínimo de arquivo ZIP (PKWARE APPNOTE 6.3) usando só a stdlib.
 *
 * Por que não comprimir: os Anexos aceitos (PDF, DOCX, XLSX, PNG e JPG) já são
 * formatos comprimidos — DOCX/XLSX são, eles próprios, ZIPs. Deflate gastaria
 * CPU no caminho da requisição para ganho desprezível, então as entradas usam
 * o método STORE (0). Por que não um pacote: o formato STORE é pequeno, estável
 * e testável; uma dependência nova não se justifica (CODING_STANDARDS §11).
 *
 * Limites: sem ZIP64 — o total e cada entrada precisam caber em 4 GiB e o
 * arquivo em 65 535 entradas. Os Anexos (máx. 10 MB cada) ficam muito abaixo.
 */

export interface ZipEntry {
  /** Nome da entrada dentro do ZIP (UTF-8, sem diretórios). */
  name: string;
  content: Buffer;
  modifiedAt: Date;
}

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const ZIP_VERSION = 20; // 2.0 — suficiente para STORE
const UTF8_FILENAME_FLAG = 0x0800; // bit 11: nome codificado em UTF-8
const STORE_METHOD = 0;
const LOCAL_FILE_HEADER_SIZE = 30;
const CENTRAL_DIRECTORY_HEADER_SIZE = 46;
const END_OF_CENTRAL_DIRECTORY_SIZE = 22;
const MAX_UINT32 = 0xffffffff;
const MAX_ENTRIES = 0xffff;
const DOS_EPOCH_YEAR = 1980;

/** Data/hora no formato MS-DOS usado pelos cabeçalhos ZIP (resolução de 2 s). */
function toDosDateTime(date: Date): { time: number; date: number } {
  const year = Math.max(date.getUTCFullYear(), DOS_EPOCH_YEAR);
  return {
    time:
      (date.getUTCHours() << 11) |
      (date.getUTCMinutes() << 5) |
      Math.floor(date.getUTCSeconds() / 2),
    date: ((year - DOS_EPOCH_YEAR) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate(),
  };
}

export function buildZipArchive(entries: readonly ZipEntry[]): Buffer {
  if (entries.length > MAX_ENTRIES) {
    throw new Error("ZIP sem suporte a ZIP64: limite de entradas excedido");
  }

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const size = entry.content.length;
    const checksum = crc32(entry.content);
    const { time, date } = toDosDateTime(entry.modifiedAt);

    if (size > MAX_UINT32 || offset > MAX_UINT32) {
      throw new Error("ZIP sem suporte a ZIP64: tamanho excedido");
    }

    const local = Buffer.alloc(LOCAL_FILE_HEADER_SIZE);
    local.writeUInt32LE(LOCAL_FILE_HEADER_SIGNATURE, 0);
    local.writeUInt16LE(ZIP_VERSION, 4);
    local.writeUInt16LE(UTF8_FILENAME_FLAG, 6);
    local.writeUInt16LE(STORE_METHOD, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(size, 18); // tamanho comprimido = original (STORE)
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28); // sem campo extra

    const central = Buffer.alloc(CENTRAL_DIRECTORY_HEADER_SIZE);
    central.writeUInt32LE(CENTRAL_DIRECTORY_SIGNATURE, 0);
    central.writeUInt16LE(ZIP_VERSION, 4); // versão que gerou
    central.writeUInt16LE(ZIP_VERSION, 6); // versão necessária
    central.writeUInt16LE(UTF8_FILENAME_FLAG, 8);
    central.writeUInt16LE(STORE_METHOD, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(size, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    // 30: extra, 32: comentário, 34: disco, 36: atributos internos,
    // 38: atributos externos — todos zero (Buffer.alloc já zera).
    central.writeUInt32LE(offset, 42);

    localParts.push(local, name, entry.content);
    centralParts.push(central, name);
    offset += local.length + name.length + size;
  }

  const centralDirectory = Buffer.concat(centralParts);
  if (offset > MAX_UINT32 || centralDirectory.length > MAX_UINT32) {
    throw new Error("ZIP sem suporte a ZIP64: tamanho excedido");
  }

  const end = Buffer.alloc(END_OF_CENTRAL_DIRECTORY_SIZE);
  end.writeUInt32LE(END_OF_CENTRAL_DIRECTORY_SIGNATURE, 0);
  // 4: número do disco, 6: disco do diretório central — zero.
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  // 20: tamanho do comentário — zero.

  return Buffer.concat([...localParts, centralDirectory, end]);
}

// Separadores de caminho e caracteres proibidos em nomes de arquivo do Windows.
const UNSAFE_ENTRY_CHARACTERS = new Set(["\\", "/", ":", "*", "?", '"', "<", ">", "|"]);
const FIRST_PRINTABLE_CODE = 0x20;
const DELETE_CODE = 0x7f;
const FALLBACK_ENTRY_NAME = "anexo";

function isUnsafeEntryCharacter(char: string): boolean {
  const code = char.charCodeAt(0);
  return UNSAFE_ENTRY_CHARACTERS.has(char) || code < FIRST_PRINTABLE_CODE || code === DELETE_CODE;
}

function sanitizeEntryName(name: string): string {
  const safe = Array.from(name, (char) => (isUnsafeEntryCharacter(char) ? "_" : char)).join("");
  return safe.trim() || FALLBACK_ENTRY_NAME;
}

/**
 * Nomes de entrada seguros e únicos: remove separadores de caminho (evita
 * "zip slip" no cliente que extrai) e desambigua repetições como
 * `relatorio (2).pdf`, comparando sem diferenciar caixa.
 */
export function toUniqueEntryNames(fileNames: readonly string[]): string[] {
  const used = new Set<string>();

  return fileNames.map((original) => {
    const safe = sanitizeEntryName(original);
    const dot = safe.lastIndexOf(".");
    const hasExtension = dot > 0;
    const stem = hasExtension ? safe.slice(0, dot) : safe;
    const extension = hasExtension ? safe.slice(dot) : "";

    let candidate = safe;
    for (let copy = 2; used.has(candidate.toLowerCase()); copy++) {
      candidate = `${stem} (${copy})${extension}`;
    }

    used.add(candidate.toLowerCase());
    return candidate;
  });
}
