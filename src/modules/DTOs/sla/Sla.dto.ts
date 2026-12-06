/** Motivo de pausa aceito pela política oficial de SLA (§ 9). */
export type SlaPauseReason = "requester" | "third_party";

/** Snapshot do Status vigente quando a pausa foi aberta. */
export interface SlaPauseStatusSnapshot {
  /** `null` quando o Status original foi excluído; o nome permanece histórico. */
  statusId: number | null;
  name: string;
}

/** Ator que abriu ou encerrou a pausa. */
export interface SlaPauseActor {
  userId: number;
  displayName: string;
}

/** Pausa em andamento. */
export interface SlaCurrentPause {
  pauseId: string;
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName: string | null;
  externalProtocol: string | null;
  statusAtPause: SlaPauseStatusSnapshot | null;
  startedAt: string;
  createdBy: SlaPauseActor | null;
}

/** Pausa já encerrada, preservada no histórico. */
export interface SlaPauseHistoryEntry extends SlaCurrentPause {
  endedAt: string;
  /** Minutos corridos entre abertura e retomada (truncados). */
  durationMinutes: number;
  endedBy: SlaPauseActor | null;
  resumeNote: string | null;
}

/**
 * Estado do SLA de uma solicitação. `totalPausedMinutes` é tempo corrido de
 * pausa, não consumo oficial de SLA: o motor de horas úteis aplica calendário.
 */
export interface SlaPauseStateResponse {
  protocol: string;
  isPaused: boolean;
  currentPause: SlaCurrentPause | null;
  history: SlaPauseHistoryEntry[];
  totalPausedMinutes: number;
  calculatedAt: string;
}

/** Corpo de `POST /requests/{protocol}/sla/pause`. */
export interface PauseSlaPayload {
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName?: string;
  externalProtocol?: string;
}

/** Corpo de `POST /requests/{protocol}/sla/resume`. */
export interface ResumeSlaPayload {
  resumeNote?: string;
}
