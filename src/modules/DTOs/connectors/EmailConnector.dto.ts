/** DTOs da configuração do Conector de e-mail (RF31). */

export type ConnectorState = "inactive" | "active" | "error" | "invalid";

/** Classificação estruturada do último erro — o domínio não lê texto de erro. */
export type ConnectorErrorKind = "auth" | "configuration" | "provider" | "transient";

export interface EmailConnectorConfigDto {
  /** Nulo enquanto o Conector nunca foi configurado. */
  readonly connectorId: string | null;
  readonly kind: "email";
  readonly provider: string;
  readonly host: string | null;
  readonly port: number | null;
  readonly senderEmail: string | null;
  readonly senderName: string | null;
  readonly hasCredential: boolean;
  /** Sempre máscara ou nulo — o valor jamais sai da camada de domínio. */
  readonly credentialMask: string | null;
  readonly isActive: boolean;
  readonly state: ConnectorState;
  readonly lastSyncAt: string | null;
  readonly lastError: string | null;
  readonly hasTested: boolean;
  readonly lastTestAt: string | null;
  readonly lastTestResult: "success" | "failure" | null;
}

export interface UpdateEmailConfigInput {
  readonly provider?: string;
  readonly host?: string | null;
  readonly port?: number | null;
  readonly senderEmail?: string | null;
  readonly senderName?: string | null;
  readonly isActive?: boolean;
  /** Escrita write-only: string vazia/ausente mantém a credencial atual. */
  readonly credential?: string | null;
}
