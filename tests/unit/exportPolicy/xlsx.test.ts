import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { buildXlsx, pruneEmptyColumns, type XlsxColumn } from "../../../src/shared/utils/xlsx.ts";

interface Row {
  a: string;
  b: number;
  c?: string | null;
}

const columns: XlsxColumn<Row>[] = [
  { key: "a", header: "Col A", value: (r) => r.a },
  { key: "b", header: "Col B", value: (r) => r.b },
  { key: "c", header: "Col C", value: (r) => r.c },
];

async function load(buffer: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  return wb;
}

function mediaCount(wb: ExcelJS.Workbook): number {
  return (wb as unknown as { media: unknown[] }).media.length;
}

async function logoBuffer() {
  return readFile("assets/export-logo.png");
}

describe("pruneEmptyColumns", () => {
  it("remove colunas sem nenhum valor e mantém 0/false como conteúdo", () => {
    const cols: XlsxColumn<{ a: string; b: number; c: string | null; d: boolean }>[] = [
      { key: "a", header: "A", value: (r) => r.a },
      { key: "b", header: "B", value: (r) => r.b },
      { key: "c", header: "C", value: (r) => r.c },
      { key: "d", header: "D", value: (r) => r.d },
    ];
    const rows = [
      { a: "x", b: 0, c: null, d: false },
      { a: "", b: 2, c: null, d: true },
    ];

    expect(pruneEmptyColumns(cols, rows).map((c) => c.key)).toEqual(["a", "b", "d"]);
  });

  it("retorna lista vazia quando não há linhas", () => {
    expect(pruneEmptyColumns(columns, [])).toEqual([]);
  });
});

describe("buildXlsx", () => {
  it("gera xlsx com logo, título, cabeçalho e linhas", async () => {
    const buffer = await buildXlsx(
      "Teste",
      columns,
      [{ a: "x", b: 1, c: "y" }],
      { logo: await logoBuffer() },
    );

    const wb = await load(buffer);
    const ws = wb.getWorksheet("Teste");

    expect(ws).toBeDefined();
    expect(mediaCount(wb)).toBe(1); // logo embutida
    expect(ws?.getCell(1, 3).value).toBe("Teste"); // título padrão = nome da aba
    expect(String(ws?.getCell(2, 3).value)).toContain("Gerado em");
    expect(ws?.getRow(5).getCell(1).value).toBe("Col A");
    expect(ws?.getRow(5).getCell(3).value).toBe("Col C");
    expect(ws?.getRow(6).getCell(1).value).toBe("x");
    expect(ws?.getRow(6).getCell(2).value).toBe(1);
  });

  it("remove coluna totalmente vazia da planilha", async () => {
    const buffer = await buildXlsx("Teste", columns, [{ a: "x", b: 1, c: "" }]);

    const wb = await load(buffer);
    const ws = wb.getWorksheet("Teste");

    expect(ws?.getRow(5).getCell(1).value).toBe("Col A");
    expect(ws?.getRow(5).getCell(2).value).toBe("Col B");
    // Col C some (não vira cabeçalho sem conteúdo).
    expect(ws?.getRow(5).getCell(3).value).toBeNull();
  });

  it("sem linhas, exibe mensagem centralizada em vez de cabeçalho/linhas brancas", async () => {
    const buffer = await buildXlsx("Teste", columns, [], { title: "Fila Centralizada" });

    const wb = await load(buffer);
    const ws = wb.getWorksheet("Teste");

    expect(ws?.getCell(1, 3).value).toBe("Fila Centralizada");
    expect(String(ws?.getCell(5, 1).value)).toContain("Nenhum registro encontrado");
    expect(ws?.getRow(5).getCell(1).isMerged).toBe(true);
    expect(ws?.getRow(6).getCell(1).value).toBeNull();
  });

  it("funciona sem logo quando não é fornecida", async () => {
    const buffer = await buildXlsx("Teste", columns, [{ a: "x", b: 1 }]);

    const wb = await load(buffer);
    expect(mediaCount(wb)).toBe(0);
    expect(wb.getWorksheet("Teste")?.getRow(5).getCell(1).value).toBe("Col A");
  });
});
