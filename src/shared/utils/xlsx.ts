import ExcelJS from "exceljs";

export interface XlsxColumn<T> {
  /** Chave do campo (usada para seleção). */
  key: string;
  // Cabeçalho exibido na planilha. */
  header: string;
  /** Largura aproximada da coluna. */
  width?: number;
  /** Extrai/forma o valor da linha. */
  value: (row: T) => string | number | Date | null | undefined;
}

/**
 * Gera um .xlsx (buffer) com uma única planilha.
 * Nunca escreve no disco; o caller devolve o buffer no HTTP.
 */
export async function buildXlsx<T>(
  sheetName: string,
  columns: readonly XlsxColumn<T>[],
  rows: readonly T[],
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "NEO-Kaizen";
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName, {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  worksheet.columns = columns.map((column) => ({
    header: column.header,
    key: column.key,
    width: column.width ?? 20,
  }));

  // Estilo simples no cabeçalho (negrito).
  worksheet.getRow(1).font = { bold: true };

  for (const row of rows) {
    const record: Record<string, string | number | Date | null> = {};
    for (const column of columns) {
      const raw = column.value(row);
      record[column.key] = raw === undefined ? null : raw;
    }
    worksheet.addRow(record);
  }

  const out = await workbook.xlsx.writeBuffer();
  return Buffer.from(out);
}