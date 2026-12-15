import type { SimilarityDocument, SimilarityHit } from "../../shared/types/duplicates.ts";

/**
 * Fronteira do motor de busca do Alerta de duplicidade (ADR 0004).
 *
 * O índice é derivado de `request_public_projections`, contém apenas texto
 * aprovado (abertas com `v1-open-regex` e concluídas com `v1-regex`) e é
 * reconstruível; trocar o MiniSearch por Meilisearch não muda o contrato HTTP.
 *
 * Contrato de busca: um documento só é hit quando ao menos um termo da
 * consulta casa em `title` ou `summary` sem também casar `category`/`period`.
 * Esses dois campos servem só para ranking e nunca sustentam o Alerta — assim
 * o nome da Categoria repetido no título não gera falso positivo (#277).
 */
export const DUPLICATE_SEARCH_LIMIT = 20;

export interface SimilarityIndex {
  search(query: string, limit: number): SimilarityHit[];
  upsert(document: SimilarityDocument): void;
  remove(publicId: string): void;
  /**
   * Remove um lote e deixa o índice pronto para a próxima busca. Usado pela
   * revalidação na leitura (#354); a remoção simples do poll não precisa
   * limpar postings a cada item porque o lote termina com `maintain`.
   */
  removeMany(publicIds: readonly string[]): void;
  rebuild(documents: readonly SimilarityDocument[]): void;
  /**
   * Recolhe referências obsoletas deixadas por `upsert`/`remove`. Roda após o
   * lote do poll e deve ser síncrono: o auto-vacuum assíncrono do MiniSearch
   * 7.2.0 lança quando o índice muda entre lotes (upstream #316).
   */
  maintain(): void;
}
