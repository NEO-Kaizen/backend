/** Neutraliza fórmulas de planilha e aplica escaping RFC 4180 com `;`. */
export function csvField(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const protectedValue = /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${protectedValue.replaceAll('"', '""')}"`;
}

export function csvDocument(lines: readonly string[]): string {
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}
