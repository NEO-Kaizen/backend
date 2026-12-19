/** Escapa `\`, `%` e `_` para que um termo de busca seja tratado como texto literal em LIKE/ILIKE. */
export function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, "\\$&");
}
