/** DTOs e tipos do registro operacional de entregas de e-mail (RF31). */

export const OPERATION_STATUSES = [
  "pending",
  "in_flight",
  "sent",
  "failed_transient",
  "failed_permanent",
  "exhausted",
] as const;

export type OperationStatus = (typeof OPERATION_STATUSES)[number];

export const PENDING_OPERATION_STATUS = "pending";
export const IN_FLIGHT_OPERATION_STATUS = "in_flight";
export const SENT_DELIVERY_STATUS = "sent";
export const TRANSIENT_FAILURE_STATUS = "transient_failure";
export const PERMANENT_FAILURE_STATUS = "permanent_failure";
export const FAILED_TRANSIENT_STATUS = "failed_transient";
export const FAILED_PERMANENT_STATUS = "failed_permanent";
export const EXHAUSTED_STATUS = "exhausted";

/** Statuses com entrega pendente e elegíveis para uma nova varredura. */
export const DUE_OPERATION_STATUSES = [PENDING_OPERATION_STATUS, FAILED_TRANSIENT_STATUS] as const;

/** Statuses que podem entrar em um novo ciclo de retentativas. */
export const REPROCESSABLE_OPERATION_STATUSES = [
  FAILED_TRANSIENT_STATUS,
  EXHAUSTED_STATUS,
  FAILED_PERMANENT_STATUS,
] as const;

/** Único status terminal que não aparece na listagem de pendências. */
export const CLOSED_OPERATION_STATUS = SENT_DELIVERY_STATUS;

/** Valores aceitos por `delivery_attempts.status` — mesmos do CHECK e da spec. */
export const DELIVERY_ATTEMPT_STATUSES = [
  SENT_DELIVERY_STATUS,
  TRANSIENT_FAILURE_STATUS,
  PERMANENT_FAILURE_STATUS,
] as const;

export type DeliveryAttemptStatus = (typeof DELIVERY_ATTEMPT_STATUSES)[number];

export interface OperationOutcome {
  readonly status: DeliveryAttemptStatus;
  readonly error: string | null;
  readonly providerMessageId: string | null;
}

export interface PendingOperationDto {
  readonly operationId: string;
  readonly eventType: string;
  readonly protocol: string | null;
  readonly recipientEmail: string;
  readonly status: OperationStatus;
  readonly attempts: number;
  readonly nextAttemptAt: string | null;
  readonly lastError: string | null;
  readonly createdAt: string;
}
