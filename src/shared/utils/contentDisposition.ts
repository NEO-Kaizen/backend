export type ContentDispositionType = "inline" | "attachment";

const NON_ASCII_OR_CONTROL = /[^\x20-\x7e]/g;
const QUOTED_STRING_UNSAFE = /["\\]/g;
const COMBINING_MARKS = /[\u0300-\u036f]/g;
const RFC5987_RESERVED = /['()*]/g;

/**
 * Monta o header `Content-Disposition` com nome de arquivo seguro (RFC 6266).
 *
 * `filename` leva um fallback ASCII (acentos removidos, demais caracteres
 * trocados por `_`) e `filename*` o nome original em UTF-8 (RFC 5987). Quebras
 * de linha e aspas nunca chegam ao header — o nome vem do upload do usuário.
 */
export function buildContentDisposition(type: ContentDispositionType, fileName: string): string {
  const asciiFallback =
    fileName
      .normalize("NFKD")
      .replace(COMBINING_MARKS, "")
      .replace(NON_ASCII_OR_CONTROL, "_")
      .replace(QUOTED_STRING_UNSAFE, "_")
      .trim() || "download";

  const encoded = encodeURIComponent(fileName).replace(
    RFC5987_RESERVED,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `${type}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}
