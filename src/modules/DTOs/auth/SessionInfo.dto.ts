/**
 * Janela de inatividade publicada pela sessão autenticada.
 *
 * `expiresAt` é calculado no servidor (`lastActivityAt + idleTimeout`) e
 * `serverTime` permite ao cliente medir o desvio do relógio local sem confiar
 * no relógio do navegador. Ambos são ISO 8601 UTC.
 */
export interface SessionInfoDTO {
  idleTimeoutSeconds: number;
  warningBeforeSeconds: number;
  expiresAt: string;
  serverTime: string;
}
