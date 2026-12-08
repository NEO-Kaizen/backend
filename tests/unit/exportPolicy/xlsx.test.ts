import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildXlsx } from "../../../src/shared/utils/xlsx.ts";

describe("buildXlsx", () => {
  it("gera um xlsx com cabeçalho e linhas", async () => {
    const buffer = await buildXlsx(
      "Teste",
      [
        { key: "a", header: "Col A", value: (r: { a: string; b: number }) => r.a },
        { key: "b", header: "Col B", value: (r: { a: string; b: number }) => r.b },
      ],
      [{ a: "x", b: 1 }],
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const ws = wb.getWorksheet("Teste");
    expect(ws).toBeDefined();
    expect(ws?.getRow(1).getCell(1).value).toBe("Col A");
    expect(ws?.getRow(2).getCell(1).value).toBe("x");
    expect(ws?.getRow(2).getCell(2).value).toBe(1);
  });
});
