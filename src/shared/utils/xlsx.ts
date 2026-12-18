import ExcelJS from "exceljs";

export interface XlsxColumn<T> {
  /** Chave do campo (usada para seleção). */
  key: string;
  /** Cabeçalho exibido na planilha. */
  header: string;
  /** Largura aproximada da coluna. */
  width?: number;
  /** Extrai/forma o valor da linha. */
  value: (row: T) => string | number | boolean | Date | null | undefined;
}

export interface XlsxOptions {
  /** Título exibido ao lado da logo. Default: nome da aba. */
  title?: string;
  /** Linha de contexto abaixo do título. Default: "Gerado em ...". */
  subtitle?: string;
  /** Logo (PNG) já resolvida — ver `modules/portalConfig/exportLogo.ts`. */
  logo?: Buffer | null;
  /** Mensagem exibida quando não há linhas para exportar. */
  emptyMessage?: string;
}

const BRAND_BLUE = "FF00236F";
const BRAND_BLUE_DARK = "FF001B55";
const ZEBRA_FILL = "FFF2F5FA";
const MUTED_TEXT = "FF6B7280";
const BORDER_LIGHT = "FFD9E1F2";

/** Linhas reservadas para logo + título antes do cabeçalho da tabela. */
const BRANDING_ROWS = 4;
const HEADER_ROW = BRANDING_ROWS + 1;

const LOGO_HEIGHT = 60;
const LOGO_MAX_WIDTH = 220;

/** Dimensões do PNG (IHDR) — usadas para não distorcer a logo. */
function pngSize(buffer: Buffer): { width: number; height: number } | null {
  if (buffer.length < 24 || buffer.readUInt32BE(0) !== 0x89504e47) return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width <= 0 || height <= 0) return null;
  return { width, height };
}

/** Mantém a proporção da logo e limita a largura à área do cabeçalho. */
function logoExtent(buffer: Buffer): { width: number; height: number } {
  const size = pngSize(buffer);
  if (!size) return { width: 200, height: 61 };

  let height = LOGO_HEIGHT;
  let width = Math.round((size.width / size.height) * height);

  if (width > LOGO_MAX_WIDTH) {
    width = LOGO_MAX_WIDTH;
    height = Math.max(1, Math.round((size.height / size.width) * width));
  }

  return { width, height };
}

function isEmptyValue(value: string | number | boolean | Date | null | undefined): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === "string") return value.trim().length === 0;
  return false;
}

/**
 * Remove colunas que não têm nenhum valor em nenhuma linha.
 * Evita planilhas com colunas "brancas" (só cabeçalho, sem conteúdo).
 */
export function pruneEmptyColumns<T>(
  columns: readonly XlsxColumn<T>[],
  rows: readonly T[],
): XlsxColumn<T>[] {
  if (rows.length === 0) return [];
  return columns.filter((column) => rows.some((row) => !isEmptyValue(column.value(row))));
}

function buildSubtitle(rowCount: number): string {
  const now = new Date();
  const date = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(now);

  if (rowCount === 0) return `Gerado em ${date}`;
  return `Gerado em ${date} · ${rowCount} ${rowCount === 1 ? "registro" : "registros"}`;
}

/**
 * Gera um .xlsx (buffer) com uma única planilha.
 * Nunca escreve no disco; o caller devolve o buffer no HTTP.
 *
 * Layout: logo + título no topo, cabeçalho fixo e linhas com zebra.
 * Colunas sem nenhum valor são removidas automaticamente. Quando não há
 * linhas, a planilha exibe apenas a mensagem de "sem registros".
 */
export async function buildXlsx<T>(
  sheetName: string,
  columns: readonly XlsxColumn<T>[],
  rows: readonly T[],
  options: XlsxOptions = {},
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NEO-Kaizen";
  workbook.created = new Date();

  const effectiveColumns = pruneEmptyColumns(columns, rows);
  const hasTable = rows.length > 0 && effectiveColumns.length > 0;
  const layoutColumnCount = Math.max(effectiveColumns.length, 5);

  const worksheet = workbook.addWorksheet(sheetName, {
    views: hasTable ? [{ state: "frozen", ySplit: HEADER_ROW }] : [],
  });

  worksheet.properties.defaultRowHeight = 18;
  worksheet.pageSetup = {
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
  };

  // Larguras: usa as colunas efetivas; quando não há tabela, mantém um
  // mínimo para o logo/título/mensagem não ficarem espremidos.
  worksheet.columns = Array.from({ length: layoutColumnCount }, (_, index) => {
    const column = effectiveColumns[index];
    return {
      key: column?.key ?? `empty_${index}`,
      width: column?.width ?? 22,
    };
  });

  // Logo (opcional) na área superior esquerda.
  const logo = options.logo ?? null;
  if (logo) {
    const imageId = workbook.addImage({ base64: logo.toString("base64"), extension: "png" });
    worksheet.addImage(imageId, {
      tl: { col: 0, row: 0 },
      ext: logoExtent(logo),
      editAs: "oneCell",
    });
  }

  // Título e subtítulo à direita da logo.
  const titleColumn = 3;
  const titleEndColumn = Math.max(layoutColumnCount, titleColumn);
  const title = options.title ?? sheetName;

  const titleCell = worksheet.getCell(1, titleColumn);
  titleCell.value = title;
  titleCell.font = { bold: true, size: 16, color: { argb: BRAND_BLUE } };
  titleCell.alignment = { vertical: "middle" };

  const subtitleCell = worksheet.getCell(2, titleColumn);
  subtitleCell.value = options.subtitle ?? buildSubtitle(rows.length);
  subtitleCell.font = { size: 9, color: { argb: MUTED_TEXT } };
  subtitleCell.alignment = { vertical: "middle" };

  if (titleEndColumn > titleColumn) {
    worksheet.mergeCells(1, titleColumn, 1, titleEndColumn);
    worksheet.mergeCells(2, titleColumn, 2, titleEndColumn);
  }

  worksheet.getRow(1).height = 26;
  worksheet.getRow(2).height = 20;
  worksheet.getRow(3).height = 14;
  worksheet.getRow(4).height = 6;

  if (hasTable) {
    const headerRow = worksheet.getRow(HEADER_ROW);
    effectiveColumns.forEach((column, index) => {
      headerRow.getCell(index + 1).value = column.header;
    });
    headerRow.height = 26;

    headerRow.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: BRAND_BLUE } };
      cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      cell.border = { bottom: { style: "thin", color: { argb: BRAND_BLUE_DARK } } };
    });

    rows.forEach((row, rowIndex) => {
      const values = effectiveColumns.map((column) => {
        const value = column.value(row);
        return value === undefined ? null : value;
      });

      const excelRow = worksheet.addRow(values);
      excelRow.height = 20;

      excelRow.eachCell({ includeEmpty: true }, (cell) => {
        cell.font = { size: 10 };
        cell.alignment = { vertical: "middle", wrapText: true };
        cell.border = { bottom: { style: "hair", color: { argb: BORDER_LIGHT } } };
        if (rowIndex % 2 === 1) {
          cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: ZEBRA_FILL } };
        }
      });
    });

    worksheet.autoFilter = {
      from: { row: HEADER_ROW, column: 1 },
      to: { row: HEADER_ROW, column: effectiveColumns.length },
    };
  } else {
    // Sem linhas (ou sem nenhuma coluna com valor): evita "linhas brancas"
    // mostrando apenas uma mensagem centralizada.
    const messageRow = worksheet.getRow(HEADER_ROW);
    worksheet.mergeCells(HEADER_ROW, 1, HEADER_ROW, layoutColumnCount);

    const messageCell = messageRow.getCell(1);
    messageCell.value =
      options.emptyMessage ?? "Nenhum registro encontrado para os filtros informados.";
    messageCell.font = { italic: true, size: 11, color: { argb: MUTED_TEXT } };
    messageCell.alignment = { horizontal: "center", vertical: "middle" };
    messageRow.height = 30;
  }

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}
