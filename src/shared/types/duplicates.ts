/** Faixa de confiança do Alerta de duplicidade (issues #209 e #305). */
export type DuplicateConfidence = "high" | "none";

/** Status da Sinalização de duplicidade (issue #360). */
export type DuplicateSignalingStatus = "pending" | "resolved";

/** Estado da linha em `request_public_projections`. */
export type PublicationStatus = "published" | "suppressed";

/** Guard de runtime para o estado vindo do banco. */
export function isPublicationStatus(value: unknown): value is PublicationStatus {
  return value === "published" || value === "suppressed";
}

/** Motivo determinístico de supressão de uma projeção pública. */
export type SuppressionReason =
  | "inactive_status"
  | "terminal_status"
  | "restricted_request"
  | "restricted_status"
  | "missing_concluded_at"
  | "outside_window"
  | "ineligible_category"
  | "ineligible_status";

/** Guard de runtime para o motivo vindo do banco. */
export function isSuppressionReason(value: unknown): value is SuppressionReason {
  return (
    value === "inactive_status" ||
    value === "terminal_status" ||
    value === "restricted_request" ||
    value === "restricted_status" ||
    value === "missing_concluded_at" ||
    value === "outside_window" ||
    value === "ineligible_category" ||
    value === "ineligible_status"
  );
}

/**
 * Item público do Alerta de duplicidade — allowlist exata de seis chaves.
 * Nunca inclui Protocolo, score, total, contagem, Notas internas, Triagem,
 * Prioridade, Responsável, Anexos ou PII.
 */
export interface DuplicateAlertItem {
  publicId: string;
  title: string;
  summary: string;
  category: string;
  status: string;
  period: string;
}

/** Resposta de `POST /requests/duplicates/check`. */
export interface DuplicateCheckResponse {
  confidence: DuplicateConfidence;
  items: DuplicateAlertItem[];
}

/** Documento curado que alimenta o índice de similaridade. */
export interface SimilarityDocument {
  publicId: string;
  title: string;
  summary: string;
  category: string;
  status: string;
  period: string;
}

/** Resultado de busca: documento público + similaridade bruta do motor. */
export interface SimilarityHit extends SimilarityDocument {
  score: number;
}
