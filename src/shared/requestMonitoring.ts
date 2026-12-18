/**
 * Monitoramento de solicitações — regras puras sobre movimentação e inatividade.
 *
 * Sem HTTP, sem banco e sem relógio implícito: `now` é injetado. As consultas
 * que descobrem `lastActivityAt`, obtêm o limite configurado e carregam o
 * estado da solicitação vivem na borda de persistência.
 */

/** Fatos necessários para classificar uma solicitação como parada. */
export interface RequestStoppedInput {
  /** A solicitação ainda não está em Status terminal. */
  readonly isOpen: boolean;
  /** Tempo sem movimentação reconhecida, em milissegundos. */
  readonly idleMilliseconds: number;
  /** Limite configurável de inatividade, em milissegundos. */
  readonly inactivityThresholdMs: number;
}

/** Entrada para o monitoramento individual de uma solicitação. */
export interface RequestMonitoringInput {
  /** Abertura original (`requests.created_at`); não reinicia em reabertura. */
  readonly createdAt: Date | string;
  /** Última movimentação reconhecida; sem evento próprio, é a abertura. */
  readonly lastActivityAt: Date | string;
  /** A solicitação ainda não está em Status terminal. */
  readonly isOpen: boolean;
  /** Limite configurável de inatividade, em milissegundos. */
  readonly inactivityThresholdMs: number;
  /** Momento atual (tempo corrido), injetado. */
  readonly now: Date;
}

/** Contrato de monitoramento individual de `GET /queue`. */
export interface RequestMonitoring {
  /** Última movimentação reconhecida em ISO 8601. */
  readonly lastActivityAt: string;
  /** Tempo decorrido desde a abertura original, em milissegundos. */
  readonly ageMilliseconds: number;
  /** Tempo decorrido desde a última movimentação reconhecida. */
  readonly idleMilliseconds: number;
  /** Aberta e inativa por mais que o limite configurado. */
  readonly isStopped: boolean;
  /** A fila agrega o atraso oficial ao sinal de inatividade. */
  readonly requiresAttention: boolean;
}

function timestampMs(value: Date | string): number {
  const timestamp = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (!Number.isFinite(timestamp)) {
    throw new Error(`Timestamp inválido para monitoramento: ${String(value)}`);
  }
  return timestamp;
}

/**
 * Solicitação parada: somente solicitação aberta cuja inatividade ultrapassa
 * **estritamente** o limite. No limite exato (`idleMilliseconds === limite`),
 * ainda não está parada.
 */
export function isStoppedRequest(input: RequestStoppedInput): boolean {
  return input.isOpen && input.idleMilliseconds > input.inactivityThresholdMs;
}

/** Monitoramento individual; `idleMilliseconds` vem de `lastActivityAt`, não da abertura. */
export function computeRequestMonitoring(input: RequestMonitoringInput): RequestMonitoring {
  const nowMs = input.now.getTime();
  const createdAtMs = timestampMs(input.createdAt);
  const lastActivityAtMs = timestampMs(input.lastActivityAt);
  const idleMilliseconds = nowMs - lastActivityAtMs;
  const isStopped = isStoppedRequest({
    isOpen: input.isOpen,
    idleMilliseconds,
    inactivityThresholdMs: input.inactivityThresholdMs,
  });

  return {
    lastActivityAt: new Date(lastActivityAtMs).toISOString(),
    ageMilliseconds: nowMs - createdAtMs,
    idleMilliseconds,
    isStopped,
    requiresAttention: isStopped,
  };
}

export type SlaSignalState = "valid" | "indeterminate" | "unavailable";

export function queueSignal(
  input: RequestMonitoringInput,
  entryOrder: number,
  overdue?: boolean,
  classification?: "em-curso" | "no-limite" | "violado" | "cumprido",
  slaAvailable = true,
) {
  const activity = computeRequestMonitoring(input);
  return {
    ...activity,
    entryOrder,
    isSlaOverdue: overdue ?? null,
    slaClassification: classification ?? null,
    slaState: (!slaAvailable
      ? "unavailable"
      : overdue === undefined
        ? "indeterminate"
        : "valid") as SlaSignalState,
    requiresAttention: activity.isStopped || overdue === true,
  };
}
