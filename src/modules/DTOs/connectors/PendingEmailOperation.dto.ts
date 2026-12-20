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

/** Statuses com entrega pendente e elegíveis para uma nova varredura. */
export const DUE_OPERATION_STATUSES = [PENDING_OPERATION_STATUS, "failed_transient"] as const;

/** Statuses que podem entrar em um novo ciclo de retentativas. */
export const REPROCESSABLE_OPERATION_STATUSES = [
  "failed_transient",
  "exhausted",
  "failed_permanent",
] as const;

/** Único status terminal que não aparece na listagem de pendências. */
export const CLOSED_OPERATION_STATUS = "sent";

/** Valores aceitos por `delivery_attempts.status` — mesmos do CHECK e da spec. */
export const DELIVERY_ATTEMPT_STATUSES = [
  "sent",
  "transient_failure",
  "permanent_failure",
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
