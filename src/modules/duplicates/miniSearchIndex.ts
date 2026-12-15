import MiniSearch, { type SearchResult } from "minisearch";
import type { SimilarityDocument, SimilarityHit } from "../../shared/types/duplicates.ts";
import { processTerm, stemPt, tokenizePt } from "./normalize.ts";
import { DUPLICATE_SEARCH_LIMIT, type SimilarityIndex } from "./similarityIndex.ts";

/**
 * Adaptador MiniSearch do `SimilarityIndex` (ADR 0004).
 *
 * - campos indexados: título (boost 3), resumo (1,2), categoria (0,15) e
 *   período (0,15); `status` fica apenas armazenado para o DTO;
 * - fuzzy e prefix desligados na v1; `combineWith: "OR"`;
 * - um hit só conta se ao menos um termo casar em título ou resumo (#277);
 *   match apenas em Categoria/período é descartado;
 * - upsert adiciona ou substitui conforme o id já exista, e remoção ignora id
 *   ausente (o poller pode enviar supressões de projeções nunca indexadas);
 * - busca limitada ao top 20;
 * - `autoVacuum` desligado: o vacuum roda em uma única batch no fim do poll
 *   (`maintain`), porque o auto-vacuum assíncrono do MiniSearch 7.2.0 lança
 *   quando o índice muda entre lotes (lucaong/minisearch#316).
 */
const INDEXED_FIELDS = ["title", "summary", "category", "period"] as const;

/**
 * Limiar do vacuum manual. Espelha o default do MiniSearch (20 descartes e
 * 10% de sujeira) sem o disparo assíncrono entre lotes.
 */
const MAINTENANCE_MIN_DIRT_COUNT = 20;
const MAINTENANCE_MIN_DIRT_FACTOR = 0.1;
const CONTENT_FIELDS = new Set<string>(["title", "summary"]);
const STORED_FIELDS = ["title", "summary", "category", "status", "period"] as const;

const SEARCH_OPTIONS = {
  boost: { title: 3, summary: 1.2, category: 0.15, period: 0.15 },
  combineWith: "OR",
  fuzzy: false,
  prefix: false,
} as const;

interface IndexedDocument extends SimilarityDocument {
  id: string;
}

function toIndexedDocument(document: SimilarityDocument): IndexedDocument {
  return {
    id: document.publicId,
    publicId: document.publicId,
    title: document.title,
    summary: document.summary,
    category: document.category,
    status: document.status,
    period: document.period,
  };
}

function storedString(result: SearchResult, field: string): string {
  const value: unknown = result[field];
  return typeof value === "string" ? value : "";
}

/**
 * Termos literais da Categoria do próprio documento, já stemizados como o
 * índice. Sinônimos expandidos pelo `processTerm` não entram: uma Categoria
 * "Dashboard" não impede que o título "Painel" conte como conteúdo.
 */
function literalCategoryTerms(category: string): Set<string> {
  return new Set(tokenizePt(category).map(stemPt));
}

/**
 * `SearchResult.match` mapeia cada termo casado para os campos onde ele
 * apareceu. O alerta exige evidência de conteúdo: título ou resumo, sem que o
 * termo seja o nome literal da Categoria do documento. Sem isso, o nome da
 * Categoria repetido no título de uma concluída única sustentaria o falso
 * positivo Q9/C07; Categoria e período ficam só para desempate.
 */
function matchesContent(result: SearchResult): boolean {
  const categoryTerms = literalCategoryTerms(storedString(result, "category"));

  return Object.entries(result.match).some(
    ([term, fields]) =>
      fields.some((field) => CONTENT_FIELDS.has(field)) && !categoryTerms.has(term),
  );
}

export class MiniSearchIndex implements SimilarityIndex {
  private readonly engine: MiniSearch<IndexedDocument>;

  constructor() {
    this.engine = new MiniSearch<IndexedDocument>({
      idField: "id",
      fields: [...INDEXED_FIELDS],
      storeFields: [...STORED_FIELDS],
      tokenize: tokenizePt,
      processTerm,
      searchOptions: SEARCH_OPTIONS,
      autoVacuum: false,
    });
  }

  search(query: string, limit: number): SimilarityHit[] {
    if (!query.trim()) return [];

    const cappedLimit = Math.max(0, Math.min(limit, DUPLICATE_SEARCH_LIMIT));
    if (cappedLimit === 0) return [];

    return this.engine
      .search(query, SEARCH_OPTIONS)
      .filter(matchesContent)
      .slice(0, cappedLimit)
      .flatMap((result) => {
        const publicId = typeof result.id === "string" ? result.id : "";
        if (!publicId) return [];

        return [
          {
            publicId,
            title: storedString(result, "title"),
            summary: storedString(result, "summary"),
            category: storedString(result, "category"),
            status: storedString(result, "status"),
            period: storedString(result, "period"),
            score: result.score,
          },
        ];
      });
  }

  upsert(document: SimilarityDocument): void {
    const indexedDocument = toIndexedDocument(document);

    if (this.engine.has(indexedDocument.id)) {
      this.engine.replace(indexedDocument);
      return;
    }

    this.engine.add(indexedDocument);
  }

  remove(publicId: string): void {
    if (this.engine.has(publicId)) {
      this.engine.discard(publicId);
    }
  }

  removeMany(publicIds: readonly string[]): void {
    for (const publicId of publicIds) {
      this.remove(publicId);
    }

    // Sem o vacuum, postings obsoletos fazem o BM25 contar df maior que o
    // número de documentos e pontuar o documento restante com score negativo.
    this.vacuum();
  }

  maintain(): void {
    if (this.engine.dirtCount < MAINTENANCE_MIN_DIRT_COUNT) return;
    if (this.engine.dirtFactor < MAINTENANCE_MIN_DIRT_FACTOR) return;

    this.vacuum();
  }

  private vacuum(): void {
    if (this.engine.dirtCount === 0) return;

    // Uma única batch: o trabalho termina de forma síncrona, antes do próximo
    // await, então nenhum add/replace concorrente invalida o iterador.
    void this.engine.vacuum({ batchSize: Number.MAX_SAFE_INTEGER }).catch(() => {
      console.warn("[duplicates] index vacuum failed");
    });
  }

  rebuild(documents: readonly SimilarityDocument[]): void {
    this.engine.removeAll();
    this.engine.addAll(documents.map(toIndexedDocument));
  }
}
