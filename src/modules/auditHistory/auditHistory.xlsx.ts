import ExcelJS from "exceljs";
import type { AuditHistorySummary } from "../DTOs/auditHistory/AuditHistory.dto.ts";
import { AUDIT_TIME_ZONE } from "./auditHistory.presentation.ts";

const MAX_DATA_ROWS_PER_SHEET = 1_048_575;
const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  timeZone: AUDIT_TIME_ZONE,
  dateStyle: "short",
  timeStyle: "medium",
});

export async function createAuditWorkbook(logs: readonly AuditHistorySummary[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheetCount = Math.max(1, Math.ceil(logs.length / MAX_DATA_ROWS_PER_SHEET));
  for (let sheetIndex = 0; sheetIndex < sheetCount; sheetIndex++) {
    const sheet = workbook.addWorksheet(`Histórico ${sheetIndex + 1}`, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    sheet.columns = [
      { header: "Data e hora (Brasília)", width: 26 },
      { header: "Usuário", width: 30 },
      { header: "Tipo de ação", width: 36 },
      { header: "Descrição", width: 65, style: { alignment: { wrapText: true } } },
    ];
    sheet.getRow(1).font = { bold: true };

    const start = sheetIndex * MAX_DATA_ROWS_PER_SHEET;
    const end = Math.min(start + MAX_DATA_ROWS_PER_SHEET, logs.length);
    for (const log of logs.slice(start, end)) {
      sheet.addRow([
        dateFormatter.format(new Date(log.occurred_at)),
        log.actor.kind === "system" ? "Sistema" : (log.actor.displayName ?? "—"),
        log.action_type,
        log.description.slice(0, 32_767),
      ]);
    }
  }
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
