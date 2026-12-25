# Inventário de tipagens TypeScript

> Arquivo gerado por `npm run docs:types` a partir dos arquivos `src/**/*.ts` e do `tsconfig.json` do projeto. Não edite manualmente: rode o comando para atualizar. Não inclui dependências nem arquivos `.d.ts`.

## Resumo

- Arquivos-fonte analisados: **412**.
- Tipos nomeados: **1000** — 527 interfaces, 467 aliases `type`, 6 classes e 0 enums.
- Declarações sem anotação explícita: **7381** — 4933 variáveis, 1208 parâmetros e 1240 retornos de funções/métodos.
- Declarações com tipo efetivo `any` detectado pelo checker: **184**; ocorrências com a palavra-chave `any` explícita no código-fonte: **0**.
- Arquivos com pelo menos uma declaração sem anotação: **330**; arquivos sem ocorrências são omitidos das seções 2 e 3.
- Erros de typecheck no momento da geração: **20** (mesmo `tsconfig.json`; 0 significa que `npm run typecheck` passa).

## Como interpretar

- **Tipados:** as definições abaixo mostram os tipos nomeados (interfaces, aliases, classes e enums) como estão declarados no código. As anotações de propriedades e membros aparecem nas próprias definições.
- **Sem anotação explícita:** a declaração não traz `: Tipo` no local indicado. Isso **não** significa necessariamente falta de tipo: o compilador pode inferi-lo pelo inicializador, contexto ou assinatura. A lista inclui variáveis (inclusive destructuring, `for...of`/`for...in` e variável de `catch`), parâmetros e retornos de funções, métodos e getters.
- **`any`:** o checker determinou tipo efetivo `any` para os itens listados. Em destructuring, o item é marcado quando o padrão ou qualquer elemento tem tipo `any`. A lista deve ser revisada priorizando as fronteiras com bibliotecas e APIs sem tipo suficientemente específico.
- **Linhas:** referem-se ao estado do código no momento da geração. Como os números mudam a cada alteração em `src/`, valide com `npm run docs:types:check` antes de publicar mudanças de tipagem.

## 1. Tipos nomeados e suas definições

### [src/bootstrap.ts](../src/bootstrap.ts)

#### L29 — interface AppServer

```ts
export interface AppServer {
  readonly httpServer: HttpServer;
  readonly conversationWebSocket: ConversationWebSocketServer;
  readonly slaQueueWebSocket: SlaQueueWebSocketServer;
  readonly slaOperational?: QueueSlaRuntime;
  readonly slaCurrentProducer?: CurrentProducerRuntime;
  close(): Promise<void>;
}
```

### [src/configs.ts](../src/configs.ts)

#### L76 — interface SessionIdleConfig

```ts
export interface SessionIdleConfig {
  idleTimeoutSeconds: number;
  warningBeforeSeconds: number;
}
```

### [src/docs/paths/auditHistory.ts](../src/docs/paths/auditHistory.ts)

#### L8 — interface QueryParam

```ts
interface QueryParam {
  name: string;
  in: string;
  required: boolean;
  description: string;
  schema: Record<string, unknown>;
}
```

### [src/docs/swagger.ts](../src/docs/swagger.ts)

#### L24 — interface SwaggerInterceptorRequest

```ts
interface SwaggerInterceptorRequest {
  withCredentials: boolean;
  headers: Record<string, string>;
  [key: string]: unknown;
}
```

### [src/modules/attachments/attachments.controller.ts](../src/modules/attachments/attachments.controller.ts)

#### L53 — alias DownloadResolver

```ts
type DownloadResolver = (
  protocol: string,
  attachmentId: string,
  caller: AttachmentCaller,
  ipAddress: string | undefined,
) => Promise<AttachmentDownload>;
```

### [src/modules/attachments/attachments.repository.ts](../src/modules/attachments/attachments.repository.ts)

#### L18 — alias RequestAccessRow

```ts
export type RequestAccessRow = z.infer<typeof requestAccessRowSchema>;
```

#### L28 — alias AttachmentRow

```ts
export type AttachmentRow = z.infer<typeof attachmentRowSchema>;
```

#### L40 — alias ConversationAttachmentRow

```ts
export type ConversationAttachmentRow = z.infer<typeof conversationAttachmentRowSchema>;
```

#### L51 — alias ConversationAttachmentSummaryRow

```ts
export type ConversationAttachmentSummaryRow = z.infer<
  typeof conversationAttachmentSummaryRowSchema
>;
```

#### L60 — alias RequesterAttachmentRemovalRow

```ts
export type RequesterAttachmentRemovalRow = z.infer<typeof requesterAttachmentRemovalRowSchema>;
```

#### L334 — interface StoredAttachmentRow

```ts
export interface StoredAttachmentRow {
  attachment_id: string;
  file_name: string;
  file_path: string;
  content_type: string;
  size_bytes: string; // bigint do pg
  uploaded_at: Date | string;
}
```

### [src/modules/attachments/attachments.service.ts](../src/modules/attachments/attachments.service.ts)

#### L33 — interface AttachmentCaller

```ts
export interface AttachmentCaller {
  user?: AuthenticatedUser;
  permissions?: readonly EffectivePermission[];
  requesterIdentity?: { name: string; email: string } | null;
}
```

#### L39 — interface AttachmentDownload

```ts
export interface AttachmentDownload {
  filePath: string;
  fileName: string;
  mimeType: string;
}
```

#### L216 — interface AccessibleRequest

```ts
interface AccessibleRequest {
  request: InternalRequestRow;
  /** O ator é o Solicitante da linha (Posse via `request:track`). */
  isOwner: boolean;
}
```

### [src/modules/auditHistory/auditHistory.repository.ts](../src/modules/auditHistory/auditHistory.repository.ts)

#### L12 — interface AuditAccessScope

```ts
export interface AuditAccessScope {
  readonly responsibleUserId: number | null;
}
```

#### L16 — interface AuditSummaryRow

```ts
interface AuditSummaryRow {
  audit_id: number;
  entity_type: string;
  action_type: string;
  user_id: number | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
  change_origin: string | null;
  occurred_at: Date;
}
```

#### L28 — interface AuditCountRow

```ts
interface AuditCountRow {
  total: number | string;
}
```

#### L32 — interface StatusRow

```ts
export interface StatusRow {
  status_id: number;
  name: string;
  is_paused: boolean;
  is_terminal: boolean;
}
```

#### L39 — interface AuditHistoryDetailRow

```ts
interface AuditHistoryDetailRow {
  audit_id: number | string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  user_id: number | string | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
  request_protocol: string | null;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  last_technical_message: string | null;
  previous_meeting: unknown;
  ip_address: string | null;
  change_origin: string | null;
  denied_permission_keys: string[] | null;
  occurred_at: Date | string;
  status_id: number | string | null;
  previous_status_id: number | string | null;
}
```

### [src/modules/auditHistory/auditHistory.service.ts](../src/modules/auditHistory/auditHistory.service.ts)

#### L512 — interface AuditLogXlsxExport

```ts
export interface AuditLogXlsxExport {
  buffer: Buffer;
  filename: string;
}
```

### [src/modules/auditHistory/statusTime.ts](../src/modules/auditHistory/statusTime.ts)

#### L1 — interface StatusTimeTransition

```ts
export interface StatusTimeTransition {
  status: string;
  statusId?: number;
  occurredAt: Date;
}
```

#### L7 — interface StatusTimeInterval

```ts
export interface StatusTimeInterval {
  status: string;
  enteredAt: string;
  exitedAt: string | null;
  activeMilliseconds: number;
  pausedMilliseconds: number;
  isPaused: boolean;
}
```

#### L16 — interface StatusTimeSummary

```ts
export interface StatusTimeSummary {
  intervals: StatusTimeInterval[];
  totalsByStatus: StatusTimeByStatus[];
  totalActiveMilliseconds: number;
  totalPausedMilliseconds: number;
}
```

#### L23 — interface StatusTimeByStatus

```ts
export interface StatusTimeByStatus {
  status: string;
  activeMilliseconds: number;
  pausedMilliseconds: number;
  isPaused: boolean;
}
```

#### L30 — interface StatusTimeCalculationInput

```ts
export interface StatusTimeCalculationInput {
  openedAt: Date;
  initialStatus: string;
  initialStatusId?: number;
  currentStatus: string;
  currentStatusId?: number;
  currentIsTerminal: boolean;
  pausedStatusIds: readonly number[];
  terminalStatusIds: readonly number[];
  transitions: readonly StatusTimeTransition[];
  now: Date;
}
```

#### L43 — class StatusTimeHistoryDivergenceError

```ts
export class StatusTimeHistoryDivergenceError extends Error {
  constructor() {
    super("A auditoria não corresponde ao Status atual da solicitação.");
    this.name = "StatusTimeHistoryDivergenceError";
  }
}
```

### [src/modules/auth/auth.controller.ts](../src/modules/auth/auth.controller.ts)

#### L30 — interface SessionSubject

```ts
interface SessionSubject {
  id: string;
  name: string;
  email: string;
  passwordChangedAt: number;
}
```

### [src/modules/auth/auth.permissions.ts](../src/modules/auth/auth.permissions.ts)

#### L9 — interface PermissionSubject

```ts
export interface PermissionSubject {
  readonly id: number;
  readonly profileId?: number;
}
```

### [src/modules/auth/auth.repository.ts](../src/modules/auth/auth.repository.ts)

#### L52 — interface AuthState

```ts
export interface AuthState {
  is_active: boolean;
  full_name: string;
  email: string;
  avatar_url: string | null;
  profile_id: number;
  profile_is_active: boolean;
  profile_name: string;
  profile_is_root: boolean;
  must_change_password: boolean;
  password_changed_at: Date;
}
```

#### L84 — interface UserPermissionRow

```ts
export interface UserPermissionRow {
  permission_key: string;
  custody: string;
}
```

### [src/modules/auth/auth.service.ts](../src/modules/auth/auth.service.ts)

#### L16 — interface SessionUserResult

```ts
export interface SessionUserResult {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  profile: SessionProfileReference;
  mustChangePassword: boolean;
  /** Época (ms) de `users.password_changed_at` — vai no payload do JWT. */
  passwordChangedAt: number;
}
```

#### L28 — interface SessionUserWithPermissions

```ts
export interface SessionUserWithPermissions extends SessionUserResult {
  permissions: EffectivePermission[];
}
```

### [src/modules/auth/auth.session.ts](../src/modules/auth/auth.session.ts)

#### L25 — interface SessionPrincipal

```ts
export interface SessionPrincipal {
  readonly id: number;
  readonly name: string;
  readonly email: string;
  readonly profileId: number;
  readonly profileName: string;
  readonly scope: TokenScope;
  /** Identificador estável da sessão, chave do rastreamento de inatividade. */
  readonly sid: string;
}
```

#### L75 — interface SessionActivityEntry

```ts
interface SessionActivityEntry {
  /** Época (ms) da última requisição que contou como atividade. */
  readonly lastActivityAt: number;
}
```

### [src/modules/connectors/connectors.audit.ts](../src/modules/connectors/connectors.audit.ts)

#### L5 — alias ConnectorAction

```ts
type ConnectorAction = ComposedAuditAction<"connector">;
```

### [src/modules/connectors/connectors.repository.ts](../src/modules/connectors/connectors.repository.ts)

#### L25 — alias Db

```ts
type Db = Knex | Knex.Transaction;
```

#### L35 — interface ConnectorConfigRow

```ts
export interface ConnectorConfigRow {
  readonly connector_id: string;
  readonly kind: string;
  readonly provider: string;
  readonly host: string | null;
  readonly port: number | null;
  readonly sender_email: string | null;
  readonly sender_name: string | null;
  readonly credential_ciphertext: string | null;
  readonly credential_iv: string | null;
  readonly credential_tag: string | null;
  readonly is_active: boolean;
  readonly last_sync_at: Date | string | null;
  readonly last_error: string | null;
  readonly last_error_kind: ConnectorErrorKind | null;
  readonly has_tested: boolean;
  readonly last_test_at: Date | string | null;
  readonly last_test_result: "success" | "failure" | null;
  readonly updated_by: number | null;
  readonly updated_at: Date | string;
}
```

#### L57 — interface OperationRow

```ts
export interface OperationRow {
  readonly operation_id: string;
  readonly connector_kind: string;
  readonly event_type: string;
  readonly event_key: string;
  readonly dedup_key: string;
  readonly recipient_email: string;
  readonly recipient_user_id: number | null;
  readonly request_id: string;
  readonly protocol: string | null;
  readonly payload: unknown;
  status: OperationStatus;
  claim_token: string | null;
  readonly leased_until: Date | string | null;
  readonly attempts: number;
  readonly next_attempt_at: Date | string;
  readonly last_error: string | null;
  readonly last_error_kind: ConnectorErrorKind | null;
  readonly alert_pending: boolean;
  readonly alert_reason: string | null;
  readonly alert_attempts: number;
  readonly alert_quarantined: boolean;
  readonly provider_message_id: string | null;
  readonly created_at: Date | string;
  readonly completed_at: Date | string | null;
}
```

#### L84 — interface InsertOperationInput

```ts
export interface InsertOperationInput {
  readonly eventType: string;
  readonly eventKey: string;
  readonly dedupKey: string;
  readonly recipientEmail: string;
  readonly recipientUserId: number | null;
  readonly requestId: string;
  readonly protocol: string | null;
  readonly payload: unknown;
}
```

#### L95 — interface UpsertConfigInput

```ts
export interface UpsertConfigInput {
  readonly provider: string;
  readonly host: string | null;
  readonly port: number | null;
  readonly senderEmail: string | null;
  readonly senderName: string | null;
  readonly credential: SealedCredential | null;
  readonly isActive: boolean;
  readonly updatedBy: number | null;
  readonly clearHealth?: boolean;
}
```

#### L356 — interface NextOperationState

```ts
export interface NextOperationState {
  readonly status: OperationStatus;
  readonly attempts: number;
  readonly nextAttemptAt: Date | null;
  readonly isCompleted: boolean;
  readonly errorKind?: ConnectorErrorKind | null;
  readonly alertReason?: string | null;
  /** Configuração usada no envio: impede que uma falha de auth sobrescreva troca concorrente. */
  readonly connectorSnapshot?: ConnectorConfigRow;
}
```

### [src/modules/connectors/connectors.schema.ts](../src/modules/connectors/connectors.schema.ts)

#### L19 — alias UpdateEmailConfigBody

```ts
export type UpdateEmailConfigBody = z.infer<typeof updateEmailConfigSchema>;
```

#### L23 — alias TestEmailBody

```ts
export type TestEmailBody = z.infer<typeof testEmailSchema>;
```

#### L27 — alias ReprocessEmailBody

```ts
export type ReprocessEmailBody = z.infer<typeof reprocessEmailSchema>;
```

#### L35 — alias ListPendingQuery

```ts
export type ListPendingQuery = z.infer<typeof listPendingQuerySchema>;
```

### [src/modules/connectors/connectors.service.ts](../src/modules/connectors/connectors.service.ts)

#### L236 — alias ConfiguredConnector

```ts
type ConfiguredConnector = ConnectorConfigRow & {
  readonly host: string;
  readonly port: number;
  readonly sender_email: string;
};
```

### [src/modules/connectors/emailErrors.ts](../src/modules/connectors/emailErrors.ts)

#### L30 — interface FailureClassification

```ts
export interface FailureClassification {
  readonly kind: ConnectorErrorKind;
  readonly isTransient: boolean;
  readonly isCredentialFailure: boolean;
  /** O servidor pode ter aceito a mensagem; não reenviar automaticamente. */
  readonly isAmbiguous?: boolean;
}
```

### [src/modules/connectors/emailOperationExecutor.ts](../src/modules/connectors/emailOperationExecutor.ts)

#### L69 — interface PreparedEmail

```ts
interface PreparedEmail {
  readonly settings: Awaited<ReturnType<typeof settingsOf>>;
  readonly message: {
    readonly to: string;
    readonly subject: string;
    readonly html: string;
    readonly text: string;
  };
}
```

### [src/modules/conversations/conversations.events.ts](../src/modules/conversations/conversations.events.ts)

#### L12 — alias ConversationEvent

```ts
export type ConversationEvent =
  | {
      readonly type: "message.created" | "message.updated" | "message.deleted";
      readonly protocol: string;
      readonly message: ConversationMessageDTO;
    }
  | {
      readonly type: "response.unlocked" | "response.locked";
      readonly protocol: string;
      readonly state: ConversationStateDTO;
      readonly message: ConversationMessageDTO | null;
    }
  | {
      readonly type: "message.delivered" | "message.read";
      readonly protocol: string;
      readonly messageIds: readonly string[];
      readonly userId: string;
      readonly at: string;
    };
```

### [src/modules/conversations/conversations.references.ts](../src/modules/conversations/conversations.references.ts)

#### L23 — interface ReferenceCatalogSource

```ts
export interface ReferenceCatalogSource {
  protocol: string;
  request: InternalRequestRow;
  attachments: readonly RequestAttachmentRow[];
  pendencies: readonly PendingItemRow[];
}
```

### [src/modules/conversations/conversations.repository.ts](../src/modules/conversations/conversations.repository.ts)

#### L14 — interface ConversationContextRow

```ts
export interface ConversationContextRow {
  conversation_id: string;
  request_id: string;
  protocol: string;
  title: string;
  requester_user_id: number | null;
  requester_name: string | null;
  requester_email: string | null;
  responsible_user_id: number | null;
  mapping_assignee_user_id: number | null;
  status_name: string | null;
  status_is_terminal: boolean;
  response_locked: boolean;
}
```

#### L30 — interface ConversationMessageRow

```ts
export interface ConversationMessageRow {
  message_id: string;
  conversation_id: string;
  content: string;
  created_at: Date | string;
  edited_at: Date | string | null;
  deleted_at: Date | string | null;
  deleted_by_user_id: number | null;
  deleted_by_name: string | null;
  deleted_by_avatar_url: string | null;
  deleted_by_kind: ConversationAuthorKind | null;
  author_user_id: number | null;
  author_name: string;
  author_avatar_url: string | null;
  author_kind: ConversationAuthorKind;
  /** A janela do autor é avaliada no relógio do banco, na própria consulta. */
  edit_window_open: boolean;
}
```

#### L49 — alias ConversationDbSource

```ts
export type ConversationDbSource = Knex | Knex.Transaction;
```

#### L52 — interface ConversationReadStateRow

```ts
export interface ConversationReadStateRow {
  last_read_message_id: string;
  read_at: Date | string;
}
```

#### L58 — interface ConversationReceiptRow

```ts
export interface ConversationReceiptRow {
  message_id: string;
  delivered_at: Date | string | null;
  read_at: Date | string | null;
}
```

#### L64 — interface ConversationUnreadRow

```ts
export interface ConversationUnreadRow {
  count: number;
  last_unread_at: Date | string | null;
}
```

#### L70 — interface ConversationMessageReferenceRow

```ts
export interface ConversationMessageReferenceRow {
  message_id: string;
  reference_type: "field" | "attachment" | "pendency";
  target_id: string;
}
```

#### L382 — interface ConversationReceiptTransitions

```ts
export interface ConversationReceiptTransitions {
  readonly deliveredMessageIds: string[];
  readonly readMessageIds: string[];
}
```

### [src/modules/conversations/conversations.schema.ts](../src/modules/conversations/conversations.schema.ts)

#### L226 — alias ConversationSocketClientMessage

```ts
export type ConversationSocketClientMessage = z.infer<typeof conversationSocketClientMessageSchema>;
```

#### L228 — alias MarkConversationReadInput

```ts
export type MarkConversationReadInput = z.infer<typeof markConversationReadSchema>;
```

#### L230 — alias ListConversationQuery

```ts
export type ListConversationQuery = z.infer<typeof listConversationQuerySchema>;
```

### [src/modules/conversations/conversations.service.ts](../src/modules/conversations/conversations.service.ts)

#### L111 — interface ConversationParticipant

```ts
interface ConversationParticipant {
  readonly role: "requester" | "responsible";
  readonly counterpartKind: "requester" | "responsible";
}
```

#### L917 — interface ConversationMessageAuthor

```ts
interface ConversationMessageAuthor {
  readonly authorUserId: number | null;
  readonly authorKind: "requester" | "responsible";
  readonly email: string;
  readonly auditUserId: number | null;
  readonly changeOrigin: "requester" | "admin" | "internal";
  /** Revalida estado/custódia depois do lock da solicitação. */
  readonly revalidate: (context: repository.ConversationContextRow) => void;
}
```

#### L1286 — alias MessageDeletionMode

```ts
type MessageDeletionMode = "delete" | "moderate";
```

### [src/modules/conversations/conversations.websocket.ts](../src/modules/conversations/conversations.websocket.ts)

#### L29 — interface SocketClientState

```ts
interface SocketClientState {
  actor: NamedPermissionActor;
  readonly token: string;
  readonly ipAddress: string | undefined;
  readonly subscriptions: Set<string>;
  /** Serializa a revalidação e a entrega para preservar a ordem dos eventos. */
  deliveryChain: Promise<void>;
  isAlive: boolean;
}
```

#### L39 — interface ConversationWebSocketServer

```ts
export interface ConversationWebSocketServer {
  /** Caminho HTTP que aceita o upgrade. */
  readonly path: string;
  /** Derruba as conexões e para de aceitar upgrades. */
  close(): Promise<void>;
}
```

### [src/modules/DTOs/attachments/AttachmentDownload.dto.ts](../src/modules/DTOs/attachments/AttachmentDownload.dto.ts)

#### L4 — interface AttachmentFileDownload

```ts
export interface AttachmentFileDownload {
  /** Caminho absoluto em disco — uso interno, nunca exposto na resposta. */
  absolutePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  disposition: ContentDispositionType;
}
```

#### L14 — interface AttachmentsArchiveDownload

```ts
export interface AttachmentsArchiveDownload {
  fileName: string;
  content: Buffer;
}
```

### [src/modules/DTOs/auditHistory/AuditHistory.dto.ts](../src/modules/DTOs/auditHistory/AuditHistory.dto.ts)

#### L5 — interface AuditHistoryQuery

```ts
export interface AuditHistoryQuery {
  page?: number;
  limit?: number;
  entityType?: AuditEntityType;
  protocol?: string;
  /** Filtro por usuário (ator). */
  actorId?: number;
  /** Data inicial (YYYY-MM-DD), inclusiva, no fuso comercial. */
  from?: string;
  /** Data final (YYYY-MM-DD), inclusiva, no fuso comercial. */
  to?: string;
  /** Busca parcial pelo nome do usuário (ator). */
  user?: string;
  /** Ação composta exata — ex.: "request.status_change". */
  actionType?: string;
  /** Busca textual em ator, ação, entidade, protocolo e nota. */
  search?: string;
  /** Ordenação por data do evento. Padrão: `desc`. */
  order?: "asc" | "desc";
}
```

#### L27 — alias AuditHistoryFilters

```ts
export type AuditHistoryFilters = Pick<
  AuditHistoryQuery,
  "entityType" | "actorId" | "from" | "to" | "user" | "actionType" | "search" | "order"
>;
```

#### L32 — interface AuditActor

```ts
export interface AuditActor {
  /** `requester` identifica a ação anônima (sem conta) do Solicitante. */
  kind: "system" | "user" | "requester";
  userId: number | null;
  displayName: string | null;
  /**
   * Snapshot do Perfil do ator no momento do evento. `null` em ações de
   * sistema e em eventos anteriores ao snapshot — nunca inferido do nome.
   */
  profile: ProfileReference | null;
}
```

#### L44 — interface AuditHistorySummary

```ts
export interface AuditHistorySummary {
  audit_id: number;
  /** Valor persistido em `audit_history.entity_type`; histórico pode estar fora do catálogo. */
  entity_type: string;
  entity_type_label: string;
  action_type: string; // histórico pode conter ações fora do catálogo atual
  actor: AuditActor;
  occurred_at: string;
}
```

#### L54 — interface AuditHistoryDetail

```ts
export interface AuditHistoryDetail {
  audit_id: number;
  /** Valor persistido em `audit_history.entity_type`; histórico pode estar fora do catálogo. */
  entity_type: string;
  entity_id: string;
  action_type: string;
  actor: AuditActor;
  previous_value: string | null;
  new_value: string | null;
  /** Justificativa interna da transição. */
  note: string | null;
  /** Snapshot do retorno público da transição (nunca concatenado em `note`). */
  last_technical_message: string | null;
  /** Reunião legada arquivada na reabertura, quando havia apenas projeção vigente. */
  previous_meeting?: { scheduledFor: string | null; link: string | null };
  ip_address: string | null;
  /** Valor persistido em `audit_history.change_origin`; histórico pode estar fora de `ChangeOrigin`. */
  change_origin: string | null;
  /** Chaves exigidas e ausentes nas recusas; vazio nas demais ações. */
  denied_permission_keys: string[];
  occurred_at: string;
}
```

#### L77 — interface AuditActorOption

```ts
export interface AuditActorOption {
  userId: number;
  displayName: string | null;
}
```

#### L82 — interface AuditHistoryListResponse

```ts
export interface AuditHistoryListResponse {
  items: AuditHistorySummary[];
  total: number;
  page: number;
  limit: number;
  /** Atores distintos presentes na trilha visível (respeitam filtros e custódia). */
  actors: AuditActorOption[];
}
```

#### L91 — interface AuditLogExportRow

```ts
export interface AuditLogExportRow {
  audit_id: number;
  occurred_at: string;
  entity_type: string;
  action_type: string;
  actor_name: string | null;
  entity_id: string;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  last_technical_message: string | null;
  ip_address: string | null;
  change_origin: string | null;
}
```

#### L106 — alias StatusTimeResponse

```ts
export type StatusTimeResponse = {
  protocol: string;
  calculatedAt: string;
  intervals: StatusTimeInterval[];
  totalsByStatus: StatusTimeByStatus[];
  totalActiveMilliseconds: number;
  totalPausedMilliseconds: number;
};
```

### [src/modules/DTOs/auth/ChangePasswordRequest.dto.ts](../src/modules/DTOs/auth/ChangePasswordRequest.dto.ts)

#### L1 — interface ChangePasswordRequest

```ts
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}
```

### [src/modules/DTOs/auth/ChangePasswordResponse.dto.ts](../src/modules/DTOs/auth/ChangePasswordResponse.dto.ts)

#### L3 — interface ChangePasswordResponseDTO

```ts
export interface ChangePasswordResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  profile: ProfileReference;
  mustChangePassword: boolean;
}
```

### [src/modules/DTOs/auth/LoginRequest.dto.ts](../src/modules/DTOs/auth/LoginRequest.dto.ts)

#### L1 — interface LoginRequestDTO

```ts
export interface LoginRequestDTO {
  email: string;
  password: string;
}
```

### [src/modules/DTOs/auth/LoginResponse.dto.ts](../src/modules/DTOs/auth/LoginResponse.dto.ts)

#### L3 — interface LoginResponseDTO

```ts
export interface LoginResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  profile: SessionProfileReference;
  mustChangePassword: boolean;
}
```

### [src/modules/DTOs/auth/MeResponse.dto.ts](../src/modules/DTOs/auth/MeResponse.dto.ts)

#### L5 — interface MeResponseDTO

```ts
export interface MeResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  profile: ProfileReference;
  mustChangePassword: boolean;
  /** Lista efetiva do Perfil vigente, na ordem do catálogo de Permissões (§ 8). */
  permissions: EffectivePermission[];
  /** Janela de inatividade vigente e relógio do servidor (RF23). */
  session: SessionInfoDTO;
}
```

### [src/modules/DTOs/auth/SessionInfo.dto.ts](../src/modules/DTOs/auth/SessionInfo.dto.ts)

#### L8 — interface SessionInfoDTO

```ts
export interface SessionInfoDTO {
  idleTimeoutSeconds: number;
  warningBeforeSeconds: number;
  expiresAt: string;
  serverTime: string;
}
```

### [src/modules/DTOs/connectors/EmailConnector.dto.ts](../src/modules/DTOs/connectors/EmailConnector.dto.ts)

#### L3 — alias ConnectorState

```ts
export type ConnectorState = "inactive" | "active" | "error" | "invalid";
```

#### L6 — alias ConnectorErrorKind

```ts
export type ConnectorErrorKind = "auth" | "configuration" | "provider" | "transient";
```

#### L8 — interface EmailConnectorConfigDto

```ts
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
```

#### L29 — interface UpdateEmailConfigInput

```ts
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
```

### [src/modules/DTOs/connectors/PendingEmailOperation.dto.ts](../src/modules/DTOs/connectors/PendingEmailOperation.dto.ts)

#### L12 — alias OperationStatus

```ts
export type OperationStatus = (typeof OPERATION_STATUSES)[number];
```

#### L43 — alias DeliveryAttemptStatus

```ts
export type DeliveryAttemptStatus = (typeof DELIVERY_ATTEMPT_STATUSES)[number];
```

#### L45 — interface OperationOutcome

```ts
export interface OperationOutcome {
  readonly status: DeliveryAttemptStatus;
  readonly error: string | null;
  readonly providerMessageId: string | null;
}
```

#### L51 — interface PendingOperationDto

```ts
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
```

### [src/modules/DTOs/conversations/Conversation.dto.ts](../src/modules/DTOs/conversations/Conversation.dto.ts)

#### L1 — alias ConversationAuthorKind

```ts
export type ConversationAuthorKind = "responsible" | "requester" | "system";
```

#### L4 — interface ConversationAuthorDTO

```ts
export interface ConversationAuthorDTO {
  id: string;
  name: string;
  avatarUrl: string | null;
  kind: ConversationAuthorKind;
}
```

#### L11 — alias ConversationReferenceType

```ts
export type ConversationReferenceType = "field" | "attachment" | "pendency";
```

#### L18 — interface ConversationReferenceDTO

```ts
export interface ConversationReferenceDTO {
  type: ConversationReferenceType;
  targetId: string;
  name: string;
  value: string | null;
  available: boolean;
  downloadUrl: string | null;
}
```

#### L28 — interface ConversationReferenceInput

```ts
export interface ConversationReferenceInput {
  type: ConversationReferenceType;
  targetId: string;
}
```

#### L34 — interface ConversationAttachmentDTO

```ts
export interface ConversationAttachmentDTO {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  origin: "conversation";
  canDownload: true;
  downloadUrl: string;
}
```

#### L45 — interface ConversationMessageDTO

```ts
export interface ConversationMessageDTO {
  id: string;
  content: string | null;
  author: ConversationAuthorDTO;
  createdAt: string;
  editedAt: string | null;
  deletedAt: string | null;
  deletedBy: ConversationAuthorDTO | null;
  attachments: ConversationAttachmentDTO[];
  references: ConversationReferenceDTO[];
}
```

#### L58 — interface ConversationUnreadDTO

```ts
export interface ConversationUnreadDTO {
  count: number;
  hasUnread: boolean;
  lastUnreadAt: string | null;
}
```

#### L65 — interface ConversationReceiptDTO

```ts
export interface ConversationReceiptDTO {
  messageId: string;
  deliveredAt: string | null;
  readAt: string | null;
}
```

#### L72 — interface ConversationStateDTO

```ts
export interface ConversationStateDTO {
  responseLocked: boolean;
  awaitingResponsible: boolean;
  isTerminal: boolean;
}
```

#### L79 — interface ConversationResponseDTO

```ts
export interface ConversationResponseDTO {
  protocol: string;
  state: ConversationStateDTO;
  items: ConversationMessageDTO[];
  referenceCatalog: ConversationReferenceDTO[];
  unread: ConversationUnreadDTO;
  receipts: ConversationReceiptDTO[];
  nextCursor: string | null;
  /** Cursor da Mensagem mais nova; use em `GET ...?after=` no polling. */
  pollCursor: string | null;
}
```

#### L92 — interface ConversationReadResponseDTO

```ts
export interface ConversationReadResponseDTO {
  unread: ConversationUnreadDTO;
}
```

#### L97 — interface ConversationStateResponseDTO

```ts
export interface ConversationStateResponseDTO {
  protocol: string;
  state: ConversationStateDTO;
}
```

### [src/modules/DTOs/exportPresets/ExportPreset.dto.ts](../src/modules/DTOs/exportPresets/ExportPreset.dto.ts)

#### L3 — interface ExportPresetDto

```ts
export interface ExportPresetDto {
  id: number;
  resource: ExportResource;
  name: string;
  config: ExportPresetConfig;
  createdAt: string;
  updatedAt: string;
}
```

### [src/modules/DTOs/internalNotes/InternalNotes.dto.ts](../src/modules/DTOs/internalNotes/InternalNotes.dto.ts)

#### L9 — interface TimelineActorDTO

```ts
export interface TimelineActorDTO {
  id: string;
  name: string;
  /**
   * Snapshot do Perfil no momento do registro. `null` quando o evento não
   * guardou Perfil; em notas antigas, `id` é `null` porque só o nome foi
   * preservado — nunca inferido do nome.
   */
  profile: ProfileSnapshot | null;
}
```

#### L20 — interface TimelineNote

```ts
export interface TimelineNote {
  type: "note";
  id: string;
  content: string;
  createdAt: string;
  author: TimelineActorDTO;
}
```

#### L28 — interface TimelineEvent

```ts
export interface TimelineEvent {
  type: "event";
  id: string;
  action: TimelineEventAction;
  text: string;
  occurredAt: string;
  actor: TimelineActorDTO | null;
  changeOrigin: TimelineChangeOrigin;
  /** Justificativa interna da transição (nunca o retorno público). */
  justification?: string | null;
  /**
   * Snapshot do retorno público da própria transição — populado **somente**
   * em `request.status_change` de destino público; `null`/ausente nos demais.
   */
  lastTechnicalMessage?: string | null;
}
```

#### L45 — alias TimelineItem

```ts
export type TimelineItem = TimelineNote | TimelineEvent;
```

#### L47 — interface TriageHistoryEntry

```ts
export interface TriageHistoryEntry {
  triage: TriageAssessment;
  occurredAt: string;
}
```

#### L52 — interface MappingHistoryEntry

```ts
export interface MappingHistoryEntry {
  mapping: MappingResponseDTO;
  occurredAt: string;
}
```

#### L57 — interface InternalNotesResponse

```ts
export interface InternalNotesResponse {
  items: TimelineItem[];
  nextCursor: string | null;
  unseenCount: number;
  triages: TriageHistoryEntry[];
  mappings: MappingHistoryEntry[];
}
```

#### L65 — interface CreateInternalNoteRequest

```ts
export interface CreateInternalNoteRequest {
  content: string;
}
```

#### L69 — interface MarkInternalNotesReadRequest

```ts
export interface MarkInternalNotesReadRequest {
  lastReadNoteId: string;
}
```

### [src/modules/DTOs/notifications/Notifications.dto.ts](../src/modules/DTOs/notifications/Notifications.dto.ts)

#### L7 — interface NotificationItem

```ts
export interface NotificationItem {
  id: string;
  type: NotificationEventType;
  payload: NotificationPayload;
  readAt: string | null;
  createdAt: string;
}
```

#### L15 — interface NotificationListResponse

```ts
export interface NotificationListResponse {
  items: NotificationItem[];
  /** Cursor opaco para a próxima página; `null` na última. */
  nextCursor: string | null;
}
```

#### L21 — interface NotificationUnreadCountResponse

```ts
export interface NotificationUnreadCountResponse {
  unreadCount: number;
}
```

#### L25 — interface NotificationMarkReadResponse

```ts
export interface NotificationMarkReadResponse {
  id: string;
  readAt: string;
}
```

#### L30 — interface NotificationMarkAllReadResponse

```ts
export interface NotificationMarkAllReadResponse {
  markedRead: number;
}
```

### [src/modules/DTOs/pendingItems/PendingItems.dto.ts](../src/modules/DTOs/pendingItems/PendingItems.dto.ts)

#### L23 — interface PendingItem

```ts
export interface PendingItem {
  id: string;
  protocol: string;
  batchId: string;
  type: PendingItemType;
  field: PendingFieldRef | null;
  comment: string;
  status: PendencyStatus;
  correctedValue: PendingFieldValue;
  responseText: string | null;
  responseAttachments: InternalAttachment[];
  deadline?: string | null;
  createdAt: string;
  respondedAt: string | null;
  validatedAt: string | null;
}
```

#### L40 — interface CreatePendingItemsBody

```ts
export interface CreatePendingItemsBody {
  observation?: string;
  requestAttachment?: boolean;
  items?: Array<{ fieldKey: string; comment: string }>;
}
```

#### L46 — interface CreatePendingItemsResponse

```ts
export interface CreatePendingItemsResponse {
  batchId: string;
  requestAttachment: boolean;
  items: PendingItem[];
}
```

#### L57 — interface ListPendingItemsResponse

```ts
export interface ListPendingItemsResponse {
  batchId: string | null;
  requestAttachment: boolean;
  items: PendingItem[];
}
```

#### L63 — alias ReviewDecision

```ts
export type ReviewDecision = "validate" | "reopen";
```

#### L65 — alias ReviewPendingItemDecision

```ts
export type ReviewPendingItemDecision =
  | { id: string; decision: "validate"; note?: string }
  | { id: string; decision: "reopen"; comment: string };
```

#### L69 — interface ReviewPendingItemsBody

```ts
export interface ReviewPendingItemsBody {
  batchId: string;
  requestAttachment?: boolean;
  items: ReviewPendingItemDecision[];
}
```

#### L75 — interface ReviewPendingItemsResponse

```ts
export interface ReviewPendingItemsResponse {
  batchId: string;
  items: PendingItem[];
}
```

### [src/modules/DTOs/portalConfig/PortalConfigRequests.dto.ts](../src/modules/DTOs/portalConfig/PortalConfigRequests.dto.ts)

#### L10 — interface UpdateAccessRequest

```ts
export interface UpdateAccessRequest {
  solicitationMode: "PUBLIC" | "AUTHENTICATED";
}
```

#### L15 — interface UpdateIdentityRequest

```ts
export interface UpdateIdentityRequest {
  platformName?: string;
  protocolMask?: string;
}
```

#### L21 — interface UpdateThemeRequest

```ts
export interface UpdateThemeRequest {
  theme: ThemeSection["theme"];
}
```

#### L30 — alias PortalAssetsPatchDto

```ts
export type PortalAssetsPatchDto = Partial<Record<AssetKey, string>> & {
  logoUsePrimaryColor?: boolean;
};
```

#### L35 — interface UpdateCategoriesRequest

```ts
export interface UpdateCategoriesRequest {
  categories: CategoriesSection["categories"];
}
```

#### L40 — interface UpdateStatusesRequest

```ts
export interface UpdateStatusesRequest {
  statuses: StatusesSection["statuses"];
}
```

#### L45 — interface UpdatePrioritizationWeightsRequest

```ts
export interface UpdatePrioritizationWeightsRequest {
  prioritizationWeights: PrioritizationWeightsSection["prioritizationWeights"];
}
```

### [src/modules/DTOs/portalConfig/PortalConfigResponse.dto.ts](../src/modules/DTOs/portalConfig/PortalConfigResponse.dto.ts)

#### L2 — alias PortalConfigResponse

```ts
export type PortalConfigResponse = import("../../../shared/types/portalConfig.ts").PortalConfig;
```

### [src/modules/DTOs/prioritization/PrioritizationRequests.dto.ts](../src/modules/DTOs/prioritization/PrioritizationRequests.dto.ts)

#### L4 — interface EvaluatePrioritizationRequest

```ts
export interface EvaluatePrioritizationRequest {
  notes: Record<string, number>;
  justification?: string;
}
```

#### L10 — interface SuggestPrioritizationRequest

```ts
export interface SuggestPrioritizationRequest {
  triageDraft?: {
    preliminaryComplexity?: string;
  };
}
```

#### L17 — interface EvaluationSnapshot

```ts
export interface EvaluationSnapshot {
  notes: Record<string, number>;
  score: number;
  classification: Classification;
}
```

### [src/modules/DTOs/prioritization/PrioritizationResponse.dto.ts](../src/modules/DTOs/prioritization/PrioritizationResponse.dto.ts)

#### L4 — interface CriterionResponse

```ts
export interface CriterionResponse {
  id: string;
  name: string;
  weight: number;
}
```

#### L11 — interface ListCriteriaResponse

```ts
export interface ListCriteriaResponse {
  criteria: CriterionResponse[];
}
```

#### L16 — interface EvaluatePrioritizationResponse

```ts
export interface EvaluatePrioritizationResponse {
  protocol: string;
  score: number;
  classification: Classification;
  calculatedAt: string;
  calculatedBy: number;
}
```

#### L25 — alias SignalField

```ts
export type SignalField =
  | "operationalImpact"
  | "perceivedCriticality"
  | "hasManualControls"
  | "desiredDeadline"
  | "executionFrequency"
  | "approximateVolume"
  | "peopleInvolved"
  | "estimatedMonthlyEffort"
  | "averageDuration"
  | "dependsOnOtherAreas"
  | "requestType"
  | "clientImpact"
  | "mainRisks"
  | "otherAreasDetail"
  | "justification"
  | "preliminaryComplexity"
  | "processSteps"
  | "systemsUsed";
```

#### L46 — alias SuggestionNote

```ts
export type SuggestionNote = 1 | 2 | 3 | 4 | 5;
```

#### L49 — interface PrioritizationSuggestionSource

```ts
export interface PrioritizationSuggestionSource {
  field: SignalField;
  weight: number;
  score: SuggestionNote;
  isDefault: boolean;
}
```

#### L57 — interface PrioritizationSuggestedCriterion

```ts
export interface PrioritizationSuggestedCriterion {
  id: string;
  name: string;
  weight: number;
  note: SuggestionNote;
  isDefault: boolean;
  sources: PrioritizationSuggestionSource[];
}
```

#### L67 — interface PrioritySuggestion

```ts
export interface PrioritySuggestion {
  notes: Record<string, number>;
  score: number;
  maxScore: number;
  classification: Classification;
  justification: string;
  rulesVersion: string;
  criteria: PrioritizationSuggestedCriterion[];
}
```

#### L78 — interface SuggestPrioritizationResponse

```ts
export interface SuggestPrioritizationResponse {
  protocol: string;
  suggestion: PrioritySuggestion;
}
```

### [src/modules/DTOs/profiles/Profiles.dto.ts](../src/modules/DTOs/profiles/Profiles.dto.ts)

#### L8 — interface ProfilePermissionInput

```ts
export interface ProfilePermissionInput {
  key: string;
  custody: Custody;
}
```

#### L14 — interface ProfileDTO

```ts
export interface ProfileDTO {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  /** `true` apenas no próprio Perfil Admin Root (contrato RBAC § 4.2). */
  isRoot: boolean;
  isAssignableTriage: boolean;
  isAssignableMapping: boolean;
  /** Contas vinculadas — todas, inclusive inativas (guarda de desativação). */
  userCount: number;
  /** Composição efetiva na ordem do catálogo. */
  permissions: EffectivePermission[];
}
```

#### L30 — interface PermissionCatalogEntryDTO

```ts
export interface PermissionCatalogEntryDTO {
  key: PermissionKey;
  custodyType: "global" | "custodial";
  allowedCustodies: readonly Custody[];
  dependencies: readonly PermissionKey[];
}
```

#### L38 — interface PermissionCatalogResponse

```ts
export interface PermissionCatalogResponse {
  /** As 44 chaves na ordem de referência da matriz. */
  permissions: PermissionCatalogEntryDTO[];
  /** Predicados de Atribuibilidade por etapa (flag + chaves de trabalho). */
  assignabilityPredicates: {
    triage: readonly PermissionKey[];
    mapping: readonly PermissionKey[];
  };
}
```

#### L49 — interface CreateProfileRequest

```ts
export interface CreateProfileRequest {
  name: string;
  description?: string | null;
  isAssignableTriage?: boolean;
  isAssignableMapping?: boolean;
  permissions: ProfilePermissionInput[];
}
```

#### L58 — interface UpdateProfileRequest

```ts
export interface UpdateProfileRequest {
  name?: string;
  description?: string | null;
  isAssignableTriage?: boolean;
  isAssignableMapping?: boolean;
  permissions?: ProfilePermissionInput[];
}
```

#### L67 — interface ChangeProfileStatusRequest

```ts
export interface ChangeProfileStatusRequest {
  isActive: boolean;
}
```

#### L72 — interface DuplicateProfileRequest

```ts
export interface DuplicateProfileRequest {
  name: string;
  description?: string | null;
}
```

#### L78 — interface ChangeProfileStatusResponse

```ts
export interface ChangeProfileStatusResponse {
  id: string;
  isActive: boolean;
}
```

### [src/modules/DTOs/queue/mapping.dto.ts](../src/modules/DTOs/queue/mapping.dto.ts)

#### L9 — alias MappingModality

```ts
export type MappingModality = "REMOTE" | "IN_PERSON";
```

#### L12 — alias MappingAppointmentStatus

```ts
export type MappingAppointmentStatus = "SCHEDULED" | "CONFIRMED" | "CANCELLED" | "RESCHEDULED";
```

#### L15 — alias MappingAppointmentEventAction

```ts
export type MappingAppointmentEventAction = "CREATED" | "CONFIRMED" | "CANCELLED" | "RESCHEDULED";
```

#### L22 — interface MappingParticipant

```ts
export interface MappingParticipant {
  id: string | null;
  name: string;
  email: string;
}
```

#### L33 — interface MappingParticipantInput

```ts
export interface MappingParticipantInput {
  id?: string;
  name: string;
  email: string;
}
```

#### L40 — interface MappingValues

```ts
export interface MappingValues {
  scheduledFor: string | null;
  durationMinutes: number | null;
  modality: MappingModality | null;
  meetingLink: string | null;
  location: string | null;
  notes: string | null;
}
```

#### L50 — interface ResolvedParticipant

```ts
export interface ResolvedParticipant {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L66 — interface MappingAssignee

```ts
export interface MappingAssignee {
  id: string;
  userId: string;
  name: string;
  email: string;
  jobTitle: string | null;
}
```

#### L78 — interface MappingResponseDTO

```ts
export interface MappingResponseDTO {
  protocol: string;
  id: string | null;
  targetStatus: number | null;
  scheduledFor: string | null;
  durationMinutes: number | null;
  modality: MappingModality | null;
  meetingLink: string | null;
  location: string | null;
  participants: MappingParticipant[];
  notes: string | null;
  justification?: string | null;
  lastTechnicalMessage?: string | null;
  mappingAssignee: MappingAssignee | null;
  appointmentStatus: MappingAppointmentStatus | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  rescheduledFromId: string | null;
  rescheduledAt: string | null;
  rescheduleReason: string | null;
}
```

#### L106 — interface MappingAppointment

```ts
export interface MappingAppointment {
  id: string;
  status: MappingAppointmentStatus;
  scheduledFor: string;
  durationMinutes: number;
  modality: MappingModality;
  meetingLink: string | null;
  location: string | null;
  participants: MappingParticipant[];
  notes: string | null;
  mappingAssignee: MappingAssignee | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  rescheduledFromId: string | null;
  rescheduledAt: string | null;
  rescheduleReason: string | null;
  createdAt: string;
  updatedAt: string | null;
}
```

#### L128 — interface MappingAppointmentHistoryEntry

```ts
export interface MappingAppointmentHistoryEntry {
  id: string;
  appointmentId: string;
  action: MappingAppointmentEventAction;
  scheduledFor: string | null;
  reason: string | null;
  actor: {
    id: string | null;
    name: string | null;
  } | null;
  occurredAt: string;
}
```

#### L142 — interface MappingAppointmentsResponseDTO

```ts
export interface MappingAppointmentsResponseDTO {
  protocol: string;
  appointments: MappingAppointment[];
  history: MappingAppointmentHistoryEntry[];
}
```

#### L149 — interface CreateMappingAppointmentPayload

```ts
export interface CreateMappingAppointmentPayload {
  scheduledFor: string;
  durationMinutes: number;
  modality: MappingModality;
  meetingLink?: string | null;
  location?: string | null;
  participants?: MappingParticipantInput[];
  notes?: string | null;
  mappingAssigneeId?: string | null;
}
```

#### L161 — interface CancelMappingAppointmentPayload

```ts
export interface CancelMappingAppointmentPayload {
  reason: string;
}
```

#### L169 — interface RescheduleMappingAppointmentPayload

```ts
export interface RescheduleMappingAppointmentPayload {
  scheduledFor: string;
  durationMinutes?: number;
  modality?: MappingModality;
  meetingLink?: string | null;
  location?: string | null;
  participants?: MappingParticipantInput[];
  notes?: string | null;
  mappingAssigneeId?: string | null;
  reason?: string;
}
```

#### L195 — interface MappingPayloadDTO

```ts
export interface MappingPayloadDTO {
  id?: string;
  /** UUID de `details_professional.professional_id`; validado por `mapping.schemas.ts`. */
  mappingAssigneeId?: string | null;
  scheduledFor?: string | null;
  durationMinutes?: number | null;
  modality?: MappingModality | null;
  meetingLink?: string | null;
  location?: string | null;
  participants?: MappingParticipantInput[];
  notes?: string | null;
  completeMapping: boolean;
  targetStatus?: number;
  justification?: string;
  lastTechnicalMessage?: string | null;
}
```

#### L212 — alias MappingActor

```ts
export type MappingActor = PermissionActor;
```

### [src/modules/DTOs/queue/queue.dto.ts](../src/modules/DTOs/queue/queue.dto.ts)

#### L7 — interface FindQueueParams

```ts
export interface FindQueueParams extends QueueFilterQuery, QueueSortQuery {
  /**
   * Escopo de visibilidade por usuário (issue #102). Quando definido, restringe
   * o resultado às solicitações em que o usuário é responsável — de triagem ou
   * de mapeamento. `undefined` = sem restrição (`queue:read` em `all`).
   */
  scopedUserId?: number;
  /**
   * Custódia de `internal_note:read` aplicada somente à correspondência em
   * notas. `undefined` = sem restrição (`internal_note:read` em `all`).
   */
  noteCustodianUserId?: number;
  limit: number;
  offset: number;
}
```

### [src/modules/DTOs/reports/Dashboard.dto.ts](../src/modules/DTOs/reports/Dashboard.dto.ts)

#### L4 — alias DashboardSituation

```ts
export type DashboardSituation = "open" | "closed" | "overdue" | "unassigned";
```

#### L11 — alias DashboardPriorityFilter

```ts
export type DashboardPriorityFilter = number | "unassigned";
```

#### L13 — interface DashboardQuery

```ts
export interface DashboardQuery {
  from?: string;
  to?: string;
  situation?: DashboardSituation;
  statusId?: number;
  categoryId?: number;
  priorityId?: DashboardPriorityFilter;
}
```

#### L22 — interface DashboardSummary

```ts
export interface DashboardSummary {
  total: number;
  open: number;
  closed: number;
  overdue: number | null;
  unassigned: number;
}
```

#### L30 — interface DashboardPeriod

```ts
export interface DashboardPeriod {
  startAt: string;
  endAt: string;
  granularity: "day" | "week" | "month";
}
```

#### L36 — interface DashboardSettings

```ts
export interface DashboardSettings {
  slaAlertWindowMs: number | null;
  inactivityThresholdMs: number;
}
```

#### L41 — interface DashboardOverview

```ts
export interface DashboardOverview {
  created: number;
  completed: number;
  overdue: number | null;
}
```

#### L47 — interface DashboardServiceTimes

```ts
export interface DashboardServiceTimes {
  averageHandlingMs: number | null;
  averageFirstResponseMs: number | null;
  averageResolutionMs: number | null;
}
```

#### L53 — interface DashboardOperational

```ts
export interface DashboardOperational {
  backlog: number;
  backlogAtStart: number;
  resolutionRate: number | null;
  unassigned: number;
  stale: number;
  unreconstructableStatusAtStart: number;
  unreconstructableStatusAtEnd: number;
}
```

#### L63 — interface DashboardStrategic

```ts
export interface DashboardStrategic {
  inflowVsCompletion: Array<{ period: string; created: number; completed: number }>;
  statusAtPeriodEnd: Array<{
    id: number;
    name: string;
    tone: StatusTone;
    closesRequest: boolean;
    count: number;
  }>;
  priorityCreated: Array<{
    id: number | null;
    label: RequestPriority | "Não priorizada";
    count: number;
  }>;
  categoryPareto: Array<{
    id: number;
    name: string;
    count: number;
    share: number;
    cumulativeShare: number;
  }>;
}
```

#### L86 — interface DashboardStatusMetric

```ts
export interface DashboardStatusMetric {
  id: number;
  name: string;
  count: number;
  tone: StatusTone;
  /**
   * Nome legado de `statuses.is_terminal` (ver `docs/rules/reports.md`).
   * O Motor de Status v4 expõe o mesmo conceito como `isTerminal` em
   * `PortalStatus`; mantido por compatibilidade do contrato do dashboard.
   */
  closesRequest: boolean;
}
```

#### L99 — interface DashboardPriorityMetric

```ts
export interface DashboardPriorityMetric {
  id: number | null;
  label: RequestPriority | "Não priorizada";
  count: number;
}
```

#### L105 — interface DashboardFilterOptions

```ts
export interface DashboardFilterOptions {
  statuses: Array<{ id: number; name: string }>;
  categories: Array<{ id: number; name: string }>;
  priorities: Array<{ id: number; label: RequestPriority }>;
}
```

#### L111 — interface DashboardCategoryMetric

```ts
export interface DashboardCategoryMetric {
  id: number;
  name: string;
  count: number;
}
```

#### L117 — interface DashboardTrendPoint

```ts
export interface DashboardTrendPoint {
  period: string;
  count: number;
}
```

#### L122 — interface DashboardResponse

```ts
export interface DashboardResponse {
  filters: {
    from: string | null;
    to: string | null;
    situation: DashboardSituation | null;
    statusId: number | null;
    categoryId: number | null;
    priorityId: DashboardPriorityFilter | null;
  };
  filterOptions: DashboardFilterOptions;
  summary: DashboardSummary;
  period: DashboardPeriod;
  settings: DashboardSettings;
  overview: DashboardOverview;
  sla: null;
  serviceTimes: DashboardServiceTimes;
  operational: DashboardOperational;
  strategic: DashboardStrategic;
  byStatus: DashboardStatusMetric[];
  byPriority: DashboardPriorityMetric[];
  byCategory: DashboardCategoryMetric[];
  openedOverTime: DashboardTrendPoint[];
}
```

### [src/modules/DTOs/reports/QueueExport.dto.ts](../src/modules/DTOs/reports/QueueExport.dto.ts)

#### L1 — interface QueueExportRow

```ts
export interface QueueExportRow {
  protocol: string;
  createdAt: string | Date;
  area: string | null;
  processName: string;
  category: string;
  status: string;
  priority: string | null;
  assignee: string | null;
  mappingScheduledFor: string | Date | null;
  updatedAt: string | Date;
  internalNotes: string | null;
  completedAt: string | Date | null;
}
```

#### L16 — interface QueueCsvExport

```ts
export interface QueueCsvExport {
  content: string;
  filename: string;
}
```

### [src/modules/DTOs/reports/RequestPdfExport.dto.ts](../src/modules/DTOs/reports/RequestPdfExport.dto.ts)

#### L1 — interface RequestExportRow

```ts
export interface RequestExportRow {
  title: string;
}
```

#### L5 — interface RequestPdfExport

```ts
export interface RequestPdfExport {
  protocol: string;
}
```

### [src/modules/DTOs/reports/SlaReport.dto.ts](../src/modules/DTOs/reports/SlaReport.dto.ts)

#### L3 — alias SlaReportMode

```ts
export type SlaReportMode = "pause" | "wait" | "close_cycle" | "close_cycle_wait";
```

#### L4 — alias SlaReportPriorityFilter

```ts
export type SlaReportPriorityFilter = number | "unassigned";
```

#### L5 — alias SlaReportFilterOptions

```ts
export type SlaReportFilterOptions = Pick<DashboardFilterOptions, "categories" | "priorities">;
```

#### L7 — interface SlaReportQuery

```ts
export interface SlaReportQuery {
  from?: string;
  to?: string;
  categoryId?: number;
  priorityId?: SlaReportPriorityFilter;
}
```

#### L14 — interface SlaReportTimeStats

```ts
export interface SlaReportTimeStats {
  completedCount: number;
  averageMs: number | null;
  p90Ms: number | null;
}
```

#### L20 — interface SlaReportOldestItem

```ts
export interface SlaReportOldestItem {
  protocol: string;
  statusId: number;
  statusName: string;
  enteredAt: string;
  ageMs: number;
}
```

#### L28 — interface SlaReportCurrent

```ts
export interface SlaReportCurrent {
  count: number;
  averageAgeMs: number | null;
  oldest: SlaReportOldestItem[];
}
```

#### L34 — interface SlaReportStageRow

```ts
export interface SlaReportStageRow {
  stageId: 1 | 2 | 3 | 4 | 5;
  stageKey: "assignment" | "triage" | "mapping" | "development" | "homologation";
  nextStageId: 2 | 3 | null;
  timeStats: SlaReportTimeStats;
  current: SlaReportCurrent;
  sla: null;
}
```

#### L43 — interface SlaReportStatusRow

```ts
export interface SlaReportStatusRow {
  statusId: number;
  statusName: string;
  slaMode: SlaReportMode;
  timeStats: SlaReportTimeStats;
  current: SlaReportCurrent;
}
```

#### L51 — interface SlaReportResponse

```ts
export interface SlaReportResponse {
  calculatedAt: string;
  timeBasis: "calendar";
  filters: {
    from: string | null;
    to: string | null;
    categoryId: number | null;
    priorityId: SlaReportPriorityFilter | null;
  };
  filterOptions: SlaReportFilterOptions;
  population: {
    requestCount: number;
    unreconstructableCount: number;
  };
  stages: SlaReportStageRow[];
  nonStageStatuses: SlaReportStatusRow[];
  sla: null;
}
```

### [src/modules/DTOs/requests/RequestInternalDetail.dto.ts](../src/modules/DTOs/requests/RequestInternalDetail.dto.ts)

#### L27 — interface Assignee

```ts
export interface Assignee {
  /** `details_professional.user_id` serializado, ou `null` quando ausente. */
  id: string | null;
  name: string;
  email: string | null;
}
```

#### L34 — interface Prioritization

```ts
export interface Prioritization {
  score: number | null; // 10–50 (RN-007/RN-008, issue #51); null até ser avaliado
  maxScore: 50; // escala normalizada fixa — fonte: prioritization_evaluations
  label: string | null; // classificação RN-008 (ex.: "Alta"); null sem avaliação
}
```

#### L40 — interface Meeting

```ts
export interface Meeting {
  scheduledFor: string;
  link: string | null;
}
```

#### L45 — interface RequestInternalDetailDTO

```ts
export interface RequestInternalDetailDTO {
  protocol: string;
  status: string; // nome configurável — contrato define string
  duplicateOfProtocol: string | null;
  duplicateProtocols: string[];
  priority: RequestPriority | null; // domínio fechado (REQUEST_PRIORITIES)
  prioritization: Prioritization;
  assignee: Assignee | null;
  mappingAssignee?: Assignee | null;
  correctionAlert: CorrectionAlert | null;
  pendingSummary: PendingSummary;
  unread: UnreadState;

  requester: RequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
  schedulePreferences: string[] | null;
  mappingDate: string | null;
  meeting: Meeting | null;

  attachments: InternalAttachment[];
  openedAt: string; // ISO datetime UTC
  lastUpdate: string; // ISO datetime UTC
  internalObservations: string | null;
}
```

### [src/modules/DTOs/requests/RequestRequests.dto.ts](../src/modules/DTOs/requests/RequestRequests.dto.ts)

#### L11 — interface CreateRequestPayload

```ts
export interface CreateRequestPayload {
  requester: RequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
  schedulePreferences?: SchedulePreferences; // até 3 horários
}
```

#### L22 — interface UpdateRequesterBlock

```ts
export interface UpdateRequesterBlock {
  area: string;
  department?: string;
  manager: string;
  additionalContact?: string;
}
```

#### L32 — interface UpdateInternalRequestPayload

```ts
export interface UpdateInternalRequestPayload {
  requester: UpdateRequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
}
```

#### L39 — interface UpdateRequesterRequestPayload

```ts
export interface UpdateRequesterRequestPayload extends UpdateInternalRequestPayload {
  schedulePreferences?: SchedulePreferences;
  removeAttachmentIds?: string[];
}
```

#### L44 — interface ListRequestsQuery

```ts
export interface ListRequestsQuery {
  email: string;
  status?: string;
  page: number;
  pageSize: number;
  /**
   * Inclui a foto do solicitante. Só com sessão autenticada: na consulta
   * anônima por e-mail a foto não é exposta (evita associar rosto a e-mail).
   */
  includeRequesterAvatar?: boolean;
}
```

#### L61 — alias ListRequestsInput

```ts
export type ListRequestsInput = Omit<ListRequestsQuery, "email" | "includeRequesterAvatar"> & {
  email?: string;
};
```

#### L70 — interface UpdateStatusResponse

```ts
export interface UpdateStatusResponse {
  protocol: string;
  status: string;
  previous: string;
  next: string;
  lastUpdate: string;
}
```

#### L79 — interface MarkDuplicatePayload

```ts
export interface MarkDuplicatePayload {
  primaryProtocol: string;
}
```

#### L84 — interface MarkDuplicateResponse

```ts
export interface MarkDuplicateResponse {
  protocol: string;
  status: string;
  primaryProtocol: string;
}
```

#### L97 — alias RequestDraftYesNo

```ts
export type RequestDraftYesNo = (typeof REQUEST_DRAFT_YES_NO_VALUES)[number];
```

#### L99 — interface RequestDraftFile

```ts
export interface RequestDraftFile {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}
```

#### L106 — interface RequestDraftIdentification

```ts
export interface RequestDraftIdentification {
  fullName: string;
  corporateEmail: string;
  area: string;
  department: string;
  manager: string;
  additionalContact: string;
}
```

#### L115 — interface RequestDraftDemand

```ts
export interface RequestDraftDemand {
  title: string;
  category: string;
  processName: string;
  requestType: string;
  description: string;
  problem: string;
  justification: string;
  expectedResult: string;
}
```

#### L126 — interface RequestDraftOperational

```ts
export interface RequestDraftOperational {
  processDescription: string;
  processSteps: string;
  systemsUsed: string;
  executionFrequency: string;
  volumetry: string;
  peopleInvolved: string;
  averageExecutionTime: string;
  monthlyEffortHours: string;
  hasManualControls: RequestDraftYesNo;
  hasManualControlsDetail: string;
  mainRisks: string;
  clientImpact: string;
  operationalImpact: OperationalImpact | "";
  desiredDeadline: string;
  perceivedCriticality: RequestPriority | "";
}
```

#### L144 — interface RequestDraftComplementary

```ts
export interface RequestDraftComplementary {
  hasProcessDocumentation: RequestDraftYesNo;
  hasProcessDocumentationDetail: string;
  hasSimilarSolution: RequestDraftYesNo;
  hasSimilarSolutionDetail: string;
  dependsOnOtherAreas: RequestDraftYesNo;
  dependsOnOtherAreasDetail: string;
  handlesRestrictedInfo: RequestDraftYesNo;
  handlesRestrictedInfoDetail: string;
  additionalNotes: string;
  files: RequestDraftFile[];
  preferredSchedule: string[];
}
```

#### L158 — interface RequestDraftPayload

```ts
export interface RequestDraftPayload {
  version: 1;
  identification: RequestDraftIdentification;
  demand: RequestDraftDemand;
  operational: RequestDraftOperational;
  complementary: RequestDraftComplementary;
  currentStep: number;
  completedSteps: number[];
  visitedSteps: number[];
}
```

#### L169 — interface SaveRequestDraftPayload

```ts
export interface SaveRequestDraftPayload {
  draft: RequestDraftPayload;
}
```

#### L173 — interface RequestDraftResponse

```ts
export interface RequestDraftResponse {
  draft: RequestDraftPayload | null;
  updatedAt: string | null;
}
```

### [src/modules/DTOs/requests/RequestResponse.dto.ts](../src/modules/DTOs/requests/RequestResponse.dto.ts)

#### L3 — interface RequestDetail

```ts
export interface RequestDetail {
  protocol: string;
  demandTitle: string;
  processName: string;
  status: RequestStatus;
  assigneeName: string | null;
  openedAt: string;
  estimatedCompletion: string | null;
  mappingDate: string | null;
  meeting: {
    scheduledFor: string;
    link: string | null;
  } | null;
  pendingIssues: string[];
  nextStep: string;
  lastTechnicalMessage: string | null;
  lastUpdate: string;
  conclusion: {
    result: TriageResult;
    justification: string;
  } | null;
}
```

#### L26 — interface CreateRequestResponse

```ts
export interface CreateRequestResponse {
  protocol: string; // "MAAT-8K3P-9X2M" — protocolo único de rastreio,
  // não enumerável (FPE/Feistel sobre o ID interno —
  // Especificação 3.0 §5.2)
  status: RequestStatus; // "Solicitação enviada"
  createdAt: string; // ISO datetime
}
```

#### L36 — interface AssigneeSummary

```ts
export interface AssigneeSummary {
  id: string; // professional_id
  name: string; // users.full_name
  email: string; // users.email
  jobTitle: string | null;
  capacity: number;
}
```

#### L44 — interface AssignRequestResponse

```ts
export interface AssignRequestResponse {
  protocol: string;
  assignee: { id: string; name: string; email: string } | null;
  /** Status após a operação — muda para "Aguardando mapeamento" quando a RN-010 dispara. */
  status: RequestStatus;
}
```

### [src/modules/DTOs/requests/RequestTracking.dto.ts](../src/modules/DTOs/requests/RequestTracking.dto.ts)

#### L21 — alias TrackingMode

```ts
export type TrackingMode = "public" | "authenticated";
```

#### L23 — interface Meeting

```ts
export interface Meeting {
  scheduledFor: string;
  link: string | null;
}
```

#### L28 — interface PublicOperationalImpacts

```ts
export interface PublicOperationalImpacts {
  mainRisks: string;
  clientImpact: string;
  operationalImpact: OperationalImpact;
  perceivedCriticality: RequestPriority;
  desiredDeadline: string;
}
```

#### L36 — interface RequesterOperational

```ts
export interface RequesterOperational extends PublicOperationalImpacts {
  processDescription: string;
  processSteps: string;
  systemsUsed: string;
  executionFrequency: string;
  volumetry: string;
  peopleInvolved: number;
  averageExecutionTime: string;
  monthlyEffortHours: number;
  hasManualControls: false | string;
}
```

#### L48 — interface RequesterAttachment

```ts
export interface RequesterAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  origin: "request" | "pending_item";
  downloadUrl: string;
  canDownload: boolean;
}
```

#### L58 — interface PublicRequestDetails

```ts
export interface PublicRequestDetails {
  protocol: string;
  status: RequestStatus;
  duplicateOfProtocol: string | null;
  openedAt: string;
  lastUpdate: string;
  lastTechnicalMessage: string | null;
  meeting: Meeting | null;
  requester: RequesterBlock;
  demand: DemandBlock;
  impacts: PublicOperationalImpacts;
  attachments: RequesterAttachment[];
}
```

#### L72 — interface RequesterRequestDetails

```ts
export interface RequesterRequestDetails extends Omit<PublicRequestDetails, "impacts"> {
  canCancel: boolean;
  cancelCycleRef?: string;
  canEdit: boolean;
  canReopen: boolean;
  closureRef?: string;
  operational: RequesterOperational;
  complementary?: ComplementaryBlock;
  schedulePreferences: string[] | null;
  mappingDate: string | null;
  attachments: RequesterAttachment[];
}
```

#### L85 — alias TrackingDetailsResponse

```ts
export type TrackingDetailsResponse =
  | { mode: "public"; details: PublicRequestDetails }
  | { mode: "authenticated"; details: RequesterRequestDetails };
```

### [src/modules/DTOs/sla/Sla.dto.ts](../src/modules/DTOs/sla/Sla.dto.ts)

#### L2 — alias SlaPauseReason

```ts
export type SlaPauseReason = "requester" | "third_party";
```

#### L5 — interface SlaPauseStatusSnapshot

```ts
export interface SlaPauseStatusSnapshot {
  /** `null` quando o Status original foi excluído; o nome permanece histórico. */
  statusId: number | null;
  name: string;
}
```

#### L12 — interface SlaPauseActor

```ts
export interface SlaPauseActor {
  userId: number;
  displayName: string;
}
```

#### L18 — interface SlaCurrentPause

```ts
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
```

#### L31 — interface SlaPauseHistoryEntry

```ts
export interface SlaPauseHistoryEntry extends SlaCurrentPause {
  endedAt: string;
  /** Minutos corridos entre abertura e retomada (truncados). */
  durationMinutes: number;
  endedBy: SlaPauseActor | null;
  resumeNote: string | null;
}
```

#### L43 — interface SlaPauseStateResponse

```ts
export interface SlaPauseStateResponse {
  protocol: string;
  isPaused: boolean;
  currentPause: SlaCurrentPause | null;
  history: SlaPauseHistoryEntry[];
  totalPausedMinutes: number;
  calculatedAt: string;
}
```

#### L53 — interface PauseSlaPayload

```ts
export interface PauseSlaPayload {
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName?: string;
  externalProtocol?: string;
}
```

#### L62 — interface ResumeSlaPayload

```ts
export interface ResumeSlaPayload {
  resumeNote?: string;
}
```

### [src/modules/DTOs/sla/SlaPolicy.dto.ts](../src/modules/DTOs/sla/SlaPolicy.dto.ts)

#### L9 — interface SlaStagePolicyDTO

```ts
export interface SlaStagePolicyDTO {
  readonly stageKey: SlaStageKey;
  readonly slaEnabled: boolean;
}
```

#### L14 — interface SlaTargetDTO

```ts
export interface SlaTargetDTO {
  readonly stageKey: SlaTargetStageKey;
  readonly context: SlaAssignmentContext | null;
  readonly priorityId: number;
  readonly targetMinutes: number;
}
```

#### L21 — interface SlaDevelopmentParamsDTO

```ts
export interface SlaDevelopmentParamsDTO {
  readonly defaultHours: number;
  readonly minHours: number;
  readonly maxHours: number;
}
```

#### L27 — interface SlaCalendarIntervalDTO

```ts
export interface SlaCalendarIntervalDTO {
  readonly weekday: number;
  readonly startTime: string;
  readonly endTime: string;
}
```

#### L33 — interface SlaHolidayDTO

```ts
export interface SlaHolidayDTO {
  readonly date: string;
  readonly name: string;
  readonly scope: SlaHolidayScope;
  readonly scopeValue: string | null;
  readonly description: string | null;
}
```

#### L42 — interface SlaTimezoneListResponseDTO

```ts
export interface SlaTimezoneListResponseDTO {
  readonly data: readonly string[];
}
```

#### L46 — interface SlaCalendarDTO

```ts
export interface SlaCalendarDTO {
  readonly timezone: string;
  readonly intervals: SlaCalendarIntervalDTO[];
  readonly holidays: SlaHolidayDTO[];
}
```

#### L52 — interface SlaConsumptionTriggerDTO

```ts
export interface SlaConsumptionTriggerDTO {
  readonly stageKey: SlaStageKey;
  readonly thresholdPercent: number;
}
```

#### L57 — interface SlaPolicyVersionSummaryDTO

```ts
export interface SlaPolicyVersionSummaryDTO {
  readonly versionId: number;
  readonly versionNumber: number;
  readonly state: SlaPolicyState;
  readonly justification: string;
  readonly createdBy: string;
  readonly createdAt: string;
  readonly activatedBy: string | null;
  readonly activatedAt: string | null;
  readonly effectiveFrom: string | null;
  readonly cutoverAt: string | null;
}
```

#### L70 — interface SlaPolicyVersionDTO

```ts
export interface SlaPolicyVersionDTO extends SlaPolicyVersionSummaryDTO {
  readonly stages: SlaStagePolicyDTO[];
  readonly targets: SlaTargetDTO[];
  readonly development: SlaDevelopmentParamsDTO;
  readonly calendar: SlaCalendarDTO;
  readonly consumptionTriggers: SlaConsumptionTriggerDTO[];
}
```

#### L78 — interface SlaPolicyActiveResponseDTO

```ts
export interface SlaPolicyActiveResponseDTO extends SlaPolicyVersionDTO {
  readonly state: "active";
  readonly activatedBy: string;
  readonly activatedAt: string;
  readonly effectiveFrom: string;
  readonly cutoverAt: string;
}
```

### [src/modules/DTOs/users/UpdateProfileRequest.dto.ts](../src/modules/DTOs/users/UpdateProfileRequest.dto.ts)

#### L36 — alias UpdateRequesterBlock

```ts
export type UpdateRequesterBlock = z.infer<typeof updateRequesterSchema>;
```

#### L55 — alias UpdateProfilePayload

```ts
export type UpdateProfilePayload = z.infer<typeof updateProfileSchema>;
```

### [src/modules/DTOs/users/UserProfileResponse.dto.ts](../src/modules/DTOs/users/UserProfileResponse.dto.ts)

#### L4 — interface UserProfileResponseDTO

```ts
export interface UserProfileResponseDTO {
  id: string;
  fullName: string;
  email: string;
  profile: ProfileReference;
  avatarUrl: string | null;
  requester: RequesterProfileBlock | null;
  professional: ProfessionalProfileBlock | null;
}
```

#### L15 — interface RequesterProfileBlock

```ts
export interface RequesterProfileBlock {
  area: string | null;
  department: string | null;
  manager: string | null;
  additionalContact: string | null;
}
```

#### L23 — interface ProfessionalProfileBlock

```ts
export interface ProfessionalProfileBlock {
  jobTitle: string | null;
  specialties: string[];
  attendedCategoryIds: number[];
  notes: string | null;
}
```

### [src/modules/DTOs/users/UserRequests.dto.ts](../src/modules/DTOs/users/UserRequests.dto.ts)

#### L1 — interface CreateProfessionalInput

```ts
export interface CreateProfessionalInput {
  /** Cargo da Extensão de profissional (`job_title` → `specialty` no diretório). */
  jobTitle: string;
  /** Especialidades (vira `specialties`, texto separado por vírgula). */
  specialties: string[];
  /** Ids das categorias atendidas (vira `attended_category_ids`). */
  attendedCategoryIds: number[];
  notes?: string;
}
```

#### L11 — interface RequesterInput

```ts
export interface RequesterInput {
  area: string;
  department?: string;
  manager: string;
  additionalContact?: string | null;
}
```

#### L18 — interface CreateUserRequest

```ts
export interface CreateUserRequest {
  fullName: string;
  email: string;
  /** Identidade estável do Perfil. */
  profileId: string;
  /** Opcional; permitido somente para Perfil ativo com flag de Atribuibilidade. */
  professional?: CreateProfessionalInput;
  requester: RequesterInput;
}
```

#### L28 — interface UpdateUserRequest

```ts
export interface UpdateUserRequest {
  fullName?: string;
  email?: string;
  /** Identidade estável do Perfil de destino. */
  profileId?: string;
  professional?: CreateProfessionalInput;
  requester?: {
    area?: string;
    department?: string | null;
    manager?: string;
    additionalContact?: string | null;
  };
}
```

#### L42 — interface ListUsersQuery

```ts
export interface ListUsersQuery {
  profileId?: string;
  search?: string;
  page: number;
  pageSize: number;
}
```

#### L49 — interface ChangeUserStatusRequest

```ts
export interface ChangeUserStatusRequest {
  isActive: boolean;
}
```

### [src/modules/DTOs/users/UserResponse.dto.ts](../src/modules/DTOs/users/UserResponse.dto.ts)

#### L4 — interface UserSummary

```ts
export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  profile: ProfileReference;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}
```

#### L15 — interface AssignableProfessional

```ts
export interface AssignableProfessional {
  id: string;
  fullName: string;
  email: string;
  specialty: string;
  categories: RequestCategoryName[];
  notes: string | null;
  requestLoad: number;
}
```

#### L25 — interface CreateUserResponse

```ts
export interface CreateUserResponse extends Omit<UserSummary, "avatarUrl"> {
  /** Exibida uma única vez — não recuperável depois. */
  temporaryPassword: string;
}
```

#### L30 — interface ResetPasswordResponse

```ts
export interface ResetPasswordResponse {
  id: string;
  temporaryPassword: string;
}
```

#### L35 — interface ChangeUserStatusResponse

```ts
export interface ChangeUserStatusResponse {
  id: string;
  isActive: boolean;
}
```

### [src/modules/duplicates/backfillConcludedAt.repository.ts](../src/modules/duplicates/backfillConcludedAt.repository.ts)

#### L17 — interface CompletedRequestCandidate

```ts
export interface CompletedRequestCandidate {
  request_id: string;
  protocol: string;
}
```

#### L22 — interface StatusAuditEvent

```ts
export interface StatusAuditEvent {
  action_type: StatusAuditAction;
  previous_value: string | null;
  new_value: string | null;
  occurred_at: Date;
  audit_id: string;
}
```

### [src/modules/duplicates/backfillConcludedAt.ts](../src/modules/duplicates/backfillConcludedAt.ts)

#### L39 — interface BackfillConcludedAtOptions

```ts
export interface BackfillConcludedAtOptions {
  dryRun?: boolean;
}
```

#### L43 — interface BackfillConcludedAtReport

```ts
export interface BackfillConcludedAtReport {
  dryRun: boolean;
  scanned: number;
  /** Protocolos atualizados; em `dryRun`, os que seriam atualizados. */
  updated: string[];
  /** Concluídas sem evento de entrada vigente; nenhuma projeção é criada. */
  withoutEvent: string[];
  /** Candidatas cujo Status deixou de ser 16 entre a leitura e o update. */
  skipped: string[];
}
```

#### L54 — alias BackfillBatchOutcome

```ts
type BackfillBatchOutcome = Pick<BackfillConcludedAtReport, "updated" | "withoutEvent" | "skipped">;
```

#### L56 — interface ResolvedCandidateConclusion

```ts
interface ResolvedCandidateConclusion {
  request_id: string;
  protocol: string;
  concludedAt: Date | null;
}
```

#### L62 — interface ConcludedCandidate

```ts
interface ConcludedCandidate {
  request_id: string;
  protocol: string;
  concludedAt: Date;
}
```

### [src/modules/duplicates/calibration.ts](../src/modules/duplicates/calibration.ts)

#### L25 — interface CalibrationObservation

```ts
export interface CalibrationObservation {
  /** Hits já ordenados do melhor para o pior (top 20 do motor). */
  readonly hits: readonly SimilarityHit[];
  /** `publicId`s que o conjunto rotulado marca como relevantes. */
  readonly relevantPublicIds: readonly string[];
}
```

#### L32 — interface CalibrationHighMetrics

```ts
export interface CalibrationHighMetrics {
  readonly precision: number;
  readonly recall: number;
  readonly f1: number;
  readonly predicted: number;
  readonly actualPositive: number;
  readonly truePositives: number;
  readonly falsePositives: number;
  readonly falseNegatives: number;
  readonly selectedItems: number;
  readonly relevantSelectedItems: number;
}
```

#### L46 — interface CalibrationNoneMetrics

```ts
export interface CalibrationNoneMetrics {
  readonly predicted: number;
  /** Consultas com relação rotulada que caíram em `none`. */
  readonly falseNegatives: number;
  /** Consultas sem relação rotulada que caíram em `none`. */
  readonly trueNegatives: number;
}
```

#### L54 — interface CalibrationCandidate

```ts
export interface CalibrationCandidate {
  readonly config: DuplicateConfidenceConfig;
  readonly high: CalibrationHighMetrics;
  readonly none: CalibrationNoneMetrics;
  readonly score: number;
}
```

#### L61 — interface CalibrationGrid

```ts
export interface CalibrationGrid {
  readonly floors: readonly number[];
  readonly margins: readonly number[];
}
```

#### L66 — interface CalibrationOptions

```ts
export interface CalibrationOptions {
  /** Versão gravada na configuração adotada, ex.: `calibrated-v3`. */
  readonly version: string;
  readonly grid?: CalibrationGrid;
}
```

#### L72 — interface CalibrationResult

```ts
export interface CalibrationResult {
  readonly best: CalibrationCandidate;
  readonly candidates: readonly CalibrationCandidate[];
  readonly grid: CalibrationGrid;
  readonly observations: number;
  readonly positives: number;
  readonly negatives: number;
}
```

### [src/modules/duplicates/completedWindow.ts](../src/modules/duplicates/completedWindow.ts)

#### L21 — interface DuplicateCompletedWindow

```ts
export interface DuplicateCompletedWindow {
  readonly months: number;
  readonly [duplicateCompletedWindowBrand]: true;
}
```

#### L48 — alias DuplicateCompletedWindowFallbackWarner

```ts
export type DuplicateCompletedWindowFallbackWarner = (message: string) => void;
```

### [src/modules/duplicates/concludedAtReplay.ts](../src/modules/duplicates/concludedAtReplay.ts)

#### L13 — interface ConcludedAtReplayEvent

```ts
export interface ConcludedAtReplayEvent {
  occurredAt: Date;
  statusId: number;
}
```

#### L18 — interface ConcludedAtReplayResult

```ts
export interface ConcludedAtReplayResult {
  concludedAt: Date | null;
}
```

#### L35 — interface AuditEventForReplay

```ts
export interface AuditEventForReplay {
  action_type: StatusAuditAction;
  new_value: string | null;
}
```

### [src/modules/duplicates/confidence.ts](../src/modules/duplicates/confidence.ts)

#### L18 — interface DuplicateConfidenceConfig

```ts
export interface DuplicateConfidenceConfig {
  readonly version: string;
  readonly floor: number;
  /** Margem de proximidade dos itens em relação ao topo (não é gate de faixa). */
  readonly margin: number;
}
```

### [src/modules/duplicates/duplicates.repository.ts](../src/modules/duplicates/duplicates.repository.ts)

#### L36 — interface PublicProjectionRow

```ts
export interface PublicProjectionRow {
  request_id: string;
  public_id: string;
  public_title: string;
  public_summary: string;
  public_category: string;
  public_status: string;
  public_period: string;
  publication_status: PublicationStatus;
  is_publicly_listable: boolean;
  redaction_version: string;
  version: number;
  public_concluded_at: Date | null;
  updated_at: Date;
}
```

#### L53 — interface ProjectionSourceRow

```ts
export interface ProjectionSourceRow {
  request_id: string;
  created_at: Date;
  title: string;
  need_description: string;
  problem_opportunity: string;
  /**
   * Texto ISO UTC com microssegundos. O driver `pg` converte `timestamptz` para
   * `Date` e perde a fração abaixo de milissegundo; a projeção precisa copiar o
   * valor exato de `requests.concluded_at`.
   */
  concluded_at: string | null;
  is_within_window: boolean;
  handles_restricted_info: boolean | null;
  category_name: string;
  category_is_publicly_listable: boolean;
  status_id: number;
  status_is_active: boolean;
  status_is_terminal: boolean;
  status_is_restricted: boolean;
  status_is_duplicate_corpus_eligible: boolean;
}
```

#### L76 — interface ExistingProjection

```ts
export interface ExistingProjection {
  public_id: string;
  public_title: string;
  public_summary: string;
  public_category: string;
  public_status: string;
  public_period: string;
  publication_status: PublicationStatus;
  is_publicly_listable: boolean;
  redaction_version: string;
  suppression_reason: SuppressionReason | null;
  published_at: Date | null;
  suppressed_at: Date | null;
  version: number;
}
```

#### L467 — interface GetDuplicateCompletedWindowOptions

```ts
export interface GetDuplicateCompletedWindowOptions {
  trx?: Knex.Transaction;
  onFallback: DuplicateCompletedWindowFallbackWarner;
}
```

### [src/modules/duplicates/duplicates.republish.ts](../src/modules/duplicates/duplicates.republish.ts)

#### L34 — interface ProjectionRepublishBatch

```ts
export interface ProjectionRepublishBatch {
  rows: ProjectionRow[];
  existing: Map<string, ExistingProjection>;
}
```

### [src/modules/duplicates/duplicates.republishPublished.ts](../src/modules/duplicates/duplicates.republishPublished.ts)

#### L36 — interface RepublishPublishedReport

```ts
export interface RepublishPublishedReport {
  dryRun: boolean;
  scanned: number;
  /** Linhas publicadas com texto aprovado (`v1-open-regex`/`v1-regex`). */
  publishedText: number;
  /** Linhas publicadas que caíram no template (PII ou texto vazio). */
  template: number;
  /** Linhas que a releitura avaliou como suprimidas (restrição, janela etc.). */
  suppressed: number;
  changed: number;
  written: number;
  byRedactionVersion: Record<string, number>;
  bySuppressionReason: Record<string, number>;
}
```

### [src/modules/duplicates/indexPoller.ts](../src/modules/duplicates/indexPoller.ts)

#### L11 — alias IndexPollChange

```ts
export type IndexPollChange =
  | { publicId: string; published: true; document: SimilarityDocument }
  | { publicId: string; published: false };
```

#### L15 — interface IndexPollerOptions

```ts
export interface IndexPollerOptions {
  readEnabled: () => Promise<boolean>;
  /**
   * Reconciliação da janela de conclusão (issue #210), executada antes de ler
   * a projeção. Falha nela é tratada como falha do poll: o cursor não avança.
   */
  sweepCompletedWindow: () => Promise<void>;
  readAll: () => Promise<readonly SimilarityDocument[]>;
  readChanges: (since: Date) => Promise<readonly IndexPollChange[]>;
  apply: (document: SimilarityDocument) => void;
  remove: (publicId: string) => void;
  clear: () => void;
  now?: () => Date;
  intervalMs?: number;
  overlapMs?: number;
  onSuccess?: () => void;
  onError?: (error: unknown) => void;
  /**
   * Quando o índice já foi construído antes do poller (boot), a primeira
   * execução pode ser incremental em vez de um rebuild completo redundante.
   */
  initialized?: boolean;
}
```

#### L39 — interface IndexPoller

```ts
export interface IndexPoller {
  runOnce: () => Promise<void>;
  start: () => void;
  stop: () => void;
}
```

### [src/modules/duplicates/miniSearchIndex.ts](../src/modules/duplicates/miniSearchIndex.ts)

#### L39 — interface IndexedDocument

```ts
interface IndexedDocument extends SimilarityDocument {
  id: string;
}
```

#### L85 — class MiniSearchIndex

```ts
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

  maintain(): void {
    if (this.engine.dirtCount < MAINTENANCE_MIN_DIRT_COUNT) return;
    if (this.engine.dirtFactor < MAINTENANCE_MIN_DIRT_FACTOR) return;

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
```

### [src/modules/duplicates/projection.ts](../src/modules/duplicates/projection.ts)

#### L37 — interface ProjectionValues

```ts
interface ProjectionValues {
  public_id: string;
  public_title: string;
  public_summary: string;
  public_category: string;
  public_status: string;
  public_period: string;
  publication_status: PublicationStatus;
  is_publicly_listable: boolean;
  redaction_version: string;
  /** Texto ISO UTC com microssegundos, copiado exatamente de `requests`. */
  public_concluded_at: string | null;
  published_at: Date | Knex.Raw | null;
  suppressed_at: Date | Knex.Raw | null;
  suppression_reason: SuppressionReason | null;
}
```

#### L55 — interface ProjectionRow

```ts
export interface ProjectionRow extends ProjectionValues {
  request_id: string;
  version: number;
  updated_at: Date | Knex.Raw;
}
```

#### L62 — interface SuppressionSignals

```ts
export interface SuppressionSignals {
  statusIsActive: boolean;
  statusIsTerminal: boolean;
  statusIsCompleted: boolean;
  handlesRestrictedInfo: boolean | null;
  statusIsRestricted: boolean;
  hasConcludedAt: boolean;
  concludedAtIsWithinWindow: boolean;
  categoryIsPubliclyListable: boolean;
  statusIsCorpusEligible: boolean;
}
```

### [src/modules/duplicates/redact.ts](../src/modules/duplicates/redact.ts)

#### L67 — interface RedactedProjectionText

```ts
export interface RedactedProjectionText {
  title: string;
  summary: string;
  redactionVersion: string;
}
```

#### L73 — interface RedactedProjectionTextInput

```ts
export interface RedactedProjectionTextInput {
  title: string;
  description: string;
  problem: string;
  category: string;
  createdAt: Date | string;
}
```

### [src/modules/duplicates/similarityIndex.ts](../src/modules/duplicates/similarityIndex.ts)

#### L17 — interface SimilarityIndex

```ts
export interface SimilarityIndex {
  search(query: string, limit: number): SimilarityHit[];
  upsert(document: SimilarityDocument): void;
  remove(publicId: string): void;
  rebuild(documents: readonly SimilarityDocument[]): void;
  /**
   * Recolhe referências obsoletas deixadas por `upsert`/`remove`. Roda após o
   * lote do poll e deve ser síncrono: o auto-vacuum assíncrono do MiniSearch
   * 7.2.0 lança quando o índice muda entre lotes (upstream #316).
   */
  maintain(): void;
}
```

### [src/modules/duplicates/template.ts](../src/modules/duplicates/template.ts)

#### L33 — alias CompletedTemplateField

```ts
export type CompletedTemplateField = keyof typeof COMPLETED_TEMPLATE_COLUMNS;
```

#### L40 — alias CompletedTemplatePart

```ts
export type CompletedTemplatePart =
  { readonly literal: string } | { readonly field: CompletedTemplateField };
```

#### L57 — interface PublicRequestTemplate

```ts
export interface PublicRequestTemplate {
  title: string;
  summary: string;
  category: string;
  status: string;
  period: string;
  redactionVersion: string;
}
```

### [src/modules/exportPresets/exportPresets.repository.ts](../src/modules/exportPresets/exportPresets.repository.ts)

#### L4 — interface ExportPresetRow

```ts
export interface ExportPresetRow {
  preset_id: number;
  user_id: number;
  resource: ExportResource;
  name: string;
  config: unknown;
  created_at: Date | string;
  updated_at: Date | string;
}
```

### [src/modules/exportPresets/exportPresets.schemas.ts](../src/modules/exportPresets/exportPresets.schemas.ts)

#### L12 — alias ExportResourceName

```ts
export type ExportResourceName = z.infer<typeof exportResourceSchema>;
```

#### L65 — alias CreatePresetInput

```ts
export type CreatePresetInput = z.infer<typeof createPresetSchema>;
```

### [src/modules/internalNotes/internalNotes.repository.ts](../src/modules/internalNotes/internalNotes.repository.ts)

#### L14 — interface RequestIdentityRow

```ts
interface RequestIdentityRow {
  request_id: string;
  responsible_user_id: number | null;
  mapping_user_id: number | null;
}
```

#### L183 — alias MappingHistoryBaseRow

```ts
type MappingHistoryBaseRow = Omit<MappingHistoryRow, "participants" | "mappingAssignee">;
```

### [src/modules/internalNotes/internalNotes.schema.ts](../src/modules/internalNotes/internalNotes.schema.ts)

#### L35 — alias TimelineCursorPayload

```ts
export type TimelineCursorPayload = z.infer<typeof cursorPayloadSchema>;
```

#### L70 — alias ListTimelineQuery

```ts
export type ListTimelineQuery = z.infer<typeof listTimelineQuerySchema>;
```

### [src/modules/internalNotes/internalNotes.service.ts](../src/modules/internalNotes/internalNotes.service.ts)

#### L54 — interface InternalNotesActor

```ts
export interface InternalNotesActor extends PermissionActor {
  readonly profileId: string;
  readonly profileName: string;
}
```

#### L96 — interface TimelineEntry

```ts
interface TimelineEntry {
  item: TimelineItem;
  timeMs: number;
  rank: number;
  id: bigint;
}
```

#### L211 — interface ActorSource

```ts
interface ActorSource {
  actor_user_id: number | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
}
```

### [src/modules/notifications/notifications.repository.ts](../src/modules/notifications/notifications.repository.ts)

#### L10 — interface NotificationInsert

```ts
export interface NotificationInsert {
  readonly recipientUserId: number;
  readonly eventType: NotificationEventType;
  readonly requestId: string;
  readonly payload: unknown;
  readonly dedupKey: string;
}
```

#### L18 — interface InsertedNotification

```ts
export interface InsertedNotification {
  readonly notificationId: string;
  readonly recipientUserId: number;
}
```

#### L66 — interface NotificationRow

```ts
export interface NotificationRow {
  notification_id: string;
  event_type: string;
  payload: unknown;
  read_at: Date | string | null;
  created_at: Date | string;
}
```

#### L74 — interface NotificationCursor

```ts
export interface NotificationCursor {
  notificationId: string;
}
```

#### L196 — interface MarkReadRow

```ts
export interface MarkReadRow {
  notification_id: string;
  read_at: Date | string;
}
```

### [src/modules/notifications/notifications.schema.ts](../src/modules/notifications/notifications.schema.ts)

#### L12 — alias NotificationCursorPayload

```ts
export type NotificationCursorPayload = z.infer<typeof notificationCursorPayloadSchema>;
```

#### L65 — alias ListNotificationsQuery

```ts
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
```

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

#### L15 — interface RequestRef

```ts
export interface RequestRef {
  request_id: string;
  protocol: string;
  title: string;
  status: string;
  status_id: number;
  reopen_ref: string | null;
  requester_user_id: number | null;
  requester_name: string;
  requester_email: string;
  responsible_user_id: number | null;
}
```

#### L59 — alias PendingItemRow

```ts
export type PendingItemRow = z.infer<typeof pendingItemRowSchema>;
```

#### L72 — alias PendingAttachmentRow

```ts
export type PendingAttachmentRow = z.infer<typeof pendingAttachmentRowSchema>;
```

#### L416 — alias PendingItemInsert

```ts
export type PendingItemInsert = {
  request_id: string;
  batch_id: string;
  type: "field_edit" | "observation";
  field_key: string | null;
  field_label: string | null;
  current_value: PendingFieldValue;
  comment: string;
  description: string;
  request_attachment: boolean;
  created_by: string;
};
```

#### L429 — alias RespondFacts

```ts
export type RespondFacts = {
  requestedRemaining: number;
  attachmentSatisfied: boolean;
  currentStatusName: string;
};
```

#### L435 — alias ReviewDecisionInput

```ts
export type ReviewDecisionInput =
  | {
      id: string;
      decision: "validate";
      note: string | null;
      fieldKey: string | null;
      value: unknown;
    }
  | { id: string; decision: "reopen"; comment: string };
```

#### L445 — alias ReviewFacts

```ts
export type ReviewFacts = { hasReopen: boolean };
```

#### L447 — alias SavedPendingAttachment

```ts
export type SavedPendingAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};
```

#### L601 — alias PendingItemResponsePatch

```ts
export type PendingItemResponsePatch = { corrected_value: string } | { response_text: string };
```

#### L603 — interface PendingItemResponseInput

```ts
export interface PendingItemResponseInput {
  requestId: string;
  protocol: string;
  pendingItemId: string;
  batchId: string;
  patch: PendingItemResponsePatch;
  actorId: number | null;
  actorEmail: string | undefined;
  changeOrigin: "admin" | "requester";
  ip: string | undefined;
  decideStatus: (facts: RespondFacts) => string | null;
}
```

#### L616 — interface PendingItemResponseResult

```ts
export interface PendingItemResponseResult {
  row: PendingItemRow;
  /** `audit_id` da resposta; base da `eventKey` do Evento de Notificação. */
  auditId: string;
}
```

### [src/modules/pendingItems/pendingItems.schema.ts](../src/modules/pendingItems/pendingItems.schema.ts)

#### L52 — alias PendingItemResponseBody

```ts
export type PendingItemResponseBody = z.infer<typeof pendingItemResponseBodySchema>;
```

#### L75 — alias CreatePendingItemsInput

```ts
export type CreatePendingItemsInput = z.infer<typeof createPendingItemsSchema>;
```

#### L76 — alias VerifyInput

```ts
export type VerifyInput = z.infer<typeof verifySchema>;
```

#### L77 — alias ReviewInput

```ts
export type ReviewInput = z.infer<typeof reviewSchema>;
```

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

#### L304 — alias PendingCaller

```ts
export type PendingCaller = {
  user?: AuthenticatedUser;
  permissions?: readonly EffectivePermission[];
  requesterIdentity?: { name: string; email: string } | null;
};
```

### [src/modules/portalConfig/exportLogo.ts](../src/modules/portalConfig/exportLogo.ts)

#### L21 — interface CacheEntry

```ts
interface CacheEntry {
  key: string;
  png: Buffer | null;
}
```

### [src/modules/portalConfig/portalConfig.mappers.ts](../src/modules/portalConfig/portalConfig.mappers.ts)

#### L29 — alias Palette

```ts
type Palette = "light" | "dark";
```

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

#### L68 — interface CriteriaRow

```ts
interface CriteriaRow {
  criterion_id: string;
  weight: number;
}
```

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

#### L30 — interface RequestEvaluationContext

```ts
interface RequestEvaluationContext {
  requestId: string;
  assigneeUserId: number | null;
  reopenRef: string | null;
}
```

### [src/modules/prioritization/prioritization.rules.ts](../src/modules/prioritization/prioritization.rules.ts)

#### L30 — interface DateParts

```ts
interface DateParts {
  year: number;
  month: number;
  day: number;
}
```

#### L37 — interface SignalConversion

```ts
export interface SignalConversion {
  score: SuggestionNote;
  isDefault: boolean;
}
```

#### L42 — interface SignalRule

```ts
interface SignalRule {
  field: SignalField;
  weight: number;
  evaluate: (signals: PrioritySuggestionSignals, today: string) => SignalConversion;
}
```

#### L647 — interface BuiltPrioritySuggestion

```ts
interface BuiltPrioritySuggestion {
  notes: Record<string, number>;
  justification: string;
  rulesVersion: string;
  criteria: PrioritizationSuggestedCriterion[];
}
```

### [src/modules/profiles/profiles.audit.ts](../src/modules/profiles/profiles.audit.ts)

#### L15 — alias ProfileAuditAction

```ts
export type ProfileAuditAction = ComposedAuditAction<"profile">;
```

#### L22 — interface ProfileAuditState

```ts
export interface ProfileAuditState {
  row: ProfileWithUserCountRow;
  permissions: readonly EffectivePermission[];
}
```

#### L27 — interface ProfileAuditEntry

```ts
export interface ProfileAuditEntry {
  actorUserId: number;
  profileId: number;
  actionType: ProfileAuditAction;
  /** Estado anterior; `null` em criação e duplicação. */
  previous: ProfileAuditState | null;
  next: ProfileAuditState;
  ipAddress: string | undefined;
  /** Justificativa interna, quando a ação tiver uma (ex.: origem da duplicação). */
  note?: string | null;
}
```

### [src/modules/profiles/profiles.composition.ts](../src/modules/profiles/profiles.composition.ts)

#### L22 — alias AssignabilityStage

```ts
export type AssignabilityStage = "triage" | "mapping";
```

#### L43 — interface CompositionState

```ts
export interface CompositionState {
  isAssignableTriage: boolean;
  isAssignableMapping: boolean;
  permissions: readonly EffectivePermission[];
}
```

#### L201 — interface WorkKeyLoss

```ts
export interface WorkKeyLoss {
  stage: AssignabilityStage;
  missingKeys: readonly PermissionKey[];
  sourceFlag: boolean;
  targetFlag: boolean;
}
```

#### L275 — interface ProfileSnapshotSource

```ts
export interface ProfileSnapshotSource {
  name: string;
  description: string | null;
  isActive: boolean;
  isRoot: boolean;
  isAssignableTriage: boolean;
  isAssignableMapping: boolean;
  permissions: readonly EffectivePermission[];
}
```

### [src/modules/profiles/profiles.repository.ts](../src/modules/profiles/profiles.repository.ts)

#### L29 — interface ProfileWithCountRow

```ts
interface ProfileWithCountRow extends Omit<ProfileWithUserCountRow, "user_count"> {
  user_count: string;
}
```

### [src/modules/profiles/profiles.service.ts](../src/modules/profiles/profiles.service.ts)

#### L36 — interface ProfileActor

```ts
export interface ProfileActor {
  userId: number;
  permissions: readonly EffectivePermission[];
}
```

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

#### L24 — interface MappingRow

```ts
export interface MappingRow {
  mapping_id: string;
  request_id: string;
  professional_id: string | null;
  target_status_id: number | null;
  justification: string | null;
  last_technical_message: string | null;
  scheduled_for: Date | string | null;
  duration_minutes: number | null;
  modality: "REMOTE" | "IN_PERSON" | null;
  meeting_link: string | null;
  location: string | null;
  notes: string | null;
  is_concluded: boolean;
  concluded_at: Date | string | null;
  appointment_status: MappingAppointmentStatus | null;
  confirmed_at: Date | string | null;
  cancelled_at: Date | string | null;
  cancellation_reason: string | null;
  rescheduled_from_id: string | null;
  rescheduled_at: Date | string | null;
  reschedule_reason: string | null;
  created_at: Date | string;
  updated_at: Date | string | null;
}
```

#### L51 — interface MappingAppointmentEventRow

```ts
export interface MappingAppointmentEventRow {
  event_id: string;
  mapping_id: string;
  action: MappingAppointmentEventAction;
  scheduled_for: Date | string | null;
  reason: string | null;
  actor_user_id: number | null;
  actor_name: string | null;
  created_at: Date | string;
}
```

#### L67 — interface MappingParticipantRow

```ts
export interface MappingParticipantRow {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L74 — interface MappingRequestContext

```ts
export interface MappingRequestContext {
  request_id: string;
  protocol: string;
  professional_id: string | null;
  mapping_professional_id: string | null;
  status: RequestStatus;
  /** `details_professional.user_id` do responsável (id de `users`, não UUID). */
  assignee_user_id: number | null;
  mapping_assignee_user_id: number | null;
  /** Conta que criou a solicitação; `null` nas linhas anônimas e legadas. */
  requester_user_id: number | null;
  /** E-mail declarado, para o canal de e-mail do RF31 em eventos públicos. */
  requester_email?: string | null;
  /** Motor de Status v4 (issue #124): flags do status vigente. */
  status_id: number | null;
  is_terminal: boolean;
  is_restricted: boolean;
  /** Título da solicitação — compõe a Allowlist do Evento de Agendamento. */
  title: string;
}
```

#### L96 — interface MappingAssigneeCandidate

```ts
export interface MappingAssigneeCandidate {
  id: string;
  userId: number;
  name: string;
  email: string;
  jobTitle: string | null;
  professional_status: "active" | "inactive";
  user_is_active: boolean;
  profile_id: number;
  profile_is_active: boolean;
}
```

#### L197 — interface MappingTargetRow

```ts
export interface MappingTargetRow {
  status_id: number;
  name: string;
  isPublic: boolean;
  isTerminal: boolean;
}
```

#### L680 — interface MappingAppointmentUpdate

```ts
export interface MappingAppointmentUpdate {
  status?: MappingAppointmentStatus;
  confirmedAt?: Date | string | null;
  cancelledAt?: Date | string | null;
  cancellationReason?: string | null;
  rescheduledAt?: Date | string | null;
  rescheduleReason?: string | null;
  rescheduledFromId?: string | null;
}
```

### [src/modules/queue/mapping.schemas.ts](../src/modules/queue/mapping.schemas.ts)

#### L137 — alias MappingPayload

```ts
export type MappingPayload = z.infer<typeof mappingPayloadSchema>;
```

#### L168 — alias CreateMappingAppointmentPayloadInput

```ts
export type CreateMappingAppointmentPayloadInput = z.infer<
  typeof createMappingAppointmentPayloadSchema
>;
```

#### L171 — alias CancelMappingAppointmentPayloadInput

```ts
export type CancelMappingAppointmentPayloadInput = z.infer<
  typeof cancelMappingAppointmentPayloadSchema
>;
```

#### L174 — alias RescheduleMappingAppointmentPayloadInput

```ts
export type RescheduleMappingAppointmentPayloadInput = z.infer<
  typeof rescheduleMappingAppointmentPayloadSchema
>;
```

### [src/modules/queue/mapping.service.ts](../src/modules/queue/mapping.service.ts)

#### L56 — interface UpsertMappingOptions

```ts
export interface UpsertMappingOptions {
  /**
   * Criação dedicada de agendamento (POST): exige que não exista agendamento
   * vigente e impede que uma conclusão concorrente vire reagendamento
   * implícito. No `PUT` legado, a conclusão para o Status 6 continua criando o
   * agendamento e, se já existir um vigente, o anterior é reagendado.
   */
  createAppointment?: boolean;
}
```

#### L411 — interface AppointmentResponseFields

```ts
interface AppointmentResponseFields {
  status: MappingAppointmentStatus | null;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  rescheduledFromId: string | null;
  rescheduledAt: string | null;
  rescheduleReason: string | null;
}
```

### [src/modules/queue/queue.filters.ts](../src/modules/queue/queue.filters.ts)

#### L5 — interface QueueRepositoryFilters

```ts
export interface QueueRepositoryFilters extends QueueFilterQuery {
  scopedUserId?: number;
  noteCustodianUserId?: number;
}
```

#### L10 — alias MappingAssigneeSelector

```ts
type MappingAssigneeSelector = {
  readonly field: "user_id" | "professional_id";
  readonly value: number | string;
};
```

### [src/modules/queue/queueMonitoring.repository.ts](../src/modules/queue/queueMonitoring.repository.ts)

#### L37 — alias Port

```ts
type Port = Parameters<typeof abrirPublicacao>[2];
```

#### L96 — alias Publication

```ts
type Publication = ReturnType<typeof openQueuePublication>;
```

#### L97 — alias MonitoringContext

```ts
export type MonitoringContext = {
  custodia: "all" | "assigned";
  publication?: Publication;
};
```

#### L110 — alias Fact

```ts
type Fact = {
  protocol: string;
  createdAt: Date;
  lastActivityAt: Date;
  terminal: boolean;
  entryOrder: string;
};
```

#### L117 — alias Signal

```ts
type Signal = NonNullable<QueueItem["monitoring"]>;
```

#### L126 — alias Delay

```ts
type Delay = Readonly<{ overdue: boolean; classification: SlaClassification }>;
```

#### L205 — alias LatestEvaluation

```ts
type LatestEvaluation = Readonly<{
  protocol: string;
  priority_id: number | null;
  knowledge_state: string | null;
  publicavel: boolean | null;
  payload: unknown;
  stage_key: string | null;
  policy_version_id: number | string | null;
}>;
```

### [src/modules/queue/queueSla.operational.ts](../src/modules/queue/queueSla.operational.ts)

#### L24 — alias LinhaDaSolicitacao

```ts
type LinhaDaSolicitacao = LinhaDeSolicitacao &
  Readonly<{
    updated_at: Date | string | null;
  }>;
```

#### L29 — alias Pausa

```ts
type Pausa = Readonly<{
  pause_id: string;
  request_id: number | string;
  started_at: Date | string;
  ended_at: Date | string | null;
  created_at: Date | string;
}>;
```

#### L37 — alias AtivacaoDaPolitica

```ts
type AtivacaoDaPolitica = Readonly<{
  ativacao: AtivacaoQualificada;
  versao: string;
  numero: number;
  timezone: string;
}>;
```

#### L44 — alias Grade

```ts
type Grade = Readonly<{
  catalogo: Extract<GradeQualificada, { estado: "presente" }>;
  modos: Readonly<{
    grade: readonly LinhaDeGradeQualificada[];
    completudeDaGrade: "comprovada" | "nao-demonstrada";
    referenciaDaGrade: string;
  }>;
}>;
```

#### L53 — alias Transicao

```ts
type Transicao = Readonly<{
  fato: string;
  ocorridoEm: number;
  registradoEm: number;
  disponivelEm: number;
  anterior: string;
  novo: string;
  origem: string;
  destino: string;
}>;
```

#### L64 — alias Composicao

```ts
type Composicao = Readonly<{
  requestId: number;
  protocolo: string;
  corte: Referencia;
  criadaEm: number;
  statusCorrente: number;
  prioridadeCorrente: number;
  ultimaReabertura: number | null;
  referenciaDeReabertura: string | null;
  lifecycle: LinhaDaSolicitacao;
  ativacoes: readonly AtivacaoDaPolitica[];
  ativacaoNaCriacao: AtivacaoDaPolitica | undefined;
  ativacaoDeTrabalho: AtivacaoDaPolitica;
  ativaAgora: AtivacaoDaPolitica | undefined;
  grade: Readonly<{
    fato: Readonly<{
      identidade: string;
      referencia: Referencia;
      conteudo: Grade & { versao: string };
    }>;
  }>;
  acontecimentos: readonly AcontecimentoDeExecucao[];
  eventosDePausa: readonly EventoOperacional[];
  transicoes: readonly Transicao[];
  pausas: readonly Readonly<{
    id: string;
    pertenca: Readonly<{
      solicitacao: string;
      ciclo: string;
      execucao: string;
      evidencia: readonly [string, ...string[]];
    }>;
    conhecidaAte: number;
    aberta: boolean;
  }>[];
  statusInicial: string;
  destinoNoInstante: boolean;
  ciclo: string;
  execucao: string;
  janela: Janela;
  revisao: string;
  coberturaComprovada: boolean;
  completudeDasMetas: "comprovada" | "nao-demonstrada";
}>;
```

#### L286 — alias LinhaDeStatusFisica

```ts
export type LinhaDeStatusFisica = Readonly<{
  status_id: number;
  name: string;
  stage_id: number | null;
  next_stage_id: number | null;
  sla_mode: LinhaDeGradeQualificada["modo"];
  is_terminal: boolean;
  is_active: boolean;
  stage_key: string | null;
}>;
```

### [src/modules/queue/queueSla.repository.ts](../src/modules/queue/queueSla.repository.ts)

#### L5 — alias Item

```ts
export type Item = Readonly<{
  requestId: number;
  solicitacao: string;
  ciclo: string;
  execucao: string;
  acionamento: ParametrosDeAcionamento;
}>;
```

#### L13 — alias SelectionSettings

```ts
export type SelectionSettings = Pick<
  ParametrosDeAcionamento,
  "janelaDeConsolidacaoEmMs" | "limiteDeEsperaEmMs"
>;
```

### [src/modules/queue/queueSla.service.ts](../src/modules/queue/queueSla.service.ts)

#### L5 — alias Publication

```ts
type Publication = ReturnType<typeof openQueuePublication>;
```

#### L6 — alias Clock

```ts
type Clock = Parameters<typeof openQueuePublication>[1];
```

#### L7 — alias QueueSlaOptions

```ts
export type QueueSlaOptions = {
  clock: Pick<Clock, "agora" | "agendar">;
  notify: (userId: number, notice: Parameters<Clock["comunicar"]>[0]) => Promise<void>;
  report: (error: unknown) => void;
  intervalMs: number;
  selection: SelectionSettings;
};
```

#### L92 — alias QueueSlaRuntime

```ts
export type QueueSlaRuntime = ReturnType<typeof connectQueueSla>;
```

### [src/modules/queue/queueSlaReasons.ts](../src/modules/queue/queueSlaReasons.ts)

#### L9 — alias SlaEvaluationReasonInput

```ts
export type SlaEvaluationReasonInput = Readonly<{
  knowledgeState: string;
  publicavel: boolean;
  payload: unknown;
  stage?: string | null;
  policyVersionId?: number | string | null;
}>;
```

#### L17 — alias SlaReasonInput

```ts
export type SlaReasonInput = Readonly<{
  priorityId: number | null;
  evaluation?: SlaEvaluationReasonInput;
}>;
```

### [src/modules/reports/dashboardIndicators.repository.ts](../src/modules/reports/dashboardIndicators.repository.ts)

#### L4 — interface DashboardIndicatorRow

```ts
export interface DashboardIndicatorRow {
  requestId: string | number;
  createdAt: Date | string;
  currentStatusId: number | string;
  currentStatusName: string;
  currentStatusTone: string;
  currentStatusClosesRequest: boolean;
  currentStatusOrder: number | string;
  categoryId: number | string;
  categoryName: string;
  priorityId: number | string | null;
  priorityLabel: string | null;
  priorityOrder: number | string | null;
  professionalId: string | null;
  mappingProfessionalId: string | null;
  assignedAtEnd: boolean;
  statusAtStartId: number | string | null;
  statusAtStartName: string | null;
  statusAtStartTone: string | null;
  statusAtStartClosesRequest: boolean | null;
  statusAtStartOrder: number | string | null;
  statusAtEndId: number | string | null;
  statusAtEndName: string | null;
  statusAtEndTone: string | null;
  statusAtEndClosesRequest: boolean | null;
  statusAtEndOrder: number | string | null;
  statusAtEndEventAt: Date | string | null;
  firstAssignedAt: Date | string | null;
  firstResponseAt: Date | string | null;
  lastActivityAt: Date | string;
}
```

#### L36 — interface DashboardBoundsRow

```ts
interface DashboardBoundsRow {
  startAt: Date | string | null;
}
```

#### L40 — interface InactivityThresholdRow

```ts
interface InactivityThresholdRow {
  inactivity_threshold_ms: number | string;
}
```

### [src/modules/reports/dashboardIndicators.service.ts](../src/modules/reports/dashboardIndicators.service.ts)

#### L16 — interface DashboardIndicators

```ts
export interface DashboardIndicators {
  period: DashboardPeriod;
  settings: DashboardSettings;
  overview: DashboardOverview;
  sla: null;
  serviceTimes: DashboardServiceTimes;
  operational: DashboardOperational;
  strategic: DashboardStrategic;
}
```

### [src/modules/reports/reports.repository.ts](../src/modules/reports/reports.repository.ts)

#### L16 — interface DashboardSummaryRow

```ts
interface DashboardSummaryRow {
  total: number | string;
  open: number | string;
  closed: number | string;
  overdue: null;
  unassigned: number | string;
}
```

#### L24 — interface DashboardStatusRow

```ts
interface DashboardStatusRow {
  id: number | string;
  name: string;
  count: number | string;
  tone: string;
  closesRequest: boolean;
}
```

#### L32 — interface DashboardPriorityRow

```ts
interface DashboardPriorityRow {
  id: number | string | null;
  label: string;
  count: number | string;
}
```

#### L38 — interface DashboardCategoryRow

```ts
interface DashboardCategoryRow {
  id: number | string;
  name: string;
  count: number | string;
}
```

#### L44 — interface DashboardTrendRow

```ts
interface DashboardTrendRow {
  period: string;
  count: number | string;
}
```

#### L49 — interface DashboardStatusOptionRow

```ts
interface DashboardStatusOptionRow {
  id: number | string;
  name: string;
}
```

#### L54 — interface DashboardCategoryOptionRow

```ts
interface DashboardCategoryOptionRow {
  id: number | string;
  name: string;
}
```

#### L59 — interface DashboardPriorityOptionRow

```ts
interface DashboardPriorityOptionRow {
  id: number | string;
  label: string;
}
```

#### L64 — interface DashboardFilterOptionRows

```ts
export interface DashboardFilterOptionRows {
  statuses: DashboardStatusOptionRow[];
  categories: DashboardCategoryOptionRow[];
  priorities: DashboardPriorityOptionRow[];
}
```

### [src/modules/reports/reports.service.ts](../src/modules/reports/reports.service.ts)

#### L79 — interface PdfAttachment

```ts
interface PdfAttachment {
  fileName: string;
}
```

#### L629 — interface QueueXlsxExport

```ts
export interface QueueXlsxExport {
  buffer: Buffer;
  filename: string;
}
```

### [src/modules/reports/slaReport.calculations.ts](../src/modules/reports/slaReport.calculations.ts)

#### L31 — interface StatusRecord

```ts
interface StatusRecord {
  id: number;
  name: string;
  stageId: number | null;
  nextStageId: number | null;
  slaMode: string;
  isTerminal: boolean;
}
```

#### L40 — interface ReconstructedRequest

```ts
interface ReconstructedRequest {
  request: SlaReportRequestRow;
  intervals: readonly StatusTimeInterval[];
  currentStatus: StatusRecord;
}
```

#### L46 — interface CurrentEntry

```ts
interface CurrentEntry {
  protocol: string;
  statusId: number;
  statusName: string;
  enteredAt: string;
  ageMs: number;
}
```

#### L54 — interface MutableStats

```ts
interface MutableStats {
  durations: number[];
}
```

#### L58 — interface MutableCurrent

```ts
interface MutableCurrent {
  entries: CurrentEntry[];
}
```

#### L62 — interface StageBucket

```ts
interface StageBucket {
  stageId: number;
  nextStageId: number | null;
  stats: MutableStats;
  current: MutableCurrent;
}
```

#### L69 — interface StatusBucket

```ts
interface StatusBucket {
  status: StatusRecord;
  stats: MutableStats;
  current: MutableCurrent;
}
```

### [src/modules/reports/slaReport.repository.ts](../src/modules/reports/slaReport.repository.ts)

#### L6 — interface SlaReportRequestRow

```ts
export interface SlaReportRequestRow {
  protocol: string;
  createdAt: Date | string;
  currentStatusId: number | string;
  currentStatusName: string;
  currentIsTerminal: boolean;
  categoryId: number | string;
  priorityId: number | string | null;
}
```

#### L16 — interface SlaReportStatusRow

```ts
export interface SlaReportStatusRow {
  statusId: number | string;
  statusName: string;
  stageId: number | string | null;
  nextStageId: number | string | null;
  slaMode: string;
  isTerminal: boolean;
}
```

#### L25 — interface SlaReportStageCatalogRow

```ts
export interface SlaReportStageCatalogRow {
  stageId: number | string;
  stageKey: string;
}
```

#### L30 — interface SlaReportAuditRow

```ts
export interface SlaReportAuditRow {
  protocol: string;
  auditId: number | string;
  actionType: string;
  previousValue: string | null;
  newValue: string | null;
  previousStatusId: number | string | null;
  statusId: number | string | null;
  occurredAt: Date | string;
}
```

### [src/modules/requests/requestDuplicates.repository.ts](../src/modules/requests/requestDuplicates.repository.ts)

#### L13 — interface DuplicateStatusRow

```ts
export interface DuplicateStatusRow {
  status_id: number;
  name: string;
  is_active: boolean;
  is_terminal: boolean;
  is_restricted: boolean;
  is_duplicate_corpus_eligible: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
}
```

### [src/modules/requests/requests-reopen.service.ts](../src/modules/requests/requests-reopen.service.ts)

#### L23 — interface ReopenRequestInput

```ts
interface ReopenRequestInput {
  actor: PermissionActor;
  protocol: string;
  justification: string;
  closureRef: string;
  ipAddress?: string;
}
```

#### L31 — interface ReopenRequestResult

```ts
interface ReopenRequestResult {
  protocol: string;
  statusId: typeof REOPEN_TARGET.status_id;
  status: typeof REOPEN_TARGET.name;
}
```

### [src/modules/requests/requests-requester-update.repository.ts](../src/modules/requests/requests-requester-update.repository.ts)

#### L13 — interface RequesterUpdateContext

```ts
export interface RequesterUpdateContext {
  request_id: string;
  protocol: string;
  requester_id: string;
  requester_user_id: number | null;
  status_id: number;
  has_triage: boolean;

  title: string;
  request_type: string;
  category: string;
  process_name: string;
  need_description: string;
  problem_opportunity: string;
  expected_result: string;
  justification: string;

  process_description: string;
  process_steps: string;
  systems_used: string;
  execution_frequency: string;
  approximate_volume: string;
  people_involved: number;
  average_duration: string;
  estimated_monthly_effort: string | number;
  has_manual_controls: boolean;
  manual_controls_detail: string | null;
  main_risks: string;
  client_impact: string;
  operational_impact: OperationalImpact;
  desired_deadline: Date | string;
  perceived_criticality: RequestPriority;

  has_process_documentation: boolean | null;
  process_documentation_detail: string | null;
  has_similar_solution: boolean | null;
  similar_solution_detail: string | null;
  depends_on_other_areas: boolean | null;
  other_areas_detail: string | null;
  handles_restricted_info: boolean | null;
  restricted_info_detail: string | null;
  additional_notes: string | null;

  requester_area: string | null;
  requester_department: string | null;
  requester_manager: string | null;
  requester_additional_contact: string | null;
}
```

### [src/modules/requests/requests-requester-update.service.ts](../src/modules/requests/requests-requester-update.service.ts)

#### L36 — interface RequesterUpdateAck

```ts
export interface RequesterUpdateAck {
  protocol: string;
  updated: boolean;
}
```

#### L41 — alias Leaf

```ts
type Leaf = string | number | boolean;
```

#### L42 — alias AttachmentAuditValue

```ts
type AttachmentAuditValue = { id: string; fileName: string };
```

#### L43 — alias AuditValue

```ts
type AuditValue = Leaf | string[] | AttachmentAuditValue[] | null;
```

#### L44 — alias Change

```ts
type Change = { previous: AuditValue; next: AuditValue };
```

#### L45 — alias Changes

```ts
type Changes = Record<string, Change>;
```

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

#### L50 — interface LockedRequestClosure

```ts
interface LockedRequestClosure {
  request_id: string;
  status_id: number;
  closure_ref: string | null;
  meeting_scheduled_for: string | null;
  meeting_link: string | null;
}
```

#### L71 — interface RequestWriteState

```ts
interface RequestWriteState {
  status_id: number;
  closure_ref: string | null;
  reopen_ref: string | null;
  professional_id: string | null;
  mapping_professional_id: string | null;
}
```

#### L124 — interface YesNoDetailColumns

```ts
interface YesNoDetailColumns {
  flag: boolean | null;
  detail: string | null;
}
```

#### L242 — interface RequestInsertReturning

```ts
interface RequestInsertReturning {
  request_id: string;
  protocol: string;
  created_at: Date;
}
```

#### L446 — interface RequestSummaryRow

```ts
interface RequestSummaryRow {
  protocol: string;
  process_name: string;
  priority: RequestPriority | null;
  status: RequestStatus;
  assignee: string | null;
  mapping_assignee: string | null;
  requester_name: string;
  requester_avatar_url: string | null;
  created_at: Date;
}
```

#### L543 — interface RequestWithOwner

```ts
export interface RequestWithOwner {
  detail: RequestDetail;
  requesterEmail: string;
  requesterUserId: number | null;
}
```

#### L618 — interface RequestAttachmentRow

```ts
export interface RequestAttachmentRow {
  attachment_id: string;
  pending_item_id: string | null;
  file_name: string;
  content_type: string;
  size_bytes: string; // bigint do pg
}
```

#### L627 — interface SchedulePreferenceRow

```ts
export interface SchedulePreferenceRow {
  scheduled_for: Date | string;
}
```

#### L1000 — interface CancellationContext

```ts
interface CancellationContext {
  request_id: string;
  protocol: string;
  requester_user_id: number | null;
  status_id: number;
  has_triage: boolean;
  reopen_ref: string | null;
}
```

#### L1046 — interface RequestStatusContext

```ts
export interface RequestStatusContext {
  request_id: string;
  protocol: string;
  created_at: Date | string;
  title: string;
  requester_user_id: number | null;
  /** E-mail declarado no cadastro — usado pelo canal de e-mail do RF31. */
  requester_email?: string | null;
  current_status_id: number | null;
  closure_ref: string | null;
  reopen_ref: string | null;
  current_status_name: string | null;
  current_is_terminal: boolean;
  current_is_restricted: boolean;
  /** `details_professional.user_id` do responsável pela triagem. */
  assignee_user_id: number | null;
  /** `details_professional.user_id` do designado do mapeamento. */
  mapping_assignee_user_id: number | null;
}
```

#### L1067 — interface RequestStatusTarget

```ts
export interface RequestStatusTarget {
  status_id: number;
  name: string;
  is_active: boolean;
  is_restricted: boolean;
  /** Alias camelCase mantido para os guards do serviço (projeção `is_public`). */
  isPublic: boolean;
  /** Status encerra a solicitação; dispara o fechamento da pausa de SLA. */
  isTerminal: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
}
```

#### L1213 — interface RequestBlocksUpdateOptions

```ts
export interface RequestBlocksUpdateOptions {
  categoryId?: number;
  touchLastExternalUpdate?: boolean;
}
```

#### L1299 — interface RequestDraftRecord

```ts
export interface RequestDraftRecord {
  draft: RequestDraftPayload;
  updatedAt: Date;
}
```

#### L1304 — interface RequestDraftRow

```ts
interface RequestDraftRow {
  draft: unknown;
  updated_at: Date | string;
}
```

### [src/modules/requests/requests.schema.ts](../src/modules/requests/requests.schema.ts)

#### L219 — alias UpdateRequestPayload

```ts
export type UpdateRequestPayload = z.infer<typeof updateRequestPayloadSchema>;
```

#### L220 — alias RequesterUpdatePayload

```ts
export type RequesterUpdatePayload = z.infer<typeof requesterUpdatePayloadSchema>;
```

#### L267 — alias AssignRequestPayload

```ts
export type AssignRequestPayload = z.infer<typeof assignRequestSchema>;
```

#### L291 — alias AssignAnalystPayload

```ts
export type AssignAnalystPayload = z.infer<typeof assignAnalystSchema>;
```

#### L307 — alias CancelRequestPayload

```ts
export type CancelRequestPayload = z.infer<typeof cancelRequestSchema>;
```

#### L320 — alias UpdateStatusPayload

```ts
export type UpdateStatusPayload = z.infer<typeof updateStatusSchema>;
```

#### L332 — alias MarkDuplicatePayload

```ts
export type MarkDuplicatePayload = z.infer<typeof markDuplicateSchema>;
```

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

#### L102 — interface AuthenticatedIdentity

```ts
interface AuthenticatedIdentity {
  fullName: string;
  email: string;
}
```

#### L107 — alias RequestActor

```ts
type RequestActor = PermissionActor;
```

#### L109 — interface RequestMutationAcknowledgement

```ts
interface RequestMutationAcknowledgement {
  readonly protocol: string;
  readonly updated: true;
}
```

#### L515 — interface TrackingCaller

```ts
export interface TrackingCaller {
  user?: AuthenticatedUser;
  requesterIdentity?: { name: string; email: string } | null;
}
```

#### L773 — interface TrackingAccess

```ts
interface TrackingAccess {
  mode: TrackingMode;
  row: TrackingRequestRow;
}
```

#### L880 — interface InternalRequestRow

```ts
interface InternalRequestRow {
  request_id: string;
  requester_id: string;
  professional_id: string | null;
  title: string;
  request_type: string;
  category: string;
  process_name: string;
  need_description: string;
  problem_opportunity: string;
  expected_result: string;
  justification: string;
  process_description: string;
  process_steps: string;
  systems_used: string;
  execution_frequency: string;
  approximate_volume: string;
  people_involved: number;
  average_duration: string;
  estimated_monthly_effort: string | number;
  has_manual_controls: boolean;
  manual_controls_detail: string | null;
  main_risks: string;
  client_impact: string;
  operational_impact: OperationalImpact;
  desired_deadline: Date | string;
  perceived_criticality: RequestPriority;
  has_process_documentation: boolean | null;
  process_documentation_detail: string | null;
  has_similar_solution: boolean | null;
  similar_solution_detail: string | null;
  depends_on_other_areas: boolean | null;
  other_areas_detail: string | null;
  handles_restricted_info: boolean | null;
  restricted_info_detail: string | null;
  additional_notes: string | null;
  requester_area: string | null;
  requester_department: string | null;
  requester_manager: string | null;
  requester_additional_contact: string | null;
}
```

### [src/modules/requests/statusTransition.ts](../src/modules/requests/statusTransition.ts)

#### L7 — interface StatusTransitionTarget

```ts
export interface StatusTransitionTarget {
  status_id: number;
  name: string;
  isPublic: boolean;
  isTerminal: boolean;
}
```

#### L14 — interface StatusTransitionInput

```ts
export interface StatusTransitionInput {
  requestId: string;
  target: StatusTransitionTarget;
  updatedBy: string;
  lastTechnicalMessage?: string | null;
  expectedStatusId?: number | null;
}
```

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

#### L8 — interface StatusRow

```ts
export interface StatusRow {
  status_id: number;
  name: string;
  isPublic: boolean;
  isRestricted: boolean;
}
```

#### L15 — interface CategoryRow

```ts
interface CategoryRow {
  category_id: number;
  name: string;
}
```

#### L20 — interface RequestContextRow

```ts
export interface RequestContextRow {
  request_id: string;
  protocol: string;
  professional_id: string | null;
  assignee_user_id: number | null;
  mapping_assignee_user_id: number | null;
  status_id: number;
  reopen_ref: string | null;
  status_name: string | null;
  status_is_restricted: boolean;
  status_is_terminal: boolean;
  category_name: string | null;
  requester_user_id: number | null;
  requester_email?: string | null;
  title: string;
}
```

#### L64 — interface TriageRow

```ts
interface TriageRow {
  triage_id: string;
  adherent_to_scope: "Sim" | "Não" | "";
  adherent_justification: string;
  change_category: "Sim" | "Não" | "";
  new_category: string;
  preliminary_complexity: string;
  perceived_risks: string;
  suggested_responsible: string;
  suggested_responsible_justification: string;
  exit_status: number;
  result: string;
  conclusion_justification: string;
  assignee_user_id: number | null;
  assignee_name: string | null;
  assignee_email: string | null;
  last_technical_message: string | null;
}
```

#### L202 — interface ApplyRequestOutcomeInput

```ts
export interface ApplyRequestOutcomeInput {
  protocol: string;
  categoryId: number | null;
  statusId: number;
  isStatusPublic: boolean;
  lastTechnicalMessage: string | null;
  expectedStatusId: number;
  updatedBy: string;
  trx?: Knex.Transaction;
}
```

### [src/modules/requests/triage/triage.schema.ts](../src/modules/requests/triage/triage.schema.ts)

#### L3 — interface TriageAssignee

```ts
export interface TriageAssignee {
  id: string | null;
  name: string | null;
  email: string | null;
}
```

#### L9 — interface TriageAssessment

```ts
export interface TriageAssessment {
  id: string;
  adherentToScope: "Sim" | "Não" | "";
  adherentJustification: string;
  changeCategory: "Sim" | "Não" | "";
  newCategory: string;
  preliminaryComplexity: string;
  perceivedRisks: string;
  suggestedResponsible: string;
  suggestedResponsibleJustification: string;
  exitStatus: number;
  result: string;
  conclusionJustification: string;
  assignee: TriageAssignee | null;
  lastTechnicalMessage: string | null;
}
```

#### L26 — alias CreateTriagePayload

```ts
export type CreateTriagePayload = Omit<
  TriageAssessment,
  "id" | "assignee" | "lastTechnicalMessage"
> & {
  lastTechnicalMessage?: string | null;
};
```

### [src/modules/requests/triage/triage.service.ts](../src/modules/requests/triage/triage.service.ts)

#### L65 — interface CommitTriageDecisionInput

```ts
interface CommitTriageDecisionInput {
  protocol: string;
  request: RequestContextRow;
  triage: TriageAssessment;
  categoryId: number | null;
  exitStatus: StatusRow;
  actor: NamedPermissionActor;
  ipAddress?: string;
}
```

### [src/modules/sla/engine/contracts/calendar.ts](../src/modules/sla/engine/contracts/calendar.ts)

#### L4 — alias HorarioDaGrade

```ts
export type HorarioDaGrade = Readonly<{
  diaDaSemana: number;
  /** "HH:mm" */
  inicio: string;
  /** "HH:mm", estritamente posterior ao início no mesmo dia. */
  fim: string;
}>;
```

#### L13 — alias FeriadoQualificado

```ts
export type FeriadoQualificado = Readonly<{
  /** Data civil "AAAA-MM-DD". */
  data: string;
  identidade: string;
  referencia: Referencia;
}>;
```

#### L24 — alias CalendarioQualificado

```ts
export type CalendarioQualificado = Readonly<{
  identidade: string;
  versao: string;
  timezone: string;
  grade: readonly HorarioDaGrade[];
  feriados: readonly FeriadoQualificado[];
}>;
```

#### L32 — alias EntradaJornadaUtil

```ts
export type EntradaJornadaUtil = Readonly<{
  janela: Janela;
  calendario?: CalendarioQualificado;
}>;
```

#### L37 — alias MotivoDaLacuna

```ts
export type MotivoDaLacuna =
  | "sem-calendario"
  | "fuso-invalido"
  | "conversao-ambigua"
  | "conversao-inexistente"
  | "cobertura-parcial";
```

#### L44 — alias LacunaDeCalendario

```ts
export type LacunaDeCalendario = Readonly<{
  motivo: MotivoDaLacuna;
  /** Data civil afetada, quando conhecida. */
  data?: string;
  /** Intervalo absoluto somente quando demonstrado. */
  intervalo?: Janela;
}>;
```

#### L52 — alias JornadaUtil

```ts
export type JornadaUtil = Readonly<{
  janela: Janela;
  timezone: string | null;
  /** Intervalos úteis, normalizados, dentro da cobertura. */
  intervalos: readonly Janela[];
  /** Feriados aplicados, por identidade (um dia é excluído uma única vez). */
  feriadosAplicados: readonly string[];
  /** Datas civis cobertas com zero jornada útil. */
  diasSemJornada: readonly string[];
  /** Parte da janela efetivamente examinada. */
  cobertura: readonly Janela[];
  lacunas: readonly LacunaDeCalendario[];
  /** Vocabulário de Conhecimento; não é política universal de precedência. */
  estado: Conhecimento<null>["estado"];
  proveniencia: Readonly<{
    calendario: string | null;
    versao: string | null;
    grade: number;
    feriados: readonly string[];
  }>;
}>;
```

### [src/modules/sla/engine/contracts/consumptionTargetCompatibility.ts](../src/modules/sla/engine/contracts/consumptionTargetCompatibility.ts)

#### L3 — alias DimensaoDeCompatibilidade

```ts
export type DimensaoDeCompatibilidade =
  | "solicitacao"
  | "ciclo"
  | "execucao"
  | "politica"
  | "versao"
  | "instante"
  | "unidade"
  | "precisao"
  | "integridade"
  | "suficiencia"
  | "proveniencia";
```

#### L16 — alias ReferenciasDaAvaliacao

```ts
export type ReferenciasDaAvaliacao = Readonly<{
  solicitacao: string;
  ciclo?: string;
  execucao?: string;
  politica: string;
  versao: string;
  instanteDeAvaliacao: number;
  corte: Referencia;
  unidade: "ms";
  precisao: "ms";
}>;
```

#### L28 — alias EvidenciaDaCompatibilidade

```ts
export type EvidenciaDaCompatibilidade = Readonly<{
  origem: "consumo" | "alvo";
  referencia: ReferenciasDaAvaliacao;
  proveniencia: readonly string[];
  conhecimento: Conhecimento<null>["estado"];
  /** Identidade da execução que produziu o resultado. null = insuficiente; ausente = não fornecida. */
  execucao?: string | null;
}>;
```

#### L37 — alias QualificacaoDaDimensao

```ts
export type QualificacaoDaDimensao = "demonstrada" | "declarada" | "desconhecida" | "incompativel";
```

#### L39 — alias DeclaracaoDeCompatibilidade

```ts
export type DeclaracaoDeCompatibilidade = Readonly<{
  dimensoes: Readonly<Partial<Record<DimensaoDeCompatibilidade, QualificacaoDaDimensao>>>;
  autoridade: string;
}>;
```

#### L44 — alias EntradaCompatibilidade

```ts
export type EntradaCompatibilidade = Readonly<{
  consumo: EvidenciaDaCompatibilidade;
  alvo: EvidenciaDaCompatibilidade;
  declaracao?: DeclaracaoDeCompatibilidade;
}>;
```

#### L50 — alias ResultadoDaDimensao

```ts
export type ResultadoDaDimensao = Readonly<{
  dimensao: DimensaoDeCompatibilidade;
  resultado: "compativel" | "incompativel" | "insuficiente";
  fundamento: string;
}>;
```

#### L56 — alias ResultadoCompatibilidade

```ts
export type ResultadoCompatibilidade = Readonly<{
  estado: Conhecimento<null>["estado"];
  dimensoes: readonly ResultadoDaDimensao[];
  limitacoes: readonly string[];
  proveniencia: Readonly<{
    consumo: readonly string[];
    alvo: readonly string[];
    declaracao: string | null;
  }>;
}>;
```

### [src/modules/sla/engine/contracts/evaluationCandidates.ts](../src/modules/sla/engine/contracts/evaluationCandidates.ts)

#### L4 — alias ParametrosDeSelecao

```ts
export type ParametrosDeSelecao = Readonly<{
  agora: number;
  horizonteEmMs: number;
  expediente?: readonly Janela[];
  pagina?: Readonly<{ visualizadas: readonly string[]; proximaPagina: readonly string[] }>;
}>;
```

#### L11 — alias AvaliacaoAnterior

```ts
export type AvaliacaoAnterior = Readonly<{
  instanteDeAvaliacao: number;
  validoAte: number;
  condicoes: readonly string[];
}>;
```

#### L17 — alias EventoModificador

```ts
export type EventoModificador = Readonly<{
  identidade: string;
  solicitacao: string;
  instante: number;
  tipo: "status" | "prioridade" | "pausa" | "politica" | "calendario";
}>;
```

#### L24 — alias SolicitacaoParaProcessar

```ts
export type SolicitacaoParaProcessar = Readonly<{
  solicitacao: string;
  /** Próximo marco temporal determinável pelos componentes certificados. */
  proximaTransicaoTemporal?: number;
  condicoesAtuais: readonly string[];
  elegibilidade: "elegivel" | "suspensa" | "nao-elegivel";
  evidencia: "suficiente" | "insuficiente" | "divergente";
}>;
```

#### L33 — alias EntradaSelecao

```ts
export type EntradaSelecao = Readonly<{
  parametros: ParametrosDeSelecao;
  solicitacoes: readonly SolicitacaoParaProcessar[];
  avaliacoes: Readonly<Record<string, AvaliacaoAnterior>>;
  eventos: readonly EventoModificador[];
}>;
```

#### L40 — alias MotivoDaCandidatura

```ts
export type MotivoDaCandidatura =
  "evento-modificador" | "marco-temporal" | "sobre-demanda" | "proxima-pagina" | "reconciliacao";
```

#### L42 — alias ClasseDePrioridade

```ts
export type ClasseDePrioridade = "invalidacao" | "temporal" | "interativa" | "reconciliacao";
```

#### L44 — alias Modalidade

```ts
export type Modalidade = "recuperacao" | "transicao-prevista" | "recalculo";
```

#### L45 — alias Relevancia

```ts
export type Relevancia = "interativa" | "global";
```

#### L47 — alias Candidatura

```ts
export type Candidatura = Readonly<{
  solicitacao: string;
  /** Identidade determinística, compatível com deduplicação posterior. */
  identidade: string;
  motivo: MotivoDaCandidatura;
  classeDePrioridade: ClasseDePrioridade;
  instanteDeterminante: number;
  conhecimento: Conhecimento<null>["estado"];
  modalidade: Modalidade;
  relevancia: Relevancia;
  foraDaPagina: boolean;
  previsao?: Readonly<{ validaAte: number; aproveitada: false }>;
}>;
```

#### L61 — alias NaoElegivel

```ts
export type NaoElegivel = Readonly<{
  solicitacao: string;
  motivo:
    | "previsao-valida"
    | "fora-do-horizonte"
    | "elegibilidade"
    | "sem-necessidade-demonstrada"
    | "sem-relevancia";
}>;
```

#### L71 — alias ResultadoSelecao

```ts
export type ResultadoSelecao = Readonly<{
  candidaturas: readonly Candidatura[];
  naoElegiveis: readonly NaoElegivel[];
  necessitaReconciliacao: boolean;
  dentroDoExpediente: boolean | null;
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/evaluationChangeCommunication.ts](../src/modules/sla/engine/contracts/evaluationChangeCommunication.ts)

#### L4 — alias AlteracaoDisponibilizada

```ts
export type AlteracaoDisponibilizada = Readonly<{
  identidade: string;
  solicitacao: string;
  execucaoRef?: string;
  versao: string;
  referencia: string;
  instante: number;
  impacto: "composicao" | "ordenacao" | "filtragem";
  global: boolean;
  pagina?: string;
  autorizada: boolean;
  custodia: string | null;
}>;
```

#### L19 — alias ParametrosDeComunicacao

```ts
export type ParametrosDeComunicacao = Readonly<{
  agora: number;
  janelaDeConsolidacaoEmMs: number;
  maximoDeSolicitacoes?: number;
}>;
```

#### L25 — alias EntradaComunicacao

```ts
export type EntradaComunicacao = Readonly<{
  parametros: ParametrosDeComunicacao;
  alteracoes: readonly AlteracaoDisponibilizada[];
  escopo: Readonly<{ solicitacoes: readonly string[]; pagina?: string }>;
  ultimaSincronizacao?: number;
}>;
```

#### L32 — alias ComunicacaoConsolidada

```ts
export type ComunicacaoConsolidada = Readonly<{
  identidade: string;
  janela: Readonly<{ inicio: number; fim: number }>;
  /** Solicitações distintas impactadas, ordenadas. */
  solicitacoes: readonly string[];
  quantidadeDeSolicitacoes: number;
  /** Identidades originais preservadas. */
  alteracoes: readonly string[];
  versoes: readonly string[];
  referencias: readonly string[];
  impacto: readonly ("composicao" | "ordenacao" | "filtragem")[];
  global: boolean;
  /** Disponibilizada pelo motor; a sincronização pelo consumidor é distinta. */
  disponibilizada: true;
  sincronizada: false;
}>;
```

#### L49 — alias MotivoDeIgnoracao

```ts
export type MotivoDeIgnoracao =
  "nao-autorizada" | "fora-do-escopo" | "duplicada" | "sem-solicitacao" | "ja-sincronizada";
```

#### L52 — alias ResultadoComunicacao

```ts
export type ResultadoComunicacao = Readonly<{
  comunicacoes: readonly ComunicacaoConsolidada[];
  ignoradas: readonly Readonly<{ identidade: string; motivo: MotivoDeIgnoracao }>[];
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/evaluationCoordination.ts](../src/modules/sla/engine/contracts/evaluationCoordination.ts)

#### L4 — alias ParametrosDeCoordenacao

```ts
export type ParametrosDeCoordenacao = Readonly<{
  agora: number;
  maxConcorrencia: number;
  tamanhoDoLote: number;
  intervaloEntreLotesEmMs: number;
  esperaMaximaEmMs: number;
  reservaInterativa: number;
}>;
```

#### L13 — alias EventoTardio

```ts
export type EventoTardio = Readonly<{
  identidade: string;
  ocorrencia: number;
  disponibilidade: number;
  solicitacao: string;
  execucao?: string;
}>;
```

#### L21 — alias TrabalhoDeAvaliacao

```ts
export type TrabalhoDeAvaliacao = Readonly<{
  identidade: string;
  solicitacao: string;
  ciclo?: string;
  execucao?: string;
  prioridade: number;
  prioridadeHerdada?: number;
  interativo: boolean;
  enfileiradoEm: number;
  corteDasEvidencias: number;
  estado: "pendente" | "em-execucao" | "interrompido";
  modalidade: "recuperacao" | "transicao-prevista" | "recalculo";
  conhecimento: Conhecimento<null>["estado"];
}>;
```

#### L36 — alias EntradaCoordenacao

```ts
export type EntradaCoordenacao = Readonly<{
  parametros: ParametrosDeCoordenacao;
  trabalhos: readonly TrabalhoDeAvaliacao[];
  eventosTardios?: readonly EventoTardio[];
}>;
```

#### L42 — alias TrabalhoSelecionado

```ts
export type TrabalhoSelecionado = Readonly<{
  identidade: string;
  solicitacao: string;
  prioridadeEfetiva: number;
  modalidade: TrabalhoDeAvaliacao["modalidade"];
  interativo: boolean;
  promovidoPorEspera: boolean;
  motivo: "prioridade" | "interativo" | "recuperacao";
}>;
```

#### L52 — alias ResultadoCoordenacao

```ts
export type ResultadoCoordenacao = Readonly<{
  selecionados: readonly TrabalhoSelecionado[];
  adiados: readonly string[];
  deduplicados: readonly string[];
  /** Trabalhos com acontecimento tardio: exigem nova avaliação e não podem ser concluídos como antes. */
  invalidados: readonly string[];
  recuperaveis: readonly string[];
  protegidos: readonly string[];
  proximoAcionamentoEm?: number;
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/evaluationPublication.ts](../src/modules/sla/engine/contracts/evaluationPublication.ts)

#### L4 — alias ResultadoDisponibilizado

```ts
export type ResultadoDisponibilizado = Readonly<{
  evaluationId: string;
  solicitacao: string;
  cicloRef: string | null;
  execucaoRef: string;
  policyVersionId: number | null;
  knowledgeState: EstadoDeConhecimento;
  publicavel: boolean;
  instanteAvaliacao: number;
  corte: number;
  supersededBy: string | null;
  consolidadoEm: number | null;
  proveniencia: readonly string[];
}>;
```

#### L19 — alias ConsultaDeDisponibilizacao

```ts
export type ConsultaDeDisponibilizacao = Readonly<{
  solicitacao: string;
  execucaoRef?: string;
  instanteDaConsulta: number;
  corteDaConsulta: number;
  autorizado: boolean;
  custodia: string | null;
}>;
```

#### L28 — alias EstadoDeDisponibilidade

```ts
export type EstadoDeDisponibilidade =
  | "valido-atual"
  | "desatualizado"
  | "insuficiente"
  | "divergente"
  | "inexistente"
  | "nao-autorizado";
```

#### L36 — alias ResultadoDaDisponibilizacao

```ts
export type ResultadoDaDisponibilizacao = Readonly<{
  estado: EstadoDeDisponibilidade;
  avaliacao?: ResultadoDisponibilizado;
  /** Todas as representações, sem reclassificação retroativa. */
  historico: readonly ResultadoDisponibilizado[];
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
  proveniencia: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/evaluationTriggers.ts](../src/modules/sla/engine/contracts/evaluationTriggers.ts)

#### L5 — alias EventoOperacional

```ts
export type EventoOperacional = Readonly<{
  identidade: string;
  solicitacao: string;
  execucao?: string;
  ciclo?: string;
  instante: number;
  disponivelEm?: number;
  tipo: "status" | "prioridade" | "pausa" | "politica" | "calendario" | "metadado" | "irrelevante";
  /** Para política/configuração: instante a partir do qual a alteração se aplica. */
  aplicavelEm?: number;
}>;
```

#### L18 — alias ParametrosDeAcionamento

```ts
export type ParametrosDeAcionamento = Readonly<{
  agora: number;
  corte: number;
  janelaDeConsolidacaoEmMs: number;
  limiteDeEsperaEmMs: number;
}>;
```

#### L25 — alias EntradaAcionamento

```ts
export type EntradaAcionamento = Readonly<{
  parametros: ParametrosDeAcionamento;
  eventos: readonly EventoOperacional[];
  /** Resultado efetivo de OPS-001. */
  selecao: ResultadoSelecao;
  avaliacoes?: Readonly<Record<string, Readonly<{ instanteDeAvaliacao: number }>>>;
}>;
```

#### L33 — alias MotivoDoAcionamento

```ts
export type MotivoDoAcionamento =
  | "consumo"
  | "meta"
  | "classificacao"
  | "identidade"
  | "condicoes-temporais"
  | "politica"
  | "calendario"
  | "fila";
```

#### L42 — alias ModalidadeDoAcionamento

```ts
export type ModalidadeDoAcionamento = "recuperacao" | "transicao-prevista" | "recalculo";
```

#### L44 — alias Acionamento

```ts
export type Acionamento = Readonly<{
  /** Chave determinística e idempotente. */
  identidade: string;
  solicitacao: string;
  execucao?: string;
  ciclo?: string;
  motivos: readonly MotivoDoAcionamento[];
  /** Identidades dos acontecimentos originais preservadas. */
  eventos: readonly string[];
  instanteDeterminante: number;
  modalidade: ModalidadeDoAcionamento;
  conhecimento: Conhecimento<null>["estado"];
  consolidado: boolean;
}>;
```

#### L59 — alias EventoNaoAcionado

```ts
export type EventoNaoAcionado = Readonly<{
  evento: string;
  motivo:
    "irrelevante" | "indisponivel" | "insuficiente" | "conflitante" | "fora-de-aplicabilidade";
}>;
```

#### L65 — alias ResultadoAcionamento

```ts
export type ResultadoAcionamento = Readonly<{
  acionamentos: readonly Acionamento[];
  naoAcionados: readonly EventoNaoAcionado[];
  necessitaReconciliacao: boolean;
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/executionIdentity.ts](../src/modules/sla/engine/contracts/executionIdentity.ts)

#### L3 — alias TipoDeAcontecimento

```ts
export type TipoDeAcontecimento =
  | "criacao"
  | "encerramento"
  | "cancelamento"
  | "reabertura"
  | "prioridade"
  | "meta"
  | "pausa"
  | "retomada";
```

#### L14 — alias AcontecimentoDeExecucao

```ts
export type AcontecimentoDeExecucao = Readonly<{
  identidade: string;
  tipo: TipoDeAcontecimento;
  instante: number;
  referencia: Referencia;
  /** Identidade qualificada da obrigação de SLA, quando conhecida. */
  obrigacao?: string;
  motivo?: string;
  referenciaDeReabertura?: string;
}>;
```

#### L25 — alias EntradaIdentidade

```ts
export type EntradaIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  acontecimentos: readonly AcontecimentoDeExecucao[];
  /** `requests.reopen_ref` qualificado, quando disponível. */
  referenciaDeReabertura?: string;
  /** `requests.last_reopened_at` qualificado, quando disponível. */
  ultimaReabertura?: number;
  /** Suficiência do conjunto de acontecimentos, atestada externamente. */
  coberturaDeAcontecimentos: "comprovada" | "nao-demonstrada";
  /** Precedência causal qualificada entre acontecimentos simultâneos, se houver. */
  precedenciasQualificadas?: readonly (readonly [string, string])[];
}>;
```

#### L43 — alias IdentidadeDeExecucao

```ts
export type IdentidadeDeExecucao = Readonly<{
  solicitacao: string;
  ciclo: string;
  execucao: string;
  obrigacao: string | null;
  inicio: number;
  fim?: number;
  estado: "aberta" | "encerrada";
  proveniencia: readonly string[];
  referencias: readonly Referencia[];
}>;
```

#### L55 — alias ResultadoIdentidade

```ts
export type ResultadoIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  execucoes: readonly IdentidadeDeExecucao[];
  conhecimento: Conhecimento<null>["estado"];
  excluidas: readonly string[];
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/executionSuspension.ts](../src/modules/sla/engine/contracts/executionSuspension.ts)

#### L6 — alias ReferenciaDePertenca

```ts
export type ReferenciaDePertenca = Readonly<{
  solicitacao: string;
  ciclo: string;
  execucao: string;
  evidencia: readonly [string, ...string[]];
}>;
```

#### L13 — alias SuspensaoAssociavel

```ts
export type SuspensaoAssociavel = Readonly<{
  suspensao: SuspensaoQualificada;
  pertenca?: ReferenciaDePertenca;
}>;
```

#### L18 — alias EntradaAssociacao

```ts
export type EntradaAssociacao = Readonly<{
  execucao: IdentidadeDeExecucao;
  corte: Referencia;
  suspensoes: readonly SuspensaoAssociavel[];
  /** Cobertura atestada do histórico de suspensões. */
  coberturaDeSuspensoes?: readonly Janela[];
}>;
```

#### L26 — alias SuspensaoDaExecucao

```ts
export type SuspensaoDaExecucao = Readonly<{
  identidade: string;
  /** Recorte do intervalo original pela execução e pelo corte. */
  intervalo: Janela;
  original: Janela;
  motivo: string;
  referencia: Referencia;
  origem: SuspensaoQualificada["origem"];
  estado: "vigente" | "encerrada";
}>;
```

#### L37 — alias ResultadoAssociacao

```ts
export type ResultadoAssociacao = Readonly<{
  /** Execução recebida, preservada sem alteração. */
  execucao: IdentidadeDeExecucao;
  associadas: readonly SuspensaoDaExecucao[];
  /** União das suspensões associadas, recortada pela execução. */
  composicao: readonly Janela[];
  naoPertencentes: readonly string[];
  exteriores: readonly string[];
  insuficientes: readonly string[];
  divergentes: readonly string[];
  excluidas: readonly string[];
  cobertura: readonly Janela[];
  conhecimento: Conhecimento<null>["estado"];
  limitacoes: readonly string[];
  proveniencia: Readonly<{
    execucao: string;
    suspensoes: readonly string[];
    composicao: readonly string[];
  }>;
}>;
```

### [src/modules/sla/engine/contracts/foundation.ts](../src/modules/sla/engine/contracts/foundation.ts)

#### L2 — alias Instante

```ts
export type Instante = number;
```

#### L3 — alias Duracao

```ts
export type Duracao = number;
```

#### L4 — alias Janela

```ts
export type Janela = Readonly<{ inicio: Instante; fim: Instante }>;
```

#### L5 — alias Referencia

```ts
export type Referencia = Readonly<{
  origem: string;
  revisao: string;
  asOf: Instante;
  precisao: "ms";
  fusoDeclarado: string;
}>;
```

#### L12 — alias Fato

```ts
export type Fato<T> = Readonly<{ identidade: string; referencia: Referencia; conteudo: T }>;
```

#### L14 — alias Lacunas

```ts
type Lacunas = readonly [string, ...string[]];
```

#### L15 — alias Conhecimento

```ts
export type Conhecimento<T> =
  | { readonly estado: "determinado"; readonly valor: T }
  | { readonly estado: "ausente"; readonly fonte: string }
  | { readonly estado: "insuficiente"; readonly lacunas: Lacunas }
  | { readonly estado: "divergente"; readonly evidencias: readonly [string, string] }
  | {
      readonly estado: "parcial";
      readonly parcela: T;
      readonly cobertura: readonly [Janela, ...Janela[]];
      readonly lacunas: Lacunas;
    };
```

#### L28 — alias EstadoDeConhecimento

```ts
export type EstadoDeConhecimento = Conhecimento<unknown>["estado"];
```

#### L30 — alias Operacao

```ts
export type Operacao<T> =
  | { readonly ok: true; readonly valor: T }
  | {
      readonly ok: false;
      readonly motivo: string;
      readonly posicao?: number;
      readonly lado?: "esquerda" | "direita";
    };
```

### [src/modules/sla/engine/contracts/identityDiagnosis.ts](../src/modules/sla/engine/contracts/identityDiagnosis.ts)

#### L9 — alias RepresentacaoHistorica

```ts
export type RepresentacaoHistorica = Readonly<{
  solicitacao: string;
  ciclo?: string;
  registro: string;
  representacao: string;
  acontecimento?: string;
  revisao?: Referencia;
  status: string;
  instanteEfetivo?: number;
  instanteDeRegistro?: number;
  disponibilidade: Referencia;
  assinatura: string;
}>;
```

#### L23 — alias AchadoDeIdentidade

```ts
export type AchadoDeIdentidade =
  | Readonly<{ tipo: "repetida"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "equivalente"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "mesmo-acontecimento-equivalente"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "mesmo-acontecimento-incompativel"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "distinta"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "identidade-insuficiente"; registros: readonly [string, string] }>
  | Readonly<{ tipo: "ciclos-distintos"; registros: readonly [string, string] }>
  | Readonly<{
      tipo: "revisao-sem-prevalencia";
      registros: readonly [string, string];
      revisoes: readonly [Referencia, Referencia];
      autoridadeDeclarada?: string;
    }>
  | Readonly<{ tipo: "colisao"; identificador: string; usos: readonly string[] }>;
```

#### L39 — alias DiagnosticoDeIdentidade

```ts
export type DiagnosticoDeIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  /** Reutiliza o vocabulário de Conhecimento sem inventar carga parcial temporal. */
  estado: Conhecimento<null>["estado"];
  representacoes: readonly RepresentacaoHistorica[];
  achados: readonly AchadoDeIdentidade[];
  /** Registros cuja disponibilidade é posterior ao corte. */
  excluidas: readonly string[];
}>;
```

#### L50 — alias EntradaDiagnostico

```ts
export type EntradaDiagnostico = Readonly<{
  solicitacao: string;
  corte: Referencia;
  representacoes: readonly RepresentacaoHistorica[];
  /** Presença de autoridade declarada não elege vencedor. */
  autoridadeDePrevalencia?: string;
}>;
```

### [src/modules/sla/engine/contracts/operationalFacts.ts](../src/modules/sla/engine/contracts/operationalFacts.ts)

#### L13 — alias Conteudo

```ts
type Conteudo = Readonly<
  {
    solicitacao: string;
    escritor?: string;
    composto?: string;
    contexto?: string;
  } & (
    | { tipo: "evento"; acao: string; efetivo?: Instante }
    | { tipo: "transicao"; origem?: string; destino?: string; efetivo?: Instante }
    | { tipo: "snapshot"; estado: string; observado?: Instante }
  )
>;
```

#### L27 — alias ObservacaoOperacional

```ts
export type ObservacaoOperacional = Readonly<{
  registro: string;
  fato: Fato<Conteudo>;
}>;
```

#### L32 — alias Precedencia

```ts
export type Precedencia = Readonly<{
  antes: string;
  depois: string;
  evidencia: string;
  referencia: Referencia;
}>;
```

#### L40 — alias CoberturaHistorica

```ts
export type CoberturaHistorica = Readonly<{
  evidencia: string;
  referencia: Referencia;
  conhecida: readonly Janela[];
  completa: readonly Janela[];
}>;
```

#### L47 — alias LoteDeObservacoes

```ts
export type LoteDeObservacoes = Readonly<
  {
    solicitacao: string;
    corte: Referencia;
    // Escopo explícito de pontos discretos: inicio <= t < fim, t <= corte.asOf.
    janela: Janela;
    fonte: string;
  } & (
    | { estado: "ausente" }
    | {
        estado: "presente";
        observacoes: readonly ObservacaoOperacional[];
        precedencias: readonly Precedencia[];
        cobertura?: CoberturaHistorica;
      }
  )
>;
```

#### L65 — alias Par

```ts
export type Par = readonly [string, string];
```

#### L66 — alias FatosNormalizados

```ts
export type FatosNormalizados = Readonly<{
  fatos: readonly Fato<Conteudo>[];
  diretas: readonly Precedencia[];
  obrigatorias: readonly Par[];
  incomparaveis: readonly Par[];
}>;
```

#### L74 — alias Normalizacao

```ts
export type Normalizacao = Readonly<{
  lote: LoteDeObservacoes;
  conhecimento: Conhecimento<FatosNormalizados>;
  ordemConhecida?: FatosNormalizados;
  aceitas: readonly ObservacaoOperacional[];
  diretas: readonly Precedencia[];
  exteriores: readonly string[];
  semInstante: readonly string[];
  pendentes: readonly Precedencia[];
  conhecida: readonly Janela[];
  completa: readonly Janela[];
  lacunasTemporais: readonly Janela[];
}>;
```

### [src/modules/sla/engine/contracts/policyBinding.ts](../src/modules/sla/engine/contracts/policyBinding.ts)

#### L11 — alias Criacao

```ts
type Criacao = Readonly<{ solicitacao: string; instante: Instante }>;
```

#### L12 — alias CriacaoOrdinaria

```ts
export type CriacaoOrdinaria = Fato<Criacao & { readonly natureza: "ordinaria" }>;
```

#### L13 — alias EventoDeOrigem

```ts
export type EventoDeOrigem =
  | CriacaoOrdinaria
  | Fato<
      Criacao & {
        readonly natureza: "reabertura" | "preexistente" | "retroativa" | "indefinida";
      }
    >;
```

#### L21 — alias Versao

```ts
type Versao = Readonly<{ versao: string; numero: number; criadaEm: Instante }>;
```

#### L25 — alias AtivacaoQualificada

```ts
export type AtivacaoQualificada = Fato<
  Versao &
    Readonly<{
      estado: "ativada";
      ativadaEm: Instante;
      vigenciaDesde: Instante;
      corteAplicacao: Instante;
      limite: Readonly<{ tipo: "fim" | "confirmadaAte"; instante: Instante }> | null;
    }>
>;
```

#### L35 — alias EvidenciaVersao

```ts
export type EvidenciaVersao = AtivacaoQualificada | Fato<Versao & { readonly estado: "rascunho" }>;
```

#### L38 — alias AtestadoHistorico

```ts
export type AtestadoHistorico = Fato<
  Criacao &
    Readonly<{
      criacao: string;
      abrangencia: "integral" | "incompleta";
    }>
>;
```

#### L46 — alias EntradaVinculo

```ts
export type EntradaVinculo = Readonly<{
  solicitacao: string;
  corte: Referencia;
  criacao: EventoDeOrigem;
  historico:
    | Readonly<{ estado: "ausente"; fonte: string; referencia: Referencia }>
    | Readonly<{
        estado: "presente";
        versoes: readonly EvidenciaVersao[];
        atestados: readonly AtestadoHistorico[];
      }>;
}>;
```

#### L59 — alias VinculoDeCriacao

```ts
export type VinculoDeCriacao = Readonly<{
  solicitacao: string;
  criacao: CriacaoOrdinaria;
  versao: string;
  corte: Referencia;
  fundamento: "vigência inequívoca na criação ordinária";
  ativacoes: readonly AtivacaoQualificada[];
  atestados: readonly AtestadoHistorico[];
}>;
```

#### L69 — alias AvaliacaoVinculo

```ts
export type AvaliacaoVinculo = Readonly<{
  conhecimento: Conhecimento<VinculoDeCriacao>;
  entrada: EntradaVinculo;
  excluidas: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/provenance.ts](../src/modules/sla/engine/contracts/provenance.ts)

#### L10 — alias ProvenienciaDeMudanca

```ts
export type ProvenienciaDeMudanca = Readonly<{
  /** Identidade histórica usada pela trajetória (06). */
  acontecimento: string;
  /** Identidade versionada do fato (03). */
  identidade: string;
  referencia: Referencia;
  escritor?: string;
  contexto?: string;
}>;
```

#### L20 — alias ProvenienciaDePrecedencia

```ts
export type ProvenienciaDePrecedencia = Readonly<{
  antes: string;
  depois: string;
  rotulo: string;
  referencia: Referencia;
}>;
```

#### L27 — alias ProvenienciaDeInterpretacao

```ts
export type ProvenienciaDeInterpretacao = Readonly<{
  /** Identidade da evidência de interpretação no consumidor (06). */
  evidencia: string;
  status: string;
  /** Identidade da observação de Status (05). */
  identidade: string;
  /** Corte usado pela interpretação (05). */
  referencia: Referencia;
  provas: readonly string[];
  classificacao: ClassificacaoConsume;
}>;
```

#### L39 — alias ProvenienciaDaNormalizacao

```ts
export type ProvenienciaDaNormalizacao = Readonly<{
  /** Estado de conhecimento da fonte, preservado sem conversão. */
  estado: "determinado" | "ausente" | "insuficiente" | "divergente" | "parcial";
  mudancas: readonly ProvenienciaDeMudanca[];
  /** Associações que não puderam ser transportadas, com o motivo por identidade. */
  naoTransportadas: readonly string[];
}>;
```

#### L47 — alias ProvenienciaDeSegmento

```ts
export type ProvenienciaDeSegmento = Readonly<{
  intervalo: Janela;
  classificacao: ClassificacaoConsume;
  provas: readonly string[];
}>;
```

#### L53 — alias ProvenienciaDeExclusao

```ts
export type ProvenienciaDeExclusao = Readonly<{
  intervalo: Janela;
  motivo: MotivoExclusao;
}>;
```

#### L59 — alias ProvenienciaDeSustentacao

```ts
export type ProvenienciaDeSustentacao = Readonly<{
  /** Identidade da evidência de interpretação no consumidor (06). */
  evidencia: string;
  status: string;
  segmentos: readonly ProvenienciaDeSegmento[];
  excluidos: readonly ProvenienciaDeExclusao[];
}>;
```

#### L67 — alias ProvenienciaDoTrajeto

```ts
export type ProvenienciaDoTrajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  mudancas: readonly ProvenienciaDeMudanca[];
  precedencias: readonly ProvenienciaDePrecedencia[];
  interpretacoes: readonly ProvenienciaDeInterpretacao[];
  sustentacoes: readonly ProvenienciaDeSustentacao[];
  naoTransportadas: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/slaEvaluation.ts](../src/modules/sla/engine/contracts/slaEvaluation.ts)

#### L6 — alias EncerramentoDaExecucao

```ts
export type EncerramentoDaExecucao = Readonly<{ instante: number; referencia: Referencia }>;
```

#### L8 — alias EntradaAvaliacao

```ts
export type EntradaAvaliacao = Readonly<{
  consumo: ResultadoCooperacao;
  alvo: EntradaAlvo;
  compatibilidade: CompatibilidadeConsumoAlvo;
  referencias: Readonly<{ consumo: ReferenciasDaAvaliacao; alvo: ReferenciasDaAvaliacao }>;
  encerramento?: EncerramentoDaExecucao;
}>;
```

#### L16 — alias ClassificacaoSla

```ts
export type ClassificacaoSla = "em-curso" | "no-limite" | "violado" | "cumprido";
```

#### L18 — alias AvaliacaoDeterminada

```ts
export type AvaliacaoDeterminada = Readonly<{
  consumoEmMs: number;
  alvoEmMs: number;
  saldoEmMs: number;
  percentual: number;
  comparacao: "inferior" | "igual" | "superior";
  classificacao: ClassificacaoSla;
  meta: Readonly<{ identidade: string; camada: string }>;
  proveniencia: readonly string[];
}>;
```

#### L29 — alias ResultadoAvaliacao

```ts
export type ResultadoAvaliacao = Readonly<{
  conhecimento: Conhecimento<AvaliacaoDeterminada>;
  entrada: EntradaAvaliacao;
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/statusMetadata.ts](../src/modules/sla/engine/contracts/statusMetadata.ts)

#### L13 — alias Status

```ts
type Status = Readonly<{ status: string; nome?: string }>;
```

#### L14 — alias ObservacaoStatus

```ts
export type ObservacaoStatus = Fato<Status & { readonly instante: Instante }>;
```

#### L17 — alias Extremo

```ts
type Extremo = Readonly<{ instante: Instante; incluido: boolean | null }>;
```

#### L18 — alias LinhaStatus

```ts
export type LinhaStatus = Fato<
  Status &
    Readonly<{
      grade: string;
      inicio: Extremo;
      fim: Extremo;
      modoTemporal: string | null;
      etapa: string | null;
      nextStageId: number | null;
    }>
>;
```

#### L30 — alias GradeQualificada

```ts
export type GradeQualificada =
  | Readonly<{ estado: "ausente"; fonte: string; referencia: Referencia }>
  | Readonly<{ estado: "presente"; grade: string; linhas: readonly LinhaStatus[] }>;
```

#### L34 — alias ConsultaStatus

```ts
export type ConsultaStatus = Readonly<{
  observacao: ObservacaoStatus;
  corte: Referencia;
  catalogo: GradeQualificada;
}>;
```

#### L40 — alias ClassificacaoConsume

```ts
export type ClassificacaoConsume =
  | Readonly<{ etapa: "assignment"; contexto: "triage" | "mapping" }>
  | Readonly<{ etapa: "triage" | "mapping" | "development" | "homologation"; contexto: null }>;
```

#### L44 — alias MotivoExclusao

```ts
export type MotivoExclusao =
  | "fronteira-indeterminada"
  | "sem-evidencia"
  | "modo-exterior"
  | "classificacao-nao-demonstrada"
  | "evidencia-contraditoria";
```

#### L52 — alias SegmentoDeSustentacao

```ts
export type SegmentoDeSustentacao = Readonly<{
  intervalo: Janela;
  classificacao: ClassificacaoConsume;
  provas: readonly string[];
}>;
```

#### L58 — alias RegiaoExcluida

```ts
export type RegiaoExcluida = Readonly<{
  intervalo: Janela;
  motivo: MotivoExclusao;
}>;
```

#### L64 — alias SustentacaoIntervalar

```ts
export type SustentacaoIntervalar = Readonly<{
  segmentos: readonly SegmentoDeSustentacao[];
  excluidos: readonly RegiaoExcluida[];
}>;
```

#### L69 — alias ContextoTemporalStatus

```ts
export type ContextoTemporalStatus = ClassificacaoConsume &
  Readonly<{
    modo: "consume";
    observacao: ObservacaoStatus;
    corte: Referencia;
    provas: readonly LinhaStatus[];
    // Extensão temporal demonstrada pelas provas disponíveis. Não é vigência oficial.
    // extensao reúne todas as regiões conexas sustentadas; componente é a que contém
    // o instante consultado; suporte é o maior subintervalo uniforme dentro dela;
    // uniforme só é falso quando há variação demonstrada, nunca por desconhecimento.
    extensao: readonly Janela[];
    componente: Janela;
    suporte: Janela;
    uniforme: boolean;
    // Sustentação por segmento: preserva quais provas sustentam cada trecho e por
    // que os demais foram excluídos. Não declara vigência nem estabilidade oficiais.
    sustentacao: SustentacaoIntervalar;
  }>;
```

#### L88 — alias ResultadoStatus

```ts
export type ResultadoStatus = Operacao<
  Readonly<{
    conhecimento: Conhecimento<ContextoTemporalStatus>;
    entrada: ConsultaStatus;
    excluidas: readonly string[];
  }>
>;
```

### [src/modules/sla/engine/contracts/statusModeConsumption.ts](../src/modules/sla/engine/contracts/statusModeConsumption.ts)

#### L5 — alias LinhaDeGradeQualificada

```ts
export type LinhaDeGradeQualificada = Readonly<{
  status: string;
  nome?: string;
  core?: boolean;
  modo: ModoDeSla;
  vigencia: Janela;
  referencia: Referencia;
  revisao: string;
  terminalidade: "terminal" | "nao-terminal" | "desconhecida";
  pausaOperacional: boolean;
}>;
```

#### L17 — alias EntradaModo

```ts
export type EntradaModo = Readonly<{
  status: string;
  instante: number;
  corte: Referencia;
  referenciaDaGrade: string;
  completudeDaGrade: "comprovada" | "nao-demonstrada";
  grade: readonly LinhaDeGradeQualificada[];
}>;
```

#### L26 — alias ClassificacaoDeModo

```ts
export type ClassificacaoDeModo = Readonly<{
  status: string;
  modo: ModoDeSla;
  vigencia: Janela;
  referencia: Referencia;
  revisao: string;
  terminalidade: "terminal" | "nao-terminal" | "desconhecida";
  pausaOperacional: boolean;
  proveniencia: readonly string[];
}>;
```

#### L37 — alias ResultadoModo

```ts
export type ResultadoModo = Readonly<{
  conhecimento: Conhecimento<ClassificacaoDeModo>;
  entrada: EntradaModo;
  candidatas: readonly string[];
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/statusTrajectory.ts](../src/modules/sla/engine/contracts/statusTrajectory.ts)

#### L15 — alias Interpretacao

```ts
type Interpretacao =
  | ({ modo: "consume" } & ClassificacaoConsume)
  | {
      modo:
        | "pause"
        | "wait"
        | "close_cycle_wait"
        | "close_cycle"
        | "close_terminal"
        | "none"
        | "desconhecido";
    }
  | { modo: "contraditorio"; par: readonly [string, string] };
```

#### L30 — alias Dado

```ts
type Dado = Readonly<
  { solicitacao: string } & (
    | { tipo: "inicial"; antesDe: Instante; status: string }
    | { tipo: "historico"; janela: Janela; completo: boolean; destinoNoInstante: boolean | null }
    | {
        tipo: "mudanca";
        acontecimento: string;
        instante: Instante;
        origem: string;
        destino: string;
      }
    | { tipo: "precedencia"; antes: string; depois: string }
    | { tipo: "snapshot"; instante: Instante; status: string }
    | {
        tipo: "interpretacao";
        status: string;
        vigencia: Janela;
        estavel: boolean;
        valor: Readonly<Interpretacao>;
      }
  )
>;
```

#### L53 — alias EvidenciaTrajeto

```ts
export type EvidenciaTrajeto = Fato<Dado>;
```

#### L54 — alias EntradaTrajeto

```ts
export type EntradaTrajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  evidencias: readonly EvidenciaTrajeto[];
}>;
```

#### L60 — alias TrechoStatus

```ts
export type TrechoStatus = Readonly<{
  intervalo: Janela;
  status: string;
  entradaPor: string;
  classificacao: ClassificacaoConsume;
  provas: readonly string[];
}>;
```

#### L67 — alias Trajeto

```ts
export type Trajeto = Readonly<{
  solicitacao: string;
  janela: Janela;
  corte: Referencia;
  trechos: readonly TrechoStatus[];
  mudancas: readonly string[];
  sustentacao: readonly string[];
}>;
```

#### L75 — alias ResultadoTrajeto

```ts
export type ResultadoTrajeto = Operacao<
  Readonly<{
    conhecimento: Conhecimento<Trajeto>;
    entrada: EntradaTrajeto;
    excluidas: readonly string[];
  }>
>;
```

### [src/modules/sla/engine/contracts/targetResolution.ts](../src/modules/sla/engine/contracts/targetResolution.ts)

#### L4 — alias MetaCandidata

```ts
export type MetaCandidata = Readonly<{
  identidade: string;
  versaoDaPolitica: string;
  etapa: string;
  contexto?: string;
  prioridade: number;
  minutos: number;
  referencia: Referencia;
  aplicabilidade: "aplicavel" | "exterior" | "desconhecida";
}>;
```

#### L16 — alias SubstitutoDeMeta

```ts
export type SubstitutoDeMeta = Readonly<{
  tipo: "prazo-manual" | "override";
  minutos: number;
  estado: "aplicavel" | "ausente-comprovado" | "desconhecido" | "exterior";
  referencia: Referencia;
  /** Execução de origem qualificada (EXE-001). */
  execucao?: string;
  /** Pertencimento qualificado à execução avaliada. */
  pertencimento?: "pertencente" | "exterior" | "desconhecido";
}>;
```

#### L28 — alias VinculoQualificado

```ts
export type VinculoQualificado = Readonly<{
  versaoDaPolitica: string;
  etapa: string;
  contexto?: string;
  prioridade?: number;
  /** A aplicabilidade histórica é qualificada externamente (D08). */
  prioridadeQualificada?: boolean;
  referencia: Referencia;
}>;
```

#### L38 — alias EntradaAlvo

```ts
export type EntradaAlvo = Readonly<{
  solicitacao: string;
  ciclo?: string;
  corte: Referencia;
  vinculo: VinculoQualificado;
  metas: readonly MetaCandidata[];
  substitutos?: readonly SubstitutoDeMeta[];
  /** Completude do conjunto de metas é qualificação externa, não inferida. */
  completudeDasMetas: "comprovada" | "nao-demonstrada";
  /** Cobertura dos substitutos (prazo manual/override) também é externa. */
  coberturaDeSubstitutos: "comprovada" | "nao-demonstrada";
  /** Identidade qualificada da execução (EXE-001), quando disponível. */
  execucao?: string;
  /** Camadas substitutivas qualificadas (override, prazo manual). */
  camadas?: readonly CamadaDeMeta[];
  /** Limites da meta manual, quando aplicáveis. */
  limitesDaManual?: LimitesDaManual;
}>;
```

#### L57 — alias AlvoDeterminado

```ts
export type AlvoDeterminado = Readonly<{
  solicitacao: string;
  versaoDaPolitica: string;
  etapa: string;
  contexto: string | null;
  prioridade?: number;
  meta?: Readonly<{ identidade: string; minutos: number; referencia: Referencia }>;
  alvoEmMs: number;
}>;
```

#### L67 — alias ResultadoAlvo

```ts
export type ResultadoAlvo = Readonly<{
  conhecimento: Conhecimento<AlvoDeterminado>;
  entrada: EntradaAlvo;
  candidatas: readonly string[];
  limitacoes: readonly string[];
}>;
```

#### L74 — alias CompatibilidadeConsumoAlvo

```ts
export type CompatibilidadeConsumoAlvo = Readonly<{
  solicitacao: boolean;
  ciclo: boolean;
  politica: boolean;
  versao: boolean;
  prioridade: boolean;
  unidade: boolean;
  calendario: boolean;
  duracao: boolean;
  corte: boolean;
  proveniencia: boolean;
  /** Declaração externa; não substitui verificação estrutural. */
  autoridade: string;
}>;
```

#### L89 — alias SaldoCondicionado

```ts
export type SaldoCondicionado = Readonly<{
  conhecimento: Conhecimento<null>["estado"];
  alvoEmMs?: number;
  consumoEmMs?: number;
  saldoEmMs?: number;
  comparacao?: "inferior" | "igual" | "superior";
  limitacoes: readonly string[];
  proveniencia: Readonly<{
    alvo: string;
    versao?: string;
    prioridade?: number;
    meta?: string;
    consumo: string;
    compatibilidade: string;
  }>;
}>;
```

#### L107 — alias CamadaDeMeta

```ts
export type CamadaDeMeta = Readonly<{
  tipo: "override" | "prazo-manual";
  minutos: number;
  estado: "aplicavel" | "ausente-comprovado" | "exterior" | "desconhecido";
  referencia: Referencia;
  contexto?: string;
  /** Execução de origem qualificada (EXE-001). */
  execucao?: string;
  /** Pertencimento qualificado à execução avaliada. */
  pertencimento?: "pertencente" | "exterior" | "desconhecido";
}>;
```

#### L119 — alias LimitesDaManual

```ts
export type LimitesDaManual = Readonly<
  | { estado: "conhecidos"; minutosMin: number; minutosMax: number }
  | { estado: "nao-aplicaveis" }
  | { estado: "desconhecidos" }
>;
```

#### L125 — alias EntradaMetaEfetiva

```ts
export type EntradaMetaEfetiva = Readonly<{
  alvo: EntradaAlvo;
  /** Identidade da execução avaliada, produzida por EXE-001. */
  execucao?: string;
  camadas?: readonly CamadaDeMeta[];
  /** Contexto normativo, por exemplo "distribuicao". */
  contexto?: string;
  limitesDaManual?: LimitesDaManual;
}>;
```

#### L135 — alias MetaEfetiva

```ts
export type MetaEfetiva = Readonly<{
  alvoEmMs: number;
  camada: "override" | "prazo-manual" | "matriz";
  versaoDaPolitica: string;
  prioridade?: number;
  meta?: Readonly<{ identidade: string; minutos: number; referencia: Referencia }>;
  matrizEmMs?: number;
  manualEmMs?: number;
  overrideEmMs?: number;
  proveniencia: readonly string[];
  limitacoes: readonly string[];
}>;
```

#### L148 — alias ResultadoMetaEfetiva

```ts
export type ResultadoMetaEfetiva = Readonly<{
  conhecimento: Conhecimento<MetaEfetiva>;
  entrada: EntradaMetaEfetiva;
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/temporalCooperation.ts](../src/modules/sla/engine/contracts/temporalCooperation.ts)

#### L14 — alias EvidenciaDeIdentidade

```ts
export type EvidenciaDeIdentidade = Readonly<{
  solicitacao: string;
  corte: Referencia;
  acontecimentos: readonly AcontecimentoDeExecucao[];
  referenciaDeReabertura?: string;
  ultimaReabertura?: number;
  coberturaDeAcontecimentos: "comprovada" | "nao-demonstrada";
}>;
```

#### L24 — alias CompatibilidadeDeclarada

```ts
export type CompatibilidadeDeclarada = Readonly<{
  id: string;
  grupo: string;
  procedencia: string;
  evidencias: readonly [string, ...string[]];
}>;
```

#### L31 — alias EntradaCooperacao

```ts
export type EntradaCooperacao = Readonly<{
  trajeto: Trajeto;
  /** Associação explícita entre a evidência de interpretação usada por 06 e o resultado real de 05. */
  interpretacoes: readonly Readonly<{ evidencia: string; contexto: ContextoTemporalStatus }>[];
  suspensoes: readonly SuspensaoQualificada[];
  ciclo?: JanelaDeCiclo;
  coberturaDeSuspensoes: readonly Janela[];
  calendario: CalendarioQualificado;
  janelaDeMedida: Janela;
  compatibilidade: CompatibilidadeDeclarada;
  /** Identidade qualificada da execução; ausente não é pertencimento presumido. */
  identidade?: EvidenciaDeIdentidade;
}>;
```

#### L45 — alias ProvenienciaDaCooperacao

```ts
export type ProvenienciaDaCooperacao = Readonly<{
  trajeto: Readonly<{ solicitacao: string; janela: Janela; corte: Referencia }>;
  trechos: readonly Readonly<{
    identidade: string;
    origem: Janela;
    modo: string;
    provas: readonly string[];
  }>[];
  perdas: readonly string[];
  qualificacoes: readonly string[];
  execucao: Readonly<{
    identidade: string | null;
    pertencimento: "demonstrado" | "insuficiente" | "contraditorio";
    evidencias: readonly string[];
  }>;
}>;
```

#### L62 — alias ResultadoCooperacao

```ts
export type ResultadoCooperacao = Readonly<{
  janelaDeMedida: Janela;
  efeitos: EfeitosQualificados;
  jornada: JornadaUtil;
  atividade: readonly Janela[];
  util: readonly Janela[];
  suspensao: readonly Janela[];
  medida?: Medida;
  estadoMedida?: "determinado" | "parcial" | "insuficiente" | "divergente" | "ausente";
  conhecimento: "determinado" | "parcial" | "divergente" | "insuficiente";
  proveniencia: ProvenienciaDaCooperacao;
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/engine/contracts/temporalEffects.ts](../src/modules/sla/engine/contracts/temporalEffects.ts)

#### L8 — alias ModoDeSla

```ts
export type ModoDeSla =
  "consume" | "pause" | "wait" | "close_cycle_wait" | "close_cycle" | "close_terminal" | "none";
```

#### L12 — alias TrechoQualificado

```ts
export type TrechoQualificado = Readonly<{
  identidade: string;
  intervalo: Janela;
  status: string;
  classificacao: ClassificacaoConsume;
  modo: ModoDeSla;
  provas: readonly string[];
}>;
```

#### L22 — alias SuspensaoQualificada

```ts
export type SuspensaoQualificada = Readonly<{
  identidade: string;
  intervalo: Janela;
  motivo: string;
  referencia: Referencia;
  origem: "ledger-manual" | "status" | "outra";
  ciclo?: string;
  autoridade?: string;
  /** Aberta: sem término efetivo; `conhecidaAte` só existe com continuidade comprovada. */
  aberta?: boolean;
  conhecidaAte?: number;
}>;
```

#### L35 — alias JanelaDeCiclo

```ts
export type JanelaDeCiclo = Readonly<{ identidade: string; janela: Janela }>;
```

#### L37 — alias EntradaEfeitos

```ts
export type EntradaEfeitos = Readonly<{
  janela: Janela;
  corte: Referencia;
  trechos: readonly TrechoQualificado[];
  suspensoes?: readonly SuspensaoQualificada[];
  /** Janela do ciclo qualificada externamente. Sem ela, pertencimento não é afirmado. */
  ciclo?: JanelaDeCiclo;
  /** Cobertura atestada do histórico de suspensões. Sem ela, lista vazia não prova ausência. */
  coberturaDeSuspensoes?: readonly Janela[];
}>;
```

#### L48 — alias EfeitoTemporal

```ts
export type EfeitoTemporal = Readonly<{
  tipo: "encerramento-ciclo" | "encerramento-terminal" | "espera";
  intervalo: Janela;
  modo: ModoDeSla;
  fontes: readonly string[];
  ciclo?: string;
}>;
```

#### L61 — alias Incompatibilidade

```ts
export type Incompatibilidade = Readonly<{
  tipo: "modo" | "classificacao" | "identidade";
  registros: readonly [string, string];
  regiao: Janela;
  efeitosComprometidos: readonly string[];
}>;
```

#### L73 — alias EfeitosQualificados

```ts
export type EfeitosQualificados = Readonly<{
  janela: Janela;
  atividade: readonly Janela[];
  pausa: readonly Janela[];
  suspensao: readonly Janela[];
  atividadeEfetiva: readonly Janela[];
  espera: readonly Janela[];
  encerramentos: readonly EfeitoTemporal[];
  ciclo: readonly Janela[];
  cobertura: readonly Janela[];
  /** Regiões em que a ocupação não é compatível; não recebem efeito determinado. */
  regioesConflitantes: readonly Janela[];
  incompatibilidades: readonly Incompatibilidade[];
  /** O que não pôde ser afirmado, com motivo e identidade. */
  naoQualificado: readonly string[];
  estado: Conhecimento<null>["estado"];
  proveniencia: Readonly<{
    modos: readonly ModoDeSla[];
    suspensoes: readonly string[];
    ciclo: string | null;
  }>;
}>;
```

### [src/modules/sla/engine/contracts/temporalMeasure.ts](../src/modules/sla/engine/contracts/temporalMeasure.ts)

#### L14 — alias Janelas

```ts
export type Janelas = readonly Janela[];
```

#### L15 — alias Serie

```ts
export type Serie = Readonly<{
  solicitacao: string;
  ciclo: string;
  cobertura: Janelas;
  janelas: Janelas;
  pontos?: readonly Instante[];
}>;
```

#### L23 — alias Fonte

```ts
export type Fonte = Conhecimento<Fato<Serie>>;
```

#### L24 — alias Papel

```ts
export type Papel = "ativos" | "uteis" | "suspensos";
```

#### L25 — alias Corte

```ts
export type Corte = Readonly<{ id: string; referencia: Referencia }>;
```

#### L28 — alias Vinculo

```ts
export type Vinculo = Readonly<{
  id: string;
  grupo: string;
  procedencia: string;
  solicitacao: string;
  ciclo: string;
  corte: string;
  asOf: Instante;
  finalidade: "medida-temporal";
  fontes: Readonly<Record<Papel, string>>;
  abrangencia: Janelas;
  pontos?: readonly Instante[];
  conclusao: "compativel" | "conflito";
  evidencias: readonly [string, ...string[]];
}>;
```

#### L44 — alias EntradaMedida

```ts
export type EntradaMedida = Readonly<
  Record<Papel, Fonte> & {
    solicitacao: string;
    ciclo: string;
    inicioDaAnalise: Instante;
    asOf: Instante;
    referenciaDoCorte: Corte;
    vinculosDeCompatibilidade: readonly Vinculo[];
  }
>;
```

#### L56 — alias Sustentacao

```ts
export type Sustentacao = Readonly<{
  grupo: string;
  procedencia: string;
  regiao: Janelas;
  ponto?: Instante;
  ids: readonly string[];
  suficientes: readonly string[];
  dispensaveis: readonly string[];
}>;
```

#### L66 — alias Medida

```ts
export type Medida = Readonly<{
  solicitacao: string;
  ciclo: string;
  corte: Corte;
  cobertura: Janelas;
  intervalosEfetivos: Janelas;
  duracao: Duracao;
  lacunasTemporais: Janelas;
  proveniencia: Readonly<{
    fontes: Readonly<Record<Papel, Fato<Serie>>>;
    vinculos: readonly Vinculo[];
    alternativas: readonly Sustentacao[];
    redundantes: readonly Sustentacao[];
    exteriores: readonly string[];
  }>;
}>;
```

### [src/modules/sla/engine/domain/interpretStatus.ts](../src/modules/sla/engine/domain/interpretStatus.ts)

#### L13 — alias Dados

```ts
type Dados = LinhaStatus["conteudo"];
```

#### L69 — alias Qualificacao

```ts
type Qualificacao = Pick<
  ContextoTemporalStatus,
  "extensao" | "componente" | "suporte" | "uniforme" | "sustentacao"
>;
```

#### L74 — alias Celula

```ts
type Celula = Readonly<{
  inicio: number;
  fim: number;
  classificacao?: ClassificacaoConsume;
  provas: readonly string[];
  motivo?: MotivoExclusao;
}>;
```

### [src/modules/sla/engine/domain/intervals.ts](../src/modules/sla/engine/domain/intervals.ts)

#### L3 — alias Conjunto

```ts
type Conjunto = readonly Janela[];
```

#### L4 — alias Resultado

```ts
type Resultado = Operacao<Conjunto>;
```

### [src/modules/sla/engine/domain/measure.ts](../src/modules/sla/engine/domain/measure.ts)

#### L20 — alias Resultado

```ts
type Resultado = Operacao<Conhecimento<Medida>>;
```

#### L41 — alias Parte

```ts
type Parte = { id: string; regiao: Janelas };
```

#### L42 — alias Grupo

```ts
type Grupo = { grupo: string; procedencia: string; partes: Parte[] };
```

#### L80 — alias Trilha

```ts
type Trilha = Pick<Medida["proveniencia"], "alternativas" | "redundantes" | "exteriores">;
```

### [src/modules/sla/engine/domain/reconstructStatusTrajectory.ts](../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts)

#### L11 — alias Dado

```ts
type Dado = EvidenciaTrajeto["conteudo"];
```

#### L12 — alias Prova

```ts
type Prova<T extends Dado["tipo"]> = Fato<Extract<Dado, { tipo: T }>>;
```

### [src/modules/sla/engine/domain/transportProvenance.ts](../src/modules/sla/engine/domain/transportProvenance.ts)

#### L19 — alias MapaDeEventos

```ts
export type MapaDeEventos = readonly (readonly [string, string])[];
```

### [src/modules/sla/engine/domain/usefulTime.ts](../src/modules/sla/engine/domain/usefulTime.ts)

#### L13 — alias Civil

```ts
type Civil = Readonly<{ ano: number; mes: number; dia: number; hora: number; minuto: number }>;
```

#### L14 — alias CivilComSegundos

```ts
type CivilComSegundos = Civil & Readonly<{ segundo: number }>;
```

### [src/modules/sla/sla.audit.ts](../src/modules/sla/sla.audit.ts)

#### L18 — alias SlaVersionBlocks

```ts
type SlaVersionBlocks = Pick<SlaPolicyVersionDTO, "versionId" | "calendar" | "consumptionTriggers">;
```

#### L20 — interface SlaVersionAuditContext

```ts
interface SlaVersionAuditContext {
  readonly previous: SlaVersionBlocks | null;
  readonly next: SlaVersionBlocks;
  readonly actorId: number;
  readonly justification: string;
}
```

#### L27 — interface SlaCalendarAuditValue

```ts
interface SlaCalendarAuditValue {
  readonly timezone: string;
  readonly intervals: SlaCalendarDTO["intervals"];
}
```

#### L32 — interface AuditBlockChange

```ts
interface AuditBlockChange<E extends AuditEntityType, A extends ComposedAuditAction<E>> {
  readonly entityType: E;
  readonly actionType: A;
  readonly previous: unknown;
  readonly next: unknown;
}
```

### [src/modules/sla/sla.holiday.ts](../src/modules/sla/sla.holiday.ts)

#### L6 — interface SlaHolidayIdentity

```ts
export interface SlaHolidayIdentity {
  readonly date: string;
  readonly scope: string;
  readonly scopeValue: string | null;
}
```

### [src/modules/sla/sla.repository.ts](../src/modules/sla/sla.repository.ts)

#### L14 — interface SlaVersionRow

```ts
export interface SlaVersionRow {
  readonly policy_version_id: number;
  readonly version_number: number;
  readonly state: SlaPolicyState;
  readonly justification: string;
  readonly created_by: string;
  readonly created_at: Date | string;
  readonly activated_by: string | null;
  readonly activated_at: Date | string | null;
  readonly effective_from: string | null;
  readonly cutover_at: Date | string | null;
}
```

#### L27 — interface SlaStagePolicyRow

```ts
export interface SlaStagePolicyRow {
  readonly stage_key: SlaStageKey;
  readonly sla_enabled: boolean;
}
```

#### L32 — interface SlaTargetRow

```ts
export interface SlaTargetRow {
  readonly target_id: number;
  readonly stage_key: SlaTargetStageKey;
  readonly context: SlaAssignmentContext | null;
  readonly priority_id: number;
  readonly target_minutes: number;
}
```

#### L40 — interface SlaDevelopmentParamsRow

```ts
export interface SlaDevelopmentParamsRow {
  readonly default_hours: number;
  readonly min_hours: number;
  readonly max_hours: number;
}
```

#### L46 — interface SlaCalendarRow

```ts
export interface SlaCalendarRow {
  readonly timezone: string;
}
```

#### L50 — interface SlaCalendarIntervalRow

```ts
export interface SlaCalendarIntervalRow {
  readonly weekday: number;
  readonly start_time: string;
  readonly end_time: string;
}
```

#### L56 — interface SlaHolidayRow

```ts
export interface SlaHolidayRow {
  readonly holiday_id: number;
  readonly holiday_date: string;
  readonly name: string;
  readonly scope: SlaHolidayScope;
  readonly scope_value: string | null;
  readonly description: string | null;
  readonly created_at: Date;
}
```

#### L66 — interface SlaConsumptionTriggerRow

```ts
export interface SlaConsumptionTriggerRow {
  readonly stage_key: SlaStageKey;
  readonly threshold_percent: number;
}
```

#### L71 — interface SlaPolicySnapshot

```ts
export interface SlaPolicySnapshot {
  readonly version: SlaVersionRow;
  readonly stages: SlaStagePolicyRow[];
  readonly targets: SlaTargetRow[];
  readonly development: SlaDevelopmentParamsRow;
  readonly calendar: SlaCalendarRow;
  readonly intervals: SlaCalendarIntervalRow[];
  readonly holidays: SlaHolidayRow[];
  readonly consumptionTriggers: SlaConsumptionTriggerRow[];
}
```

#### L114 — interface SlaVersionActivationRow

```ts
export interface SlaVersionActivationRow extends SlaVersionRow {
  readonly timezone: string | null;
}
```

#### L131 — interface SlaPolicyActivationEvent

```ts
export interface SlaPolicyActivationEvent {
  readonly auditId: string;
  readonly occurredAt: number;
  readonly versionId: number | null;
  readonly versionNumber: number | null;
  readonly cutoverAt: number | null;
  readonly effectiveFrom: string | null;
}
```

#### L203 — interface SlaPolicyActivationInterval

```ts
export interface SlaPolicyActivationInterval {
  readonly versionId: number | null;
  readonly versionNumber: number | null;
  readonly versionCreatedAt: number | null;
  readonly auditId: string;
  readonly start: number;
  readonly end: number | null;
  readonly cutoverAt: number;
  readonly effectiveFrom: string | null;
}
```

#### L378 — alias SlaPolicySnapshotForEvaluation

```ts
export type SlaPolicySnapshotForEvaluation = Readonly<{
  version: SlaVersionRow;
  stages: SlaStagePolicyRow[];
  targets: SlaTargetRow[];
  development: SlaDevelopmentParamsRow | undefined;
  calendar: SlaCalendarRow | undefined;
  intervals: SlaCalendarIntervalRow[];
  holidays: SlaHolidayRow[];
  consumptionTriggers: SlaConsumptionTriggerRow[];
}>;
```

### [src/modules/sla/sla.schema.ts](../src/modules/sla/sla.schema.ts)

#### L101 — alias CreateSlaPolicyVersionInput

```ts
export type CreateSlaPolicyVersionInput = z.infer<typeof createSlaPolicyVersionSchema>;
```

#### L102 — alias ListSlaPolicyVersionsQuery

```ts
export type ListSlaPolicyVersionsQuery = z.infer<typeof listSlaPolicyVersionsQuerySchema>;
```

#### L103 — alias ActivateSlaPolicyVersionInput

```ts
export type ActivateSlaPolicyVersionInput = z.infer<typeof activateSlaPolicyVersionSchema>;
```

### [src/modules/sla/sla.validation.ts](../src/modules/sla/sla.validation.ts)

#### L32 — interface SlaPolicyVersionWrite

```ts
export interface SlaPolicyVersionWrite {
  readonly justification: string;
  readonly stages: SlaStagePolicyDTO[];
  readonly targets: SlaTargetDTO[];
  readonly development: SlaDevelopmentParamsDTO;
  readonly calendar: SlaCalendarDTO;
  readonly consumptionTriggers: SlaConsumptionTriggerDTO[];
}
```

### [src/modules/sla/slaAuditSource.ts](../src/modules/sla/slaAuditSource.ts)

#### L11 — alias LinhaDeAuditoria

```ts
export type LinhaDeAuditoria = Readonly<{
  audit_id: number;
  user_id: number | null;
  entity_type: string;
  entity_id: string;
  action_type: string;
  request_protocol: string | null;
  previous_value: string | null;
  new_value: string | null;
  occurred_at: Date | string;
}>;
```

#### L23 — alias EntradaAuditoria

```ts
export type EntradaAuditoria = Readonly<{
  solicitacao: string;
  corte: Referencia;
  janela: Janela;
  /** Instante da leitura, fornecido explicitamente; não se usa relógio implícito. */
  instanteDaAquisicao: number;
  cobertura?: Readonly<{
    evidencia: string;
    referencia: Referencia;
    conhecida: readonly Janela[];
    completa: readonly Janela[];
  }>;
}>;
```

### [src/modules/sla/slaConfigurationSource.ts](../src/modules/sla/slaConfigurationSource.ts)

#### L30 — alias ProvaReabertura

```ts
type ProvaReabertura = Fato<
  Readonly<{
    solicitacao: string;
    ciclo: string;
    evento: string;
    instante: number;
    ativacao: AtivacaoQualificada;
  }>
>;
```

#### L39 — alias Grade

```ts
type Grade = Readonly<{
  catalogo: Extract<GradeQualificada, { estado: "presente" }>;
  modos: Pick<EntradaModo, "grade" | "completudeDaGrade" | "referenciaDaGrade">;
}>;
```

#### L43 — alias EntradaConfiguracao

```ts
export type EntradaConfiguracao = Readonly<{
  identidade: EntradaIdentidade;
  execucao: string;
  instanteDaAquisicao: number;
  criacao?: Pick<EntradaVinculo, "criacao" | "historico">;
  reabertura?: ProvaReabertura;
  territorio?: Fato<{ solicitacao: string; ciclo: string; estado: string; municipio: string }>;
  // A grade histórica não está em statuses. A fonte responde pela revisão aplicável.
  lerGrade?: (
    versao: string,
    corte: Referencia,
  ) => Promise<Fato<Grade & { versao: string }> | undefined>;
}>;
```

#### L67 — alias Vinculo

```ts
type Vinculo = Readonly<{
  ciclo: string;
  evento: string;
  inicio: number;
  ativacao: AtivacaoQualificada;
  prova: string;
}>;
```

#### L244 — alias Configuracao

```ts
type Configuracao = Readonly<{
  vinculo: Vinculo;
  referencia: Referencia;
  versao: string;
  estadoNaAquisicao: SlaVersionRow["state"];
  etapas: readonly SlaStagePolicyRow[];
  metas: Conhecimento<readonly MetaCandidata[]>;
  limitesDaManual: LimitesDaManual;
  coberturaDeSubstitutos: "nao-demonstrada";
  calendario: Conhecimento<CalendarioQualificado>;
  grade: Conhecimento<Fato<Grade>>;
}>;
```

#### L256 — alias ResultadoConfiguracao

```ts
export type ResultadoConfiguracao = Readonly<{
  entrada: EntradaConfiguracao;
  conhecimento: Conhecimento<Configuracao>;
}>;
```

### [src/modules/sla/slaCurrentProducer.ts](../src/modules/sla/slaCurrentProducer.ts)

#### L30 — alias CurrentEvaluation

```ts
export type CurrentEvaluation = (input: {
  requestId: number;
  protocol: string;
  now: number;
  lookup: CurrentLookup;
  /** Testemunho já capturado no ciclo; a gravação o reconfere. */
  witness?: Readonly<Record<string, unknown>>;
}) => Promise<CurrentResultInput | undefined>;
```

#### L39 — alias CurrentBatchIndicators

```ts
export type CurrentBatchIndicators = Readonly<{
  openUniverse: number;
  eligibleUniverse: number;
  selected: number;
  checked: number;
  reused: number;
  produced: number;
  indeterminate: number;
  rejected: number;
  failed: number;
  deferred: number;
  withoutCurrentResult: number;
  durationMs: number;
}>;
```

#### L54 — alias CurrentBatchOptions

```ts
export type CurrentBatchOptions = Readonly<{
  now: number;
  limit: number;
  evaluate: CurrentEvaluation;
  verificationIntervalMs?: number;
  failureBaseMs?: number;
  failureMaxMs?: number;
}>;
```

#### L63 — alias CurrentMaterial

```ts
export type CurrentMaterial = Readonly<{
  lookup: CurrentLookup;
  witness?: Readonly<Record<string, unknown>>;
}>;
```

### [src/modules/sla/slaCurrentProgress.repository.ts](../src/modules/sla/slaCurrentProgress.repository.ts)

#### L3 — alias DueRequest

```ts
export type DueRequest = Readonly<{
  requestId: number;
  protocol: string;
  dueAt: number | null;
  validUntil: number | null;
  nextAttemptAt: number | null;
  requestedAt: number | null;
  demandGeneration: string;
}>;
```

#### L13 — alias CurrentUniverse

```ts
export type CurrentUniverse = Readonly<{
  open: number;
  eligible: number;
  selected: readonly DueRequest[];
}>;
```

#### L19 — alias CurrentOutcome

```ts
export type CurrentOutcome = "reused" | "produced" | "indeterminate" | "failed" | "rejected";
```

### [src/modules/sla/slaCurrentResult.repository.ts](../src/modules/sla/slaCurrentResult.repository.ts)

#### L13 — alias CurrentResultInput

```ts
export type CurrentResultInput = Readonly<{
  requestId: number;
  executionRef: string;
  cycleRef?: string;
  policyVersionId?: number;
  priorityId?: number;
  stageKey?: string;
  context?: string;
  classification?: string;
  knowledgeState: CurrentResult["knowledgeState"];
  publicavel: boolean;
  targetMs?: number;
  consumedMs?: number;
  balanceMs?: number;
  percentual?: number;
  corte: number;
  evaluatedAt: number;
  validUntil: number;
  witness: Readonly<Record<string, unknown>>;
  reasons?: readonly unknown[];
  provenance?: Readonly<Record<string, unknown>>;
}>;
```

#### L36 — alias SaveResult

```ts
export type SaveResult =
  | Readonly<{ ok: true; result: CurrentResult }>
  | Readonly<{ ok: false; motivo: string; requiresUpdate: boolean }>;
```

### [src/modules/sla/slaCurrentResult.ts](../src/modules/sla/slaCurrentResult.ts)

#### L3 — alias CurrentResult

```ts
export type CurrentResult = Readonly<{
  currentId: string;
  requestId: number;
  executionRef: string;
  cycleRef: string | null;
  policyVersionId: number | null;
  priorityId: number | null;
  stageKey: string | null;
  context: string | null;
  classification: string | null;
  knowledgeState: "determinado" | "ausente" | "insuficiente" | "divergente" | "parcial";
  publicavel: boolean;
  targetMs: number | null;
  consumedMs: number | null;
  balanceMs: number | null;
  percentual: number | null;
  corte: number;
  evaluatedAt: number;
  validUntil: number;
  witness: Readonly<Record<string, unknown>>;
  reasons: readonly unknown[];
  provenance: Readonly<Record<string, unknown>>;
}>;
```

#### L27 — alias CurrentCondition

```ts
export type CurrentCondition =
  "valid-determined" | "valid-indeterminate" | "missing" | "expired" | "invalid";
```

#### L30 — alias CurrentLookup

```ts
export type CurrentLookup =
  | Readonly<{ condition: "missing" }>
  | Readonly<{
      condition: "expired" | "invalid";
      result: CurrentResult;
      changed: readonly string[];
    }>
  | Readonly<{
      condition: "valid-determined" | "valid-indeterminate";
      result: CurrentResult;
    }>;
```

#### L82 — alias CurrentValidityPolicy

```ts
export type CurrentValidityPolicy = Readonly<{
  /** Frescor dos quantitativos de um resultado determinado. */
  baseTtlMs: number;
  /** Frescor de uma indeterminação cuja causa é protegida pelo testemunho. */
  indeterminateTtlMs: number;
}>;
```

### [src/modules/sla/slaCurrentRuntime.ts](../src/modules/sla/slaCurrentRuntime.ts)

#### L10 — alias CurrentProducerRun

```ts
export type CurrentProducerRun =
  | Readonly<{ estado: "produzido"; indicadores: CurrentBatchIndicators }>
  | Readonly<{ estado: "sobreposto" }>
  | Readonly<{ estado: "encerrado" }>;
```

#### L15 — alias CurrentProducerOptions

```ts
export type CurrentProducerOptions = Readonly<{
  /** Relógio explícito; a decisão de reutilizar/expirar depende dele. */
  now: () => number;
  /** Agendador injetável para que o ciclo seja encerrado de forma determinística. */
  agendar: (espera: number, executar: () => Promise<void>) => () => void;
  intervalMs: number;
  limit: number;
  evaluate?: CurrentEvaluation;
  report?: (erro: unknown) => void;
  onBatch?: (indicadores: CurrentBatchIndicators) => void | Promise<void>;
  verificationIntervalMs?: number;
  failureBaseMs?: number;
  failureMaxMs?: number;
  validityPolicy?: CurrentValidityPolicy;
  /** Injeção reservada a testes de orquestração; o default é o lote real. */
  batch?: (entrada: {
    now: number;
    limit: number;
    evaluate: CurrentEvaluation;
    verificationIntervalMs?: number;
    failureBaseMs?: number;
    failureMaxMs?: number;
  }) => Promise<CurrentBatchIndicators>;
}>;
```

#### L127 — alias CurrentProducerRuntime

```ts
export type CurrentProducerRuntime = ReturnType<typeof startCurrentProducer>;
```

### [src/modules/sla/slaFactsAdapter.ts](../src/modules/sla/slaFactsAdapter.ts)

#### L15 — alias RegistroDeStatus

```ts
export type RegistroDeStatus = Readonly<{
  auditoria: string;
  protocolo: string;
  acao: "transicao" | "reabertura" | "snapshot";
  ocorridoEm?: number;
  disponivelEm: number;
  escritor?: string;
  statusAnterior?: string;
  statusNovo?: string;
  referencia: Referencia;
}>;
```

#### L27 — alias EntradaAdaptacao

```ts
export type EntradaAdaptacao = Readonly<{
  solicitacao: string;
  corte: Referencia;
  janela: Janela;
  registros: readonly RegistroDeStatus[];
  cobertura?: Readonly<{
    evidencia: string;
    referencia: Referencia;
    conhecida: readonly Janela[];
    completa: readonly Janela[];
  }>;
}>;
```

#### L40 — alias ResultadoAdaptacao

```ts
export type ResultadoAdaptacao = Readonly<{
  lote: Extract<LoteDeObservacoes, { estado: "presente" }>;
  /** Registros recebidos que não puderam ser qualificados; nunca convertidos por suposição. */
  naoQualificados: readonly string[];
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/slaOperationalEvaluation.ts](../src/modules/sla/slaOperationalEvaluation.ts)

#### L49 — alias Registro

```ts
type Registro = Readonly<{
  fato: string;
  ocorridoEm: number;
  registradoEm: number;
  disponivelEm: number;
  anterior: string;
  novo: string;
  origem: string;
  destino: string;
}>;
```

#### L59 — alias Provas

```ts
type Provas = Readonly<{
  solicitacao: string;
  ciclo: string;
  execucao: string;
  versao: string;
  identidade: Omit<
    EntradaIdentidade,
    | "solicitacao"
    | "corte"
    | "ultimaReabertura"
    | "referenciaDeReabertura"
    | "precedenciasQualificadas"
  >;
  statusInicial: string;
  destinoNoInstante: boolean;
  auditoria: CoberturaHistorica;
  registros: readonly Registro[];
  precedencias: readonly Precedencia[];
  coberturaDeSuspensoes: readonly Janela[];
  pausas: readonly { id: string; pertenca: ReferenciaDePertenca; conhecidaAte?: number }[];
  prioridade: { id: number; evento: string };
  completudeDasMetas: EntradaAlvo["completudeDasMetas"];
  coberturaDeSubstitutos: EntradaAlvo["coberturaDeSubstitutos"];
  camadas?: EntradaAlvo["camadas"];
  compatibilidade: CompatibilidadeConsumoAlvo;
  produtores: EntradaCooperacao["compatibilidade"];
}>;
```

#### L86 — alias EntradaOperacional

```ts
export type EntradaOperacional = EntradaContexto &
  Readonly<{
    provas?: Fato<Provas>;
    projetarAte?: number;
    configuracao?: Pick<EntradaConfiguracao, "criacao" | "reabertura" | "territorio" | "lerGrade">;
  }>;
```

#### L92 — alias Config

```ts
type Config = Extract<ResultadoConfiguracao["conhecimento"], { estado: "determinado" }>["valor"];
```

#### L93 — alias ResultadoOperacional

```ts
export type ResultadoOperacional = Pick<ResultadoAvaliacao, "conhecimento" | "limitacoes"> &
  Readonly<{
    entrada: EntradaOperacional;
    avaliacao?: ResultadoAvaliacao;
    fatos?: FatosNormalizados;
    previsao?: MarcoProjetado;
    fontes?: Readonly<{
      solicitacao: readonly string[];
      politica: Referencia;
      vinculo: Config["vinculo"];
      grade: Referencia;
      suspensoes: readonly string[];
    }>;
  }>;
```

#### L110 — class Interrupcao

```ts
class Interrupcao extends Error {
  readonly resultado: Operacao<ResultadoOperacional>;
  constructor(resultado: Operacao<ResultadoOperacional>) {
    super("composição interrompida");
    this.resultado = resultado;
  }
}
```

### [src/modules/sla/slaPause.repository.ts](../src/modules/sla/slaPause.repository.ts)

#### L29 — alias SlaRequestRow

```ts
export type SlaRequestRow = z.infer<typeof slaRequestRowSchema>;
```

#### L32 — interface SlaRequestRef

```ts
export interface SlaRequestRef {
  requestId: string;
  protocol: string;
  statusId: number;
  statusName: string;
  isTerminal: boolean;
  responsibleUserId: number | null;
  mappingResponsibleUserId: number | null;
}
```

#### L62 — alias SlaPauseRow

```ts
export type SlaPauseRow = z.infer<typeof slaPauseRowSchema>;
```

#### L65 — interface SlaPauseRecord

```ts
export interface SlaPauseRecord {
  pauseId: string;
  requestId: string;
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName: string | null;
  externalProtocol: string | null;
  statusAtPause: SlaPauseStatusSnapshot | null;
  startedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
  createdBy: { userId: number; displayName: string } | null;
  endedBy: { userId: number; displayName: string } | null;
  resumeNote: string | null;
}
```

#### L82 — interface InsertSlaPauseInput

```ts
export interface InsertSlaPauseInput {
  requestId: string;
  reason: SlaPauseReason;
  justification: string;
  dependencyDescription: string;
  supplierName: string | null;
  externalProtocol: string | null;
  statusId: number;
  statusName: string;
  createdByUserId: number;
}
```

#### L94 — interface CloseSlaPauseInput

```ts
export interface CloseSlaPauseInput {
  endedAt: Date;
  endedByUserId: number | null;
  resumeNote: string | null;
}
```

### [src/modules/sla/slaPause.ts](../src/modules/sla/slaPause.ts)

#### L11 — interface SlaPauseInterval

```ts
export interface SlaPauseInterval {
  readonly startedAt: Date;
  readonly endedAt: Date | null;
}
```

#### L16 — interface SlaPauseSummary

```ts
export interface SlaPauseSummary {
  /** Soma dos intervalos efetivos, já unidos por sobreposição. */
  readonly pausedMilliseconds: number;
  /** Pausa aberta mais recente, ou `null` quando não há pausa em andamento. */
  readonly currentPause: SlaPauseInterval | null;
}
```

#### L23 — interface MillisecondsInterval

```ts
interface MillisecondsInterval {
  start: number;
  end: number;
}
```

### [src/modules/sla/slaPublication.repository.ts](../src/modules/sla/slaPublication.repository.ts)

#### L13 — alias Posicao

```ts
export type Posicao = {
  instante: number;
  marcas: Record<string, { versao: string; ordem: number }>;
  alteracoes: (AlteracaoDisponibilizada & { inicio: number; recibo?: string })[];
};
```

#### L18 — alias Chave

```ts
export type Chave = { user_id: number; view_hash: string };
```

#### L87 — alias MaterialCorrente

```ts
export type MaterialCorrente = Readonly<{
  currentId: string;
  requestId: number;
  executionRef: string;
  cycleRef: string | null;
  policyVersionId: number | null;
  classification: string | null;
  knowledgeState: CurrentResult["knowledgeState"];
  publicavel: boolean;
  corte: number;
  evaluatedAt: number;
  validUntil: number;
  condition: CurrentCondition;
}>;
```

### [src/modules/sla/slaPublication.ts](../src/modules/sla/slaPublication.ts)

#### L16 — alias Visao

```ts
export type Visao = {
  usuario: number;
  identidade: string;
  classes: readonly ClassificacaoSla[];
  janelaEmMs: 60000;
};
```

#### L37 — alias Consulta

```ts
type Consulta = {
  agora: number;
  corte: number;
  inicio: number;
  tamanho: number;
};
```

#### L43 — alias Fonte

```ts
type Fonte = (
  trx: Knex.Transaction,
  autorizadas: ReadonlyMap<number, string>,
) => Promise<readonly Item[]>;
```

#### L47 — alias AvisoPublicado

```ts
export type AvisoPublicado = ComunicacaoConsolidada & { recibo: string };
```

#### L48 — alias Aviso

```ts
type Aviso = AvisoPublicado;
```

#### L49 — alias Porta

```ts
type Porta = {
  agora: () => number;
  agendar: (espera: number, executar: () => Promise<void>) => () => void;
  comunicar: (aviso: Aviso) => Promise<void>;
};
```

#### L127 — alias Publicada

```ts
type Publicada = NonNullable<ReturnType<typeof projetarCorrente>>;
```

### [src/modules/sla/slaQueueWebSocket.contract.ts](../src/modules/sla/slaQueueWebSocket.contract.ts)

#### L9 — alias SlaQueueErrorCode

```ts
export type SlaQueueErrorCode =
  "mensagem_invalida" | "sessao_encerrada" | "acesso_revogado" | "interno";
```

#### L12 — interface SlaQueuePendingSummary

```ts
export interface SlaQueuePendingSummary {
  readonly janelas: number;
  readonly solicitacoesDistintas: number;
  readonly protocolos: readonly string[];
}
```

#### L27 — alias SlaQueueServerMessage

```ts
export type SlaQueueServerMessage =
  | {
      readonly v: 1;
      readonly tipo: "pronto";
      readonly custodia: "all" | "assigned";
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "janela";
      readonly janelaId: string;
      readonly inicio: number;
      readonly fim: number;
      readonly protocolos: readonly string[];
      readonly solicitacoesDistintas: number;
      readonly impacto: readonly ("composicao" | "ordenacao" | "filtragem")[];
      readonly global: boolean;
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "confirmacao";
      readonly janelaId: string;
      readonly efetivada: boolean;
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "estado";
      readonly pendentes: SlaQueuePendingSummary;
    }
  | {
      readonly v: 1;
      readonly tipo: "erro";
      readonly codigo: SlaQueueErrorCode;
      readonly mensagem: string;
    };
```

#### L78 — alias SlaQueueClientMessage

```ts
export type SlaQueueClientMessage = z.infer<typeof slaQueueClientMessageSchema>;
```

### [src/modules/sla/slaQueueWebSocket.ts](../src/modules/sla/slaQueueWebSocket.ts)

#### L36 — interface SlaQueueWebSocketServer

```ts
export interface SlaQueueWebSocketServer {
  readonly path: string;
  readonly protocol: string;
  /**
   * Entrega uma Comunicação Consolidada aos sockets do destinatário. É a porta
   * que a ligação operacional da fila usa como destino de avisos; sem sockets
   * vivos o aviso permanece no estado persistido para a próxima retomada.
   */
  notify(userId: number, notice: AvisoPublicado): Promise<void>;
  close(): Promise<void>;
}
```

#### L48 — alias PublicationPort

```ts
type PublicationPort = Parameters<typeof abrirPublicacao>[2];
```

#### L50 — interface SlaQueueWebSocketOptions

```ts
export interface SlaQueueWebSocketOptions {
  readonly connection?: Knex;
  readonly agora?: PublicationPort["agora"];
  readonly agendar?: PublicationPort["agendar"];
}
```

#### L56 — interface PendingWindow

```ts
interface PendingWindow {
  readonly requestIds: readonly number[];
  readonly protocols: readonly string[];
}
```

#### L61 — interface SocketState

```ts
interface SocketState {
  readonly userId: number;
  readonly token: string;
  readonly ipAddress: string | undefined;
  isAlive: boolean;
  /** Recibos já entregues nesta conexão; a reconexão recomeça o conjunto. */
  readonly entregues: Set<string>;
  /** Janelas entregues e ainda não confirmadas, com o recorte autorizado. */
  readonly pendentes: Map<string, PendingWindow>;
  /** Serializa revalidação e entrega para preservar a ordem dos avisos. */
  deliveryChain: Promise<void>;
}
```

#### L74 — interface UserObserver

```ts
interface UserObserver {
  readonly publication: ReturnType<typeof abrirPublicacao>;
  readonly sockets: Set<WebSocket>;
}
```

### [src/modules/sla/slaRequestContext.ts](../src/modules/sla/slaRequestContext.ts)

#### L11 — alias LinhaDeSolicitacao

```ts
export type LinhaDeSolicitacao = Readonly<{
  request_id: number;
  protocol: string;
  status_id: number | null;
  priority_id: number | null;
  reopen_ref: string | null;
  last_reopened_at: Date | string | null;
  created_at: Date | string;
}>;
```

#### L21 — alias ContextoDaSolicitacao

```ts
export type ContextoDaSolicitacao = Readonly<{
  solicitacao: string;
  protocolo: string;
  criadaEm: number;
  statusCorrente: number | null;
  prioridadeCorrente: number | null;
  referenciaDeReabertura: string | null;
  ultimaReabertura: number | null;
  corte: Referencia;
  instanteDaAquisicao: number;
  /** Projeção corrente, não reconstrução histórica. */
  projecaoCorrente: true;
  proveniencia: readonly string[];
}>;
```

#### L36 — alias EntradaContexto

```ts
export type EntradaContexto = Readonly<{
  solicitacao: string;
  corte: Referencia;
  instanteDaAquisicao: number;
}>;
```

#### L42 — alias ResultadoContexto

```ts
export type ResultadoContexto = Readonly<{
  conhecimento: Conhecimento<ContextoDaSolicitacao>;
  entrada: EntradaContexto;
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/slaSuspensionSource.ts](../src/modules/sla/slaSuspensionSource.ts)

#### L15 — alias LinhaDePausa

```ts
export type LinhaDePausa = Readonly<{
  pause_id: string;
  request_id: number | string;
  reason: "requester" | "third_party";
  justification: string;
  dependency_description: string;
  supplier_name: string | null;
  external_protocol: string | null;
  status_id_at_pause: number | null;
  status_name_at_pause: string | null;
  started_at: Date | string;
  ended_at: Date | string | null;
  created_by_user_id: number | null;
  ended_by_user_id: number | null;
  resume_note: string | null;
  created_at: Date | string;
}>;
```

#### L33 — alias EntradaSuspensoes

```ts
export type EntradaSuspensoes = Readonly<{
  solicitacao: string;
  corte: Referencia;
  instanteDaAquisicao: number;
  cobertura?: readonly Janela[];
}>;
```

#### L40 — alias SuspensaoAdquirida

```ts
export type SuspensaoAdquirida = Readonly<{
  /** Snapshot da aquisição, sem atribuir os dados de encerramento ao corte histórico. */
  registroNaAquisicao: LinhaDePausa;
  suspensao: SuspensaoQualificada;
  estadoNoCorte: "aberta" | "encerrada";
  evidencias: readonly string[];
}>;
```

#### L48 — alias ResultadoSuspensoes

```ts
export type ResultadoSuspensoes = Readonly<{
  conhecimento: Conhecimento<readonly SuspensaoAdquirida[]>;
  entrada: EntradaSuspensoes;
  naoQualificadas: readonly string[];
  limitacoes: readonly string[];
}>;
```

### [src/modules/sla/slaTemporalProjection.ts](../src/modules/sla/slaTemporalProjection.ts)

#### L5 — alias MarcoProjetado

```ts
export type MarcoProjetado = Readonly<{
  instante: number;
  validaAte: number;
  prova: string;
  classificacao: "no-limite" | "violado";
}>;
```

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

#### L20 — interface UserSummaryRow

```ts
interface UserSummaryRow {
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  profile_id: number;
  profile_name: string;
  is_active: boolean;
  must_change_password: boolean;
  created_at: Date;
}
```

#### L32 — interface ProfileLookupRow

```ts
export interface ProfileLookupRow {
  profile_id: number;
  name: string;
  is_root: boolean;
  is_active: boolean;
  is_assignable_triage: boolean;
  is_assignable_mapping: boolean;
}
```

#### L57 — interface FindProfileByIdOptions

```ts
export interface FindProfileByIdOptions {
  readonly queryable?: Knex;
  readonly shouldLockForShare?: boolean;
}
```

#### L260 — interface UserProfileRow

```ts
export interface UserProfileRow {
  user_id: number;
  profile_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  profile_name: string;
  is_active: boolean;
  is_assignable_triage: boolean;
  is_assignable_mapping: boolean;
  requester: {
    area: string | null;
    department: string | null;
    manager_name: string | null;
    additional_contact: string | null;
  } | null;
  professional: {
    job_title: string | null;
    specialties: string[];
    attended_category_ids: number[];
    notes: string | null;
  } | null;
}
```

#### L606 — interface AssignableProfessionalRow

```ts
interface AssignableProfessionalRow {
  user_id: number;
  full_name: string;
  email: string;
  job_title: string | null;
  attended_category_ids: string | null;
  notes: string | null;
  professional_id: string;
}
```

### [src/modules/users/users.service.ts](../src/modules/users/users.service.ts)

#### L93 — alias AccountActor

```ts
export type AccountActor = Pick<PermissionActor, "id" | "permissions">;
```

#### L95 — interface ActorAuthority

```ts
interface ActorAuthority {
  readonly isRoot: boolean;
  readonly grants: readonly EffectivePermission[];
}
```

### [src/shared/access/assignability.ts](../src/shared/access/assignability.ts)

#### L10 — alias AssignabilityStage

```ts
export type AssignabilityStage = "triage" | "mapping";
```

#### L17 — interface AssigneeEligibilityRow

```ts
export interface AssigneeEligibilityRow {
  readonly professional_status: string;
  readonly user_is_active: boolean;
  readonly profile_is_active: boolean;
}
```

#### L61 — interface FindAssignableProfilesOptions

```ts
export interface FindAssignableProfilesOptions {
  readonly queryable?: Knex;
  /** Omit to return profiles assignable to either stage. */
  readonly stage?: AssignabilityStage;
}
```

#### L67 — interface IsProfileAssignableOptions

```ts
export interface IsProfileAssignableOptions {
  readonly queryable?: Knex;
}
```

#### L71 — interface ProfileAssignablePermissionsOptions

```ts
export interface ProfileAssignablePermissionsOptions {
  readonly queryable?: Knex;
  readonly requireFlag?: boolean;
  readonly requireActive?: boolean;
}
```

#### L77 — interface PermissionKeysPredicate

```ts
export interface PermissionKeysPredicate {
  readonly sql: string;
  readonly bindings: Array<string | number>;
}
```

### [src/shared/access/custody.ts](../src/shared/access/custody.ts)

#### L12 — interface CustodyActor

```ts
export interface CustodyActor {
  readonly userId: number;
  readonly email: string;
}
```

#### L22 — interface CustodySubject

```ts
export interface CustodySubject {
  readonly responsibleIds?: readonly number[];
  readonly requesterEmail?: string | null;
}
```

#### L27 — alias ResponsibleScope

```ts
export type ResponsibleScope =
  { readonly kind: "all" } | { readonly kind: "assigned"; readonly userId: number };
```

### [src/shared/access/permissionActor.ts](../src/shared/access/permissionActor.ts)

#### L5 — interface PermissionActor

```ts
export interface PermissionActor {
  readonly id: number;
  readonly email: string;
  readonly permissions: readonly EffectivePermission[];
}
```

#### L11 — interface NamedPermissionActor

```ts
export interface NamedPermissionActor extends PermissionActor {
  readonly name: string;
}
```

### [src/shared/access/publicIdentity.ts](../src/shared/access/publicIdentity.ts)

#### L10 — interface PublicRequesterIdentity

```ts
export interface PublicRequesterIdentity {
  name: string;
  email: string;
}
```

### [src/shared/access/requestAccess.ts](../src/shared/access/requestAccess.ts)

#### L17 — interface PermissionActor

```ts
export interface PermissionActor {
  readonly id: number;
  readonly email: string;
  readonly permissions: readonly EffectivePermission[];
}
```

#### L24 — interface RequestActorSource

```ts
export interface RequestActorSource {
  readonly user?: { readonly id: string; readonly email: string };
  readonly permissions?: readonly EffectivePermission[];
}
```

#### L93 — interface RequesterOwnership

```ts
export interface RequesterOwnership {
  readonly requesterUserId: number | null | undefined;
  readonly requesterEmail: string | null | undefined;
}
```

### [src/shared/attachments/attachmentRules.ts](../src/shared/attachments/attachmentRules.ts)

#### L59 — interface ConversationAttachmentCandidate

```ts
export interface ConversationAttachmentCandidate {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}
```

### [src/shared/audit/accessDenied.ts](../src/shared/audit/accessDenied.ts)

#### L5 — alias AccessDeniedEntity

```ts
export type AccessDeniedEntity = "request" | "queue" | "reports" | "prioritization";
```

#### L7 — interface AccessDeniedAttempt

```ts
export interface AccessDeniedAttempt {
  readonly entityType: AccessDeniedEntity;
  readonly entityId: string;
  readonly userId: number;
  readonly note: string;
  readonly ipAddress?: string;
  /**
   * Chaves de Permissão avaliadas na recusa: ausentes no gate ou presentes sem
   * o vínculo suficiente (Custódia ou Posse) na linha. Vazio quando a recusa não é de Permissão.
   */
  readonly deniedPermissionKeys?: readonly PermissionKey[];
}
```

### [src/shared/audit/auditCatalog.ts](../src/shared/audit/auditCatalog.ts)

#### L132 — alias AuditEntityType

```ts
export type AuditEntityType = keyof typeof auditCatalog;
```

#### L140 — alias ChangeOrigin

```ts
export type ChangeOrigin =
  "user" | "admin" | "system" | "requester" | "manual" | "internal" | "self";
```

#### L144 — alias AuditActionOf

```ts
export type AuditActionOf<E extends AuditEntityType> = (typeof auditCatalog)[E]["actions"][number];
```

#### L147 — alias ComposedAuditAction

```ts
export type ComposedAuditAction<E extends AuditEntityType> = `${E}.${AuditActionOf<E>}`;
```

### [src/shared/audit/auditLogger.ts](../src/shared/audit/auditLogger.ts)

#### L14 — interface AuditEntryBase

```ts
export interface AuditEntryBase {
  /** Identificador da entidade afetada. */
  entityId: string;
  /** Ator (quem executou). Nulo para ações de sistema. */
  userId: number | null;
  /** Valor anterior (texto livre), ex.: is_active antes. */
  previousValue?: string | null;
  newValue?: string | null;
  /** Justificativa interna da transição (nunca o retorno público). */
  note?: string | null;
  /** Snapshot do retorno público submetido na transição (só status público). */
  lastTechnicalMessage?: string | null;
  ipAddress?: string | null;
  previousMeeting?: { scheduledFor: string | null; link: string | null };
  /** Origem da alteração — restrita aos valores gravados pelo sistema. */
  changeOrigin?: ChangeOrigin | null;
  /**
   * Protocolo da solicitação vinculada ao evento. Obrigatório na prática para
   * entidades da Conversa, que não carregam o protocolo no `entityId`.
   */
  requestProtocol?: string | null;
  /**
   * Chaves de Permissão avaliadas na recusa (`*.access_denied`): ausentes no
   * gate ou presentes sem o vínculo suficiente (Custódia ou Posse) na linha.
   * Vazio nas demais ações: a chave que **autorizou** não é registrada.
   */
  deniedPermissionKeys?: readonly PermissionKey[];
}
```

#### L58 — alias AuditEntry

```ts
export type AuditEntry<
  E extends AuditEntityType = AuditEntityType,
  A extends ComposedAuditAction<E> = ComposedAuditAction<E>,
> = AuditEntryBase & { entityType: E; actionType: A };
```

#### L63 — interface ActorProfileRow

```ts
interface ActorProfileRow {
  profile_id: number;
  name: string;
}
```

### [src/shared/audit/statusAuditActions.ts](../src/shared/audit/statusAuditActions.ts)

#### L14 — alias StatusAuditAction

```ts
export type StatusAuditAction = (typeof STATUS_AUDIT_ACTIONS)[number];
```

### [src/shared/cache/ttlCache.ts](../src/shared/cache/ttlCache.ts)

#### L14 — interface TtlCacheOptions

```ts
export interface TtlCacheOptions {
  /** Relógio injetável para testes; default `Date.now`. */
  now?: () => number;
  /** Liga/desliga o cache sem mudar os call sites. Default: sempre ligado. */
  isEnabled?: () => boolean;
}
```

#### L21 — interface GetOrLoadOptions

```ts
export interface GetOrLoadOptions<T> {
  /**
   * Decide se o resultado do loader pode entrar no cache. O default cacheia
   * qualquer valor resolvido; use para representar ausência sem transformar
   * um miss em hit (ex.: `auth:user:<id>` inexistente).
   */
  shouldCache?: (value: T) => boolean;
}
```

#### L30 — interface TtlCache

```ts
export interface TtlCache {
  /**
   * Devolve o valor em cache ou executa `loader` uma única vez para a chave.
   * Chamadas concorrentes para a mesma chave compartilham a mesma promise.
   */
  getOrLoad<T>(
    key: string,
    ttlMs: number,
    loader: () => Promise<T>,
    options?: GetOrLoadOptions<T>,
  ): Promise<T>;
  /** Remove uma chave e invalida cargas em andamento que ainda não gravaram. */
  invalidate(key: string): void;
  /** Remove todas as chaves com o prefixo informado. */
  invalidatePrefix(prefix: string): void;
  /** Remove todas as entradas — usado no reset entre testes. */
  clear(): void;
}
```

#### L49 — interface CacheEntry

```ts
interface CacheEntry {
  readonly value: unknown;
  readonly expiresAt: number;
}
```

### [src/shared/catalog/baseProfiles.ts](../src/shared/catalog/baseProfiles.ts)

#### L14 — interface BaseProfilePermission

```ts
export interface BaseProfilePermission {
  readonly key: PermissionKey;
  readonly custody: Custody;
}
```

#### L19 — interface BaseProfile

```ts
export interface BaseProfile {
  /** Rótulo de exibição atual em `profiles.name`. */
  readonly profileName: string;
  /** Marca de Perfil Admin Root — escrita exclusiva do seed (§ 4.2). */
  readonly isRoot: boolean;
  readonly isAssignableTriage: boolean;
  readonly isAssignableMapping: boolean;
  readonly permissions: readonly BaseProfilePermission[];
}
```

#### L30 — alias CustodialPolicy

```ts
type CustodialPolicy = Extract<Custody, "assigned" | "all">;
```

### [src/shared/catalog/fieldCatalog.ts](../src/shared/catalog/fieldCatalog.ts)

#### L42 — alias FieldKey

```ts
export type FieldKey = (typeof FIELD_KEYS)[number];
```

### [src/shared/catalog/permissionCatalog.ts](../src/shared/catalog/permissionCatalog.ts)

#### L14 — alias Custody

```ts
export type Custody = (typeof CUSTODIES)[number];
```

#### L17 — alias CustodyType

```ts
export type CustodyType = "global" | "custodial";
```

#### L19 — interface PermissionDefinition

```ts
export interface PermissionDefinition {
  /** Chave `recurso:ação`, o vocabulário único de acesso. */
  readonly key: string;
  /** Se a chave depende da linha (`custodial`) ou não (`global`). */
  readonly custodyType: CustodyType;
  /**
   * Vínculos aceitos pela chave. Chave `global` aceita só `global`; chave
   * custodial aceita `assigned`/`all`, exceto as de posse fixa (`own`).
   */
  readonly allowedCustodies: readonly Custody[];
  /** Chaves que a composição precisa conter junto (§ 1.7 do contrato). */
  readonly dependencies: readonly string[];
}
```

#### L315 — alias PermissionKey

```ts
export type PermissionKey = (typeof PERMISSION_CATALOG)[number]["key"];
```

#### L317 — alias CatalogEntry

```ts
export type CatalogEntry = (typeof PERMISSION_CATALOG)[number];
```

#### L358 — interface PermissionGrantSource

```ts
export interface PermissionGrantSource {
  readonly permission_key: string;
  readonly custody: string;
}
```

#### L364 — interface EffectivePermission

```ts
export interface EffectivePermission {
  readonly key: PermissionKey;
  readonly custody: Custody;
}
```

### [src/shared/crypto/credentialCipher.ts](../src/shared/crypto/credentialCipher.ts)

#### L19 — interface SealedCredential

```ts
export interface SealedCredential {
  readonly ciphertext: string;
  readonly iv: string;
  readonly tag: string;
}
```

### [src/shared/datetime/businessDay.ts](../src/shared/datetime/businessDay.ts)

#### L8 — interface DayRange

```ts
export interface DayRange {
  from?: string;
  to?: string;
}
```

### [src/shared/email/emailTemplate.ts](../src/shared/email/emailTemplate.ts)

#### L17 — interface EmailPresentation

```ts
export interface EmailPresentation {
  readonly primaryColor: string;
  readonly logoUrl: string | null;
  readonly platformName: string;
}
```

#### L23 — interface RenderedEmail

```ts
export interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}
```

### [src/shared/email/smtpClient.ts](../src/shared/email/smtpClient.ts)

#### L53 — interface SmtpSettings

```ts
export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  readonly user: string;
  readonly password: string;
  readonly senderEmail: string;
  readonly senderName: string;
}
```

#### L62 — interface OutgoingEmail

```ts
export interface OutgoingEmail {
  readonly to: string;
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}
```

#### L69 — interface DeliveryResult

```ts
export interface DeliveryResult {
  /** UUID local estável e limitado ao varchar(255); não copia texto SMTP. */
  readonly providerMessageId: string;
}
```

#### L74 — class EmailDeliveryError

```ts
export class EmailDeliveryError extends Error {
  readonly isTransient: boolean;
  readonly smtpCode: number | null;
  /** Falha depois do DATA: o servidor pode ter aceito a mensagem. */
  readonly afterData: boolean;

  constructor(
    message: string,
    isTransient: boolean,
    smtpCode: number | null = null,
    afterData = false,
  ) {
    super(message);
    this.name = "EmailDeliveryError";
    this.isTransient = isTransient;
    this.smtpCode = smtpCode;
    this.afterData = afterData;
  }
}
```

#### L94 — interface SmtpReply

```ts
interface SmtpReply {
  readonly code: number;
  readonly lines: readonly string[];
}
```

#### L267 — interface SmtpDataInput

```ts
export interface SmtpDataInput {
  readonly senderName: string;
  readonly senderEmail: string;
  readonly recipientEmail: string;
  readonly subject: string;
  readonly body: string;
  readonly date: string;
  readonly messageId: string;
}
```

### [src/shared/errors/AppError.ts](../src/shared/errors/AppError.ts)

#### L1 — class AppError

```ts
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code?: string;

  constructor(message: string, statusCode = 400, code?: string) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
  }
}
```

### [src/shared/errors/ValidationError.ts](../src/shared/errors/ValidationError.ts)

#### L10 — class ValidationError

```ts
export class ValidationError extends AppError {
  public readonly fields: Record<string, string>;

  constructor(fields: Record<string, string>, message: string, code?: string) {
    super(message, 422, code);
    this.name = "ValidationError";
    this.fields = fields;
  }
}
```

### [src/shared/export/exportAudit.ts](../src/shared/export/exportAudit.ts)

#### L6 — alias ReportExportActionType

```ts
export type ReportExportActionType = "report.export_queue" | "report.export_audit_logs";
```

#### L8 — interface ReportExportAuditActor

```ts
export interface ReportExportAuditActor {
  readonly id: number;
  readonly permissions: readonly EffectivePermission[];
}
```

#### L13 — interface ReportExportAuditInput

```ts
export interface ReportExportAuditInput {
  readonly actionType: ReportExportActionType;
  readonly entityId: string;
  readonly actor: ReportExportAuditActor;
  readonly ipAddress: string | null;
  readonly rowCount: number;
  readonly fields: readonly string[];
  readonly filters: unknown;
  readonly presetId: number | null;
}
```

### [src/shared/export/exportPolicy.ts](../src/shared/export/exportPolicy.ts)

#### L5 — alias ExportResource

```ts
export type ExportResource = (typeof EXPORT_RESOURCES)[number];
```

#### L7 — interface ExportPresetConfig

```ts
export interface ExportPresetConfig {
  filters?: Record<string, unknown>;
  fields?: string[];
}
```

#### L12 — interface FieldDef

```ts
export interface FieldDef<T> {
  key: string;
  header: string;
  width?: number;
  /** Campo sensível: exportado apenas para perfis com a capacidade administrativa. */
  sensitive?: boolean;
  value: (row: T) => string | number | boolean | Date | null | undefined;
}
```

### [src/shared/middleware/auth.ts](../src/shared/middleware/auth.ts)

#### L13 — interface AuthMiddlewareOptions

```ts
interface AuthMiddlewareOptions {
  /**
   * Quando `false`, a requisição apenas consulta a janela de inatividade.
   * Rotas de SSE e polling não representam atividade do usuário.
   */
  readonly shouldRenewSessionActivity?: boolean;
}
```

#### L21 — alias AuthMiddleware

```ts
type AuthMiddleware = (req: Request, res: Response, next: NextFunction) => Promise<void>;
```

### [src/shared/middleware/rateLimit.ts](../src/shared/middleware/rateLimit.ts)

#### L1 — alias RateLimitOptions

```ts
type RateLimitOptions = {
  windowMs: number;
  limit: number;
  keyGenerator?: (key: string) => string;
};
```

### [src/shared/notifications/conversationNotification.ts](../src/shared/notifications/conversationNotification.ts)

#### L12 — interface ConversationNotificationActor

```ts
export interface ConversationNotificationActor {
  /** Nulo no envio do Solicitante anônimo, sem conta. */
  readonly id: number | null;
  readonly name: string;
  readonly kind: "requester" | "responsible";
}
```

#### L19 — interface ConversationNotificationBase

```ts
interface ConversationNotificationBase {
  /** `audit_id` do evento de negócio; junto do prefixo forma a `eventKey`. */
  readonly auditId: string;
  readonly requestId: string;
  readonly requestPointer: RequestPointer;
  readonly actor: ConversationNotificationActor;
  /** Destinatários resolvidos pelo service; o emissor remove o ator. */
  readonly recipientUserIds: readonly number[];
}
```

#### L29 — interface ConversationMessageNotificationInput

```ts
export interface ConversationMessageNotificationInput extends ConversationNotificationBase {
  readonly eventType:
    "conversation_message_from_responsible" | "conversation_message_from_requester";
  /** E-mail declarado do Solicitante anônimo, apenas para eventos públicos (RF31). */
  readonly anonymousRequesterEmail?: string | null;
}
```

#### L36 — interface ConversationResponseNotificationInput

```ts
export interface ConversationResponseNotificationInput extends ConversationNotificationBase {
  readonly unlocked: boolean;
}
```

#### L40 — interface ConversationPayloadActor

```ts
interface ConversationPayloadActor {
  id: string;
  name: string;
  kind: "requester" | "responsible";
}
```

#### L46 — alias MessageEventBase

```ts
type MessageEventBase = Omit<NotificationEventBase, "actorUserId"> & {
  actorUserId: number | null;
};
```

#### L50 — alias EventBuilder

```ts
type EventBuilder = (
  base: NotificationEventBase,
  requestPointer: RequestPointer,
  actor: ConversationPayloadActor,
) => NotificationEvent;
```

#### L56 — alias MessageEventBuilder

```ts
type MessageEventBuilder = (
  base: MessageEventBase,
  requestPointer: RequestPointer,
  actor: ConversationPayloadActor,
) => NotificationEvent;
```

### [src/shared/notifications/emailOperationPort.ts](../src/shared/notifications/emailOperationPort.ts)

#### L18 — interface EmailOperationInput

```ts
export interface EmailOperationInput {
  readonly eventType: NotificationEventType;
  readonly eventKey: string;
  readonly dedupKey: string;
  readonly recipientEmail: string;
  readonly recipientUserId: number | null;
  readonly requestId: string;
  readonly payload: NotificationPayload;
}
```

#### L28 — interface EmailOperationSink

```ts
export interface EmailOperationSink {
  resolveRecipientEmails(
    trx: Knex.Transaction,
    userIds: readonly number[],
  ): Promise<Map<number, string>>;
  enqueueBatch(trx: Knex.Transaction, inputs: readonly EmailOperationInput[]): Promise<void>;
}
```

### [src/shared/notifications/emitNotification.ts](../src/shared/notifications/emitNotification.ts)

#### L15 — interface CommittedNotification

```ts
export interface CommittedNotification {
  notificationId: string;
  recipientUserId: number;
}
```

### [src/shared/notifications/mappingScheduledNotification.ts](../src/shared/notifications/mappingScheduledNotification.ts)

#### L6 — interface MappingScheduledNotificationInput

```ts
export interface MappingScheduledNotificationInput extends Omit<
  MappingScheduledNotificationPayload,
  "type"
> {
  /** `audit_id` do `mapping.complete`; junto do prefixo forma a `eventKey`. */
  auditId: string;
  requestId: string;
  actorUserId: number;
  /** Solicitante autenticado (`requests.requester_user_id`). */
  requesterUserId: number | null;
  /** E-mail declarado, quando o Solicitante não tem conta (RF31). */
  requesterEmail?: string | null;
  /**
   * Designado de custódia da solicitação (`requests.mapping_professional_id`)
   * — a audiência declarada na matriz #156.
   */
  requestMappingAssigneeUserId: number | null;
}
```

### [src/shared/notifications/notificationChannel.ts](../src/shared/notifications/notificationChannel.ts)

#### L4 — interface NotificationToDeliver

```ts
export interface NotificationToDeliver {
  recipientUserId: number;
  eventType: NotificationEventType;
  /** Chave do evento de negócio — viajada no contrato, não extraída da dedup key. */
  eventKey: string;
  requestId: string;
  payload: NotificationPayload;
  dedupKey: string;
}
```

#### L14 — interface NotificationDelivery

```ts
export interface NotificationDelivery {
  notificationId: string;
  recipientUserId: number;
}
```

#### L23 — interface NotificationChannel

```ts
export interface NotificationChannel {
  deliverBatch(
    trx: Knex.Transaction,
    notifications: readonly NotificationToDeliver[],
  ): Promise<NotificationDelivery[]>;
}
```

### [src/shared/notifications/notificationEmitter.ts](../src/shared/notifications/notificationEmitter.ts)

#### L6 — interface NotificationCommittedPayload

```ts
export interface NotificationCommittedPayload {
  userId: number;
  notificationIds: string[];
}
```

### [src/shared/notifications/notificationEvents.ts](../src/shared/notifications/notificationEvents.ts)

#### L21 — alias RequestPointer

```ts
export type RequestPointer = z.infer<typeof requestPointerPayloadSchema>;
```

#### L114 — alias ConnectorFailedNotificationPayload

```ts
export type ConnectorFailedNotificationPayload = z.infer<typeof connectorFailedPayloadSchema>;
```

#### L132 — alias StatusChangedNotificationPayload

```ts
export type StatusChangedNotificationPayload = z.infer<typeof statusChangedPayloadSchema>;
```

#### L133 — alias MappingScheduledNotificationPayload

```ts
export type MappingScheduledNotificationPayload = z.infer<typeof mappingScheduledPayloadSchema>;
```

#### L134 — alias PendingItemRespondedNotificationPayload

```ts
export type PendingItemRespondedNotificationPayload = z.infer<
  typeof pendingItemRespondedPayloadSchema
>;
```

#### L137 — alias PendingItemRespondedUnassignedNotificationPayload

```ts
export type PendingItemRespondedUnassignedNotificationPayload = z.infer<
  typeof pendingItemRespondedUnassignedPayloadSchema
>;
```

#### L140 — alias ResponsibleAssignedNotificationPayload

```ts
export type ResponsibleAssignedNotificationPayload = z.infer<
  typeof responsibleAssignedPayloadSchema
>;
```

#### L143 — alias ConversationUnlockedNotificationPayload

```ts
export type ConversationUnlockedNotificationPayload = z.infer<
  typeof conversationUnlockedPayloadSchema
>;
```

#### L146 — alias ConversationLockedNotificationPayload

```ts
export type ConversationLockedNotificationPayload = z.infer<typeof conversationLockedPayloadSchema>;
```

#### L147 — alias ConversationMessageFromResponsibleNotificationPayload

```ts
export type ConversationMessageFromResponsibleNotificationPayload = z.infer<
  typeof conversationMessageFromResponsiblePayloadSchema
>;
```

#### L150 — alias ConversationMessageFromRequesterNotificationPayload

```ts
export type ConversationMessageFromRequesterNotificationPayload = z.infer<
  typeof conversationMessageFromRequesterPayloadSchema
>;
```

#### L153 — alias NotificationPayload

```ts
export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;
```

#### L178 — alias NotificationEventBase

```ts
export type NotificationEventBase = z.infer<typeof notificationEventBaseSchema>;
```

#### L320 — alias ConnectorFailedNotificationEvent

```ts
export type ConnectorFailedNotificationEvent = z.infer<typeof connectorFailedEventSchema>;
```

#### L321 — alias StatusChangedNotificationEvent

```ts
export type StatusChangedNotificationEvent = z.infer<typeof statusChangedEventSchema>;
```

#### L322 — alias MappingScheduledNotificationEvent

```ts
export type MappingScheduledNotificationEvent = z.infer<typeof mappingScheduledEventSchema>;
```

#### L323 — alias PendingItemRespondedNotificationEvent

```ts
export type PendingItemRespondedNotificationEvent = z.infer<typeof pendingItemRespondedEventSchema>;
```

#### L324 — alias PendingItemRespondedUnassignedNotificationEvent

```ts
export type PendingItemRespondedUnassignedNotificationEvent = z.infer<
  typeof pendingItemRespondedUnassignedEventSchema
>;
```

#### L327 — alias ResponsibleAssignedNotificationEvent

```ts
export type ResponsibleAssignedNotificationEvent = z.infer<typeof responsibleAssignedEventSchema>;
```

#### L328 — alias NotificationEvent

```ts
export type NotificationEvent = z.infer<typeof notificationEventSchema>;
```

#### L329 — alias NotificationEventType

```ts
export type NotificationEventType = NotificationEvent["type"];
```

#### L338 — alias PendingItemEventType

```ts
export type PendingItemEventType = (typeof PENDING_ITEM_EVENT_TYPES)[number];
```

#### L340 — alias PendingItemNotificationEvent

```ts
export type PendingItemNotificationEvent = Extract<
  NotificationEvent,
  { type: PendingItemEventType }
>;
```

#### L353 — alias ConversationNotificationEventType

```ts
export type ConversationNotificationEventType =
  (typeof NOTIFICATION_CONVERSATION_EVENT_TYPES)[number];
```

### [src/shared/notifications/pendingItemNotification.ts](../src/shared/notifications/pendingItemNotification.ts)

#### L11 — alias PendingItemNotificationAction

```ts
export type PendingItemNotificationAction = "create" | "reopen" | "validate";
```

#### L14 — interface PendingItemNotificationRequest

```ts
export interface PendingItemNotificationRequest {
  readonly requestId: string;
  readonly requesterUserId: number | null;
  /** E-mail declarado, quando o Solicitante não tem conta (RF31). */
  readonly requesterEmail?: string | null;
  readonly pointer: RequestPointer;
}
```

#### L23 — interface PendingItemNotificationEventInput

```ts
export interface PendingItemNotificationEventInput {
  readonly action: PendingItemNotificationAction;
  readonly auditId: string;
}
```

#### L28 — interface PendingItemNotificationsInput

```ts
export interface PendingItemNotificationsInput {
  readonly request: PendingItemNotificationRequest;
  readonly actorUserId: number;
  readonly events: readonly PendingItemNotificationEventInput[];
}
```

#### L34 — interface PendingItemEventBuilder

```ts
interface PendingItemEventBuilder {
  readonly eventKeyPrefix: string;
  readonly build: (
    eventBase: NotificationEventBase,
    requestPointer: RequestPointer,
  ) => PendingItemNotificationEvent;
}
```

### [src/shared/notifications/pendingItemRespondedNotification.ts](../src/shared/notifications/pendingItemRespondedNotification.ts)

#### L14 — alias PendingItemRespondedAudience

```ts
export type PendingItemRespondedAudience =
  { kind: "assignee"; userId: number } | { kind: "active_admins"; userIds: readonly number[] };
```

#### L17 — interface PendingItemRespondedNotificationInput

```ts
export interface PendingItemRespondedNotificationInput {
  /** `audit_id` da resposta; junto do prefixo forma a `eventKey`. */
  auditId: string;
  requestId: string;
  /** Protocolo e título da solicitação — ponteiro da Allowlist. */
  requestPointer: RequestPointer;
  /** Ator da resposta; `null` em solicitação anônima sem usuário vinculado. */
  actorUserId: number | null;
  /** Resolvida pelo chamador antes da emissão, já sem o ator. */
  audience: PendingItemRespondedAudience;
}
```

#### L29 — alias PendingItemRespondedEvent

```ts
type PendingItemRespondedEvent =
  PendingItemRespondedNotificationEvent | PendingItemRespondedUnassignedNotificationEvent;
```

#### L32 — interface NotificationEventBase

```ts
interface NotificationEventBase {
  eventKey: string;
  requestId: string;
  actorUserId: number | null;
}
```

### [src/shared/notifications/responsibleAssignedNotification.ts](../src/shared/notifications/responsibleAssignedNotification.ts)

#### L5 — interface ResponsibleAssignedNotificationInput

```ts
export interface ResponsibleAssignedNotificationInput extends Omit<
  ResponsibleAssignedNotificationPayload,
  "type"
> {
  /** Usuário designado — o único destinatário. */
  recipientUserId: number;
  /** `audit_id` da designação; junto do prefixo forma a `eventKey`. */
  auditId: string;
  requestId: string;
  /** Ator da designação (o Administrador); não recebe Notificação própria. */
  actorUserId: number;
}
```

### [src/shared/notifications/statusChangedNotification.ts](../src/shared/notifications/statusChangedNotification.ts)

#### L7 — alias StatusChangeSource

```ts
export type StatusChangeSource = "status_patch" | "triage_verdict";
```

#### L15 — interface StatusTarget

```ts
export interface StatusTarget {
  statusId: number;
  isPublic: boolean;
  isRestricted: boolean;
}
```

#### L21 — interface StatusChangedNotificationInput

```ts
export interface StatusChangedNotificationInput extends Omit<
  StatusChangedNotificationPayload,
  "type"
> {
  source: StatusChangeSource;
  /** `audit_id` do evento de negócio; junto da origem forma a `eventKey`. */
  auditId: string;
  requestId: string;
  actorUserId: number;
  requesterUserId: number | null;
  /** E-mail declarado, quando o Solicitante não tem conta (RF31). */
  requesterEmail?: string | null;
  /** Status anterior; igual ao destino significa que não houve mudança. */
  previousStatusId: number | null;
  /** Status de destino; a visibilidade decide a audiência. */
  targetStatus: StatusTarget;
}
```

### [src/shared/requestMonitoring.repository.ts](../src/shared/requestMonitoring.repository.ts)

#### L12 — interface InactivityThresholdRow

```ts
interface InactivityThresholdRow {
  inactivity_threshold_ms: number | string;
}
```

### [src/shared/requestMonitoring.ts](../src/shared/requestMonitoring.ts)

#### L10 — interface RequestStoppedInput

```ts
export interface RequestStoppedInput {
  /** A solicitação ainda não está em Status terminal. */
  readonly isOpen: boolean;
  /** Tempo sem movimentação reconhecida, em milissegundos. */
  readonly idleMilliseconds: number;
  /** Limite configurável de inatividade, em milissegundos. */
  readonly inactivityThresholdMs: number;
}
```

#### L20 — interface RequestMonitoringInput

```ts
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
```

#### L34 — interface RequestMonitoring

```ts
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
```

#### L85 — alias SlaSignalState

```ts
export type SlaSignalState = "valid" | "indeterminate" | "unavailable";
```

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

#### L8 — interface SavedAttachment

```ts
export interface SavedAttachment {
  fileName: string; // nome original do arquivo
  mimeType: string; // MIME detectado no upload
  sizeBytes: number; // tamanho em bytes
  contentHash: string | null; // SHA-256 hexadecimal quando solicitado
  storageKey: string; // chave relativa persistida no banco (basename)
  storagePath: string; // caminho absoluto em disco — uso interno, nunca exposto na API
}
```

#### L23 — interface SaveFilesOptions

```ts
export interface SaveFilesOptions {
  /** Calcula o SHA-256 apenas para os fluxos que persistem `content_hash`. */
  readonly hashContent?: boolean;
}
```

### [src/shared/storage/zipArchive.ts](../src/shared/storage/zipArchive.ts)

#### L16 — interface ZipEntry

```ts
export interface ZipEntry {
  /** Nome da entrada dentro do ZIP (UTF-8, sem diretórios). */
  name: string;
  content: Buffer;
  modifiedAt: Date;
}
```

### [src/shared/transport/websocket.ts](../src/shared/transport/websocket.ts)

#### L13 — alias WebSocketUpgradeHandler

```ts
export type WebSocketUpgradeHandler = (
  request: IncomingMessage,
  socket: Duplex,
  head: Buffer,
) => void;
```

#### L19 — interface WebSocketUpgradeRouter

```ts
export interface WebSocketUpgradeRouter {
  /** Registra um caminho e devolve a função que remove o registro. */
  register(path: string, handler: WebSocketUpgradeHandler): () => void;
  close(): void;
}
```

### [src/shared/types/duplicates.ts](../src/shared/types/duplicates.ts)

#### L2 — alias DuplicateConfidence

```ts
export type DuplicateConfidence = "high" | "none";
```

#### L5 — alias PublicationStatus

```ts
export type PublicationStatus = "published" | "suppressed";
```

#### L13 — alias SuppressionReason

```ts
export type SuppressionReason =
  | "inactive_status"
  | "terminal_status"
  | "restricted_request"
  | "restricted_status"
  | "missing_concluded_at"
  | "outside_window"
  | "ineligible_category"
  | "ineligible_status";
```

#### L42 — interface DuplicateAlertItem

```ts
export interface DuplicateAlertItem {
  publicId: string;
  title: string;
  summary: string;
  category: string;
  status: string;
  period: string;
}
```

#### L52 — interface DuplicateCheckResponse

```ts
export interface DuplicateCheckResponse {
  confidence: DuplicateConfidence;
  items: DuplicateAlertItem[];
}
```

#### L58 — interface SimilarityDocument

```ts
export interface SimilarityDocument {
  publicId: string;
  title: string;
  summary: string;
  category: string;
  status: string;
  period: string;
}
```

#### L68 — interface SimilarityHit

```ts
export interface SimilarityHit extends SimilarityDocument {
  score: number;
}
```

### [src/shared/types/internalNotes.ts](../src/shared/types/internalNotes.ts)

#### L1 — interface InternalNoteRow

```ts
export interface InternalNoteRow {
  internal_note_id: string;
  request_id: string;
  author_user_id: number;
  /** Snapshot da identidade do Perfil na criação; `null` em notas antigas. */
  author_profile_id_at_creation: number | null;
  /** Snapshot do nome do Perfil na criação; não participa da autorização. */
  author_profile_name_at_creation: string;
  content: string;
  created_at: Date;
  author_name: string;
}
```

#### L14 — interface InternalNoteReadStateRow

```ts
export interface InternalNoteReadStateRow {
  request_id: string;
  user_id: number;
  last_read_note_id: string;
  read_at: Date;
}
```

#### L21 — alias TimelineEventAction

```ts
export type TimelineEventAction =
  | "request.assign"
  | "request.reassign"
  | "request.unassign"
  | "request.status_change"
  | "request.reopen"
  | "request.mark_duplicate"
  | "mapping.assign";
```

#### L37 — alias AuditTimelineAction

```ts
export type AuditTimelineAction =
  TimelineEventAction | "request.override_status_admin" | "request.status_override";
```

#### L40 — alias TimelineChangeOrigin

```ts
export type TimelineChangeOrigin = "admin" | "system" | "internal" | "requester" | null;
```

#### L42 — interface TimelineCursor

```ts
export interface TimelineCursor {
  t: Date;
  type: "note" | "event";
  id: string;
}
```

#### L48 — interface TimelineEventRow

```ts
export interface TimelineEventRow {
  audit_id: string;
  action_type: AuditTimelineAction;
  previous_value: string | null;
  new_value: string | null;
  /** Justificativa interna da transição (`audit_history.note`). */
  note: string | null;
  /** Snapshot do retorno público da transição (`audit_history.last_technical_message`). */
  last_technical_message: string | null;
  change_origin: TimelineChangeOrigin;
  occurred_at: Date;
  actor_user_id: number | null;
  actor_name: string | null;
  /** Snapshot da identidade do Perfil do ator; `null` em eventos antigos. */
  actor_profile_id: number | null;
  /** Snapshot do nome do Perfil do ator; `null` em eventos antigos. */
  actor_profile_name: string | null;
}
```

#### L68 — interface TriageHistoryRow

```ts
export interface TriageHistoryRow {
  triage_id: string;
  adherent_to_scope: "Sim" | "Não" | "";
  adherent_justification: string;
  change_category: "Sim" | "Não" | "";
  new_category: string;
  preliminary_complexity: string;
  perceived_risks: string;
  suggested_responsible: string;
  suggested_responsible_justification: string;
  exit_status: number;
  result: string;
  conclusion_justification: string;
  assignee_user_id: number | null;
  assignee_name: string | null;
  assignee_email: string | null;
  last_technical_message: string | null;
  occurred_at: Date;
}
```

#### L89 — interface MappingHistoryParticipant

```ts
export interface MappingHistoryParticipant {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L96 — interface MappingHistoryAssignee

```ts
export interface MappingHistoryAssignee {
  id: string;
  userId: number;
  name: string;
  email: string;
  jobTitle: string | null;
}
```

#### L105 — interface MappingHistoryRow

```ts
export interface MappingHistoryRow {
  protocol: string;
  mapping_id: string;
  professional_id: string | null;
  scheduled_for: Date | string | null;
  duration_minutes: number | null;
  modality: "REMOTE" | "IN_PERSON" | null;
  meeting_link: string | null;
  location: string | null;
  notes: string | null;
  target_status_id: number | null;
  justification: string | null;
  last_technical_message: string | null;
  appointment_status: "SCHEDULED" | "CONFIRMED" | "CANCELLED" | "RESCHEDULED" | null;
  confirmed_at: Date | string | null;
  cancelled_at: Date | string | null;
  cancellation_reason: string | null;
  rescheduled_from_id: string | null;
  rescheduled_at: Date | string | null;
  reschedule_reason: string | null;
  occurred_at: Date;
  participants: MappingHistoryParticipant[];
  mappingAssignee: MappingHistoryAssignee | null;
}
```

### [src/shared/types/pagination.ts](../src/shared/types/pagination.ts)

#### L1 — interface PaginatedResponse

```ts
export interface PaginatedResponse<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}
```

### [src/shared/types/pendingItems.ts](../src/shared/types/pendingItems.ts)

#### L8 — alias PendencyStatus

```ts
export type PendencyStatus = "requested" | "responded" | "validated";
```

#### L10 — alias PendingItemType

```ts
export type PendingItemType = "field_edit" | "observation";
```

#### L12 — alias PendingFieldValue

```ts
export type PendingFieldValue = string | number | boolean | null;
```

#### L14 — interface PendingFieldRef

```ts
export interface PendingFieldRef {
  fieldKey: string;
  /** Rótulo do catálogo (`fieldCatalog`) — ex.: "Nome completo". */
  fieldLabel: string;
  currentValue: PendingFieldValue;
}
```

#### L21 — alias AttachmentOrigin

```ts
export type AttachmentOrigin = "request" | "pending_item";
```

#### L23 — interface InternalAttachment

```ts
export interface InternalAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Origem do anexo na solicitação. */
  origin: AttachmentOrigin;
  /** `null` quando o download não é disponibilizado ao chamador. */
  downloadUrl: string | null;
  canDownload: boolean;
}
```

#### L35 — interface UnreadState

```ts
export interface UnreadState {
  count: number;
  hasUnread: boolean;
  lastUnreadAt: string | null;
}
```

#### L41 — interface CorrectionAlert

```ts
export interface CorrectionAlert {
  count: number;
  batchId: string;
}
```

#### L46 — interface PendingSummary

```ts
export interface PendingSummary {
  total: number;
  requested: number;
  responded: number;
  validated: number;
}
```

### [src/shared/types/portalConfig.ts](../src/shared/types/portalConfig.ts)

#### L15 — alias SolicitationMode

```ts
export type SolicitationMode = "PUBLIC" | "AUTHENTICATED";
```

#### L20 — interface PortalAssets

```ts
export interface PortalAssets {
  logoLightUrl: string;
  logoDarkUrl: string;
  // Quando true, o logo (SVG) é renderizado monocromático na cor primária.
  logoUsePrimaryColor: boolean;
  avatarLightUrl: string;
  avatarDarkUrl: string;
  loginImageLightUrl: string;
  loginImageDarkUrl: string;
  faviconLightUrl: string;
  faviconDarkUrl: string;
}
```

#### L45 — alias AssetKey

```ts
export type AssetKey = (typeof ASSET_KEYS)[number];
```

#### L49 — alias PortalAssetsPatch

```ts
export type PortalAssetsPatch = Partial<Record<AssetKey, string>> & {
  logoUsePrimaryColor?: boolean;
};
```

#### L74 — alias ThemeTokenKey

```ts
export type ThemeTokenKey = (typeof THEME_TOKEN_KEYS)[number];
```

#### L78 — interface StatusToneTokens

```ts
export interface StatusToneTokens {
  color: string;
  background: string;
  backgroundLocked: boolean;
}
```

#### L85 — interface ThemeGradient

```ts
export interface ThemeGradient {
  from: string; // hex #RRGGBB / #RRGGBBAA
  to: string; // hex #RRGGBB / #RRGGBBAA
  angle?: number; // graus 0..360 (default 143 quando ausente)
}
```

#### L94 — interface ThemeTokens

```ts
export interface ThemeTokens extends Record<ThemeTokenKey, string> {
  gradient: ThemeGradient;
  statuses: Record<StatusTone, StatusToneTokens>;
}
```

#### L100 — interface PortalTheme

```ts
export interface PortalTheme {
  light: ThemeTokens;
  dark: ThemeTokens;
}
```

#### L108 — interface PortalCategory

```ts
export interface PortalCategory {
  id: number;
  name: string;
  description: string;
  isActive: boolean;
  isPubliclyListable: boolean;
}
```

#### L124 — alias StatusMode

```ts
export type StatusMode = (typeof STATUS_MODES)[number];
```

#### L140 — interface PortalStatus

```ts
export interface PortalStatus {
  id: number;
  name: string;
  isCore: boolean;
  isPublic: boolean;
  isTerminal: boolean;
  readonly isPaused: boolean;
  triageMode: StatusMode;
  mappingMode: StatusMode;
  isRestricted: boolean;
  tone: StatusTone;
  isActive: boolean;
  isDuplicateCorpusEligible: boolean;
}
```

#### L155 — alias PortalStatusPatch

```ts
export type PortalStatusPatch = Omit<PortalStatus, "isPaused">;
```

#### L171 — alias PrioritizationCriterion

```ts
export type PrioritizationCriterion = (typeof PRIORITIZATION_CRITERIA)[number];
```

#### L176 — alias PrioritizationWeights

```ts
export type PrioritizationWeights = Record<PrioritizationCriterion, number>;
```

#### L179 — interface PortalConfig

```ts
export interface PortalConfig {
  platformName: string;
  solicitationMode: SolicitationMode;
  protocolMask: string;
  theme: PortalTheme;
  assets: PortalAssets;
  categories: PortalCategory[];
  statuses: PortalStatus[];
  prioritizationWeights: PrioritizationWeights;
}
```

#### L195 — alias PortalSections

```ts
export type PortalSections = Partial<PortalConfig>;
```

#### L197 — alias AccessSection

```ts
export type AccessSection = Pick<PortalConfig, "solicitationMode">;
```

#### L198 — alias IdentitySection

```ts
export type IdentitySection = Pick<PortalConfig, "platformName" | "protocolMask">;
```

#### L199 — alias ThemeSection

```ts
export type ThemeSection = Pick<PortalConfig, "theme">;
```

#### L200 — alias AssetsSection

```ts
export type AssetsSection = Pick<PortalConfig, "assets">;
```

#### L201 — alias CategoriesSection

```ts
export type CategoriesSection = Pick<PortalConfig, "categories">;
```

#### L202 — alias StatusesSection

```ts
export type StatusesSection = Pick<PortalConfig, "statuses">;
```

#### L203 — alias PrioritizationWeightsSection

```ts
export type PrioritizationWeightsSection = Pick<PortalConfig, "prioritizationWeights">;
```

#### L210 — interface DuplicateDetectionSettings

```ts
export interface DuplicateDetectionSettings {
  enabled: boolean;
  completedWindowMonths: number;
}
```

#### L216 — interface CategoryRow

```ts
export interface CategoryRow {
  category_id: number;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  display_order: number | null;
  is_publicly_listable: boolean;
}
```

#### L226 — interface StatusRow

```ts
export interface StatusRow {
  status_id: number;
  name: string;
  is_public: boolean;
  is_core: boolean;
  is_restricted: boolean;
  is_terminal: boolean;
  is_paused: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
  tone: StatusTone;
  order_number: number;
  is_active: boolean;
  is_duplicate_corpus_eligible: boolean;
}
```

### [src/shared/types/prioritization.ts](../src/shared/types/prioritization.ts)

#### L8 — interface CriterionRow

```ts
export interface CriterionRow {
  criterion_id: string;
  name: string;
  weight: number;
  active: boolean;
  display_order: number;
}
```

#### L23 — alias Classification

```ts
export type Classification = RequestPriority;
```

#### L26 — interface PriorityRangeRow

```ts
export interface PriorityRangeRow {
  priority_id: number;
  level: Classification;
  min_score: number;
  max_score: number;
}
```

#### L38 — interface PrioritySuggestionSignals

```ts
export interface PrioritySuggestionSignals {
  operationalImpact: string | null;
  perceivedCriticality: string | null;
  hasManualControls: boolean | null;
  desiredDeadline: Date | string | null;
  executionFrequency: string | null;
  approximateVolume: string | null;
  peopleInvolved: number | null;
  estimatedMonthlyEffort: number | null;
  averageDuration: string | null;
  dependsOnOtherAreas: boolean | null;
  requestType: string | null;
  /** Sinais de texto (avaliados no B2 / issue #323). */
  mainRisks: string | null;
  clientImpact: string | null;
  justification: string | null;
  otherAreasDetail: string | null;
  processSteps: string | null;
  systemsUsed: string | null;
  /** Rascunho da Triagem enviado no corpo da requisição (não vem do banco). */
  preliminaryComplexity: string | null;
}
```

#### L62 — interface EvaluationRow

```ts
export interface EvaluationRow {
  protocol: string;
  notes: Record<string, number>;
  score: number;
  classification: Classification;
  calculated_by: number;
  calculated_at: Date;
}
```

### [src/shared/types/profile.ts](../src/shared/types/profile.ts)

#### L9 — interface ProfileRow

```ts
export interface ProfileRow {
  profile_id: number;
  name: string;
  description: string | null;
  is_active: boolean;
  is_root: boolean;
  is_assignable_triage: boolean;
  is_assignable_mapping: boolean;
  created_at: Date;
  updated_at: Date;
}
```

#### L22 — interface ProfileWithUserCountRow

```ts
export interface ProfileWithUserCountRow extends ProfileRow {
  user_count: number;
}
```

#### L27 — interface ProfilePermissionRow

```ts
export interface ProfilePermissionRow {
  profile_id: number;
  permission_key: string;
  custody: string;
}
```

#### L41 — interface ProfileReference

```ts
export interface ProfileReference {
  id: string;
  name: string;
}
```

#### L51 — interface ProfileSnapshot

```ts
export interface ProfileSnapshot {
  id: string | null;
  name: string;
}
```

#### L68 — interface SessionProfileReference

```ts
export interface SessionProfileReference extends ProfileReference {
  isRoot: boolean;
}
```

### [src/shared/types/queue.types.ts](../src/shared/types/queue.types.ts)

#### L4 — interface RequestSummary

```ts
export interface RequestSummary {
  protocol: string;
  createdAt: string;
  processName: string;
  priority: RequestPriority | null;
  status: RequestStatus;
  assignee: string | null;
  /**
   * Designado do mapeamento: custódia em `requests.mapping_professional_id`
   * (não o executor `mappings.professional_id` — `docs/rules/assignment.md`).
   */
  mappingAssignee: string | null;
  requesterName: string;
  /**
   * Foto de perfil (`users.avatar_url`) da conta vinculada ao solicitante.
   * `null` sem conta vinculada, sem foto ou na consulta anônima por e-mail.
   */
  requesterAvatarUrl: string | null;
}
```

#### L25 — alias SlaClassification

```ts
export type SlaClassification = "em-curso" | "no-limite" | "violado" | "cumprido";
```

#### L28 — alias SlaReasonCode

```ts
export type SlaReasonCode =
  | "sem-avaliacao"
  | "sem-prioridade"
  | "aguardando-publicacao"
  | "politica-inaplicavel"
  | "configuracao-incompleta"
  | "historico-insuficiente"
  | "informacao-insuficiente"
  | "nao-classificado";
```

#### L38 — interface SlaReason

```ts
export interface SlaReason {
  code: SlaReasonCode;
  label: string;
  stage?: string;
  policyVersion?: string;
}
```

#### L45 — interface QueueMetricsResponse

```ts
export interface QueueMetricsResponse {
  stoppedRequests?: number;
  /** Alias de compatibilidade com a mesma autoridade de `overdueRequests`. */
  slaOverdueRequests?: number | null;
  slaIndeterminateRequests?: number;
  /** Solicitações abertas sem publicação do motor disponível. */
  slaUnavailableRequests?: number;
  totalRequests: number;
  unassignedRequests: number;
  inProgressRequests: number;
  /** Indicador oficial de atrasadas; `null` quando o motor não está disponível. */
  overdueRequests: number | null;
}
```

#### L59 — alias QueuePriorityFilter

```ts
export type QueuePriorityFilter = RequestPriority | "nenhum";
```

#### L63 — alias QueueSortBy

```ts
export type QueueSortBy = (typeof QUEUE_SORT_BY)[number];
```

#### L67 — alias QueueSortOrder

```ts
export type QueueSortOrder = (typeof QUEUE_SORT_ORDER)[number];
```

#### L70 — interface QueueFilterQuery

```ts
export interface QueueFilterQuery {
  search?: string;
  status?: RequestStatus;
  priority?: QueuePriorityFilter;
  assigneeId?: string | "unassigned";
  unassigned?: boolean;
  /** Data inicial de abertura (`AAAA-MM-DD`), inclusiva em UTC. */
  createdFrom?: string;
  /** Data final de abertura (`AAAA-MM-DD`), inclusiva em UTC. */
  createdTo?: string;
  /** Departamento do solicitante, comparado de forma exata e case-insensitive. */
  department?: string;
}
```

#### L85 — interface QueueSortQuery

```ts
export interface QueueSortQuery {
  sortBy?: QueueSortBy;
  sortOrder?: QueueSortOrder;
}
```

#### L91 — alias QueueExportQuery

```ts
export type QueueExportQuery = QueueFilterQuery & QueueSortQuery;
```

#### L94 — interface QueueQuery

```ts
export interface QueueQuery extends QueueFilterQuery, QueueSortQuery {
  monitoring?: "stopped" | "overdue" | "indeterminate";
  page: number;
  pageSize: number;
}
```

#### L100 — interface QueueAssignee

```ts
export interface QueueAssignee {
  id: string;
  name: string;
}
```

#### L105 — interface QueueItem

```ts
export interface QueueItem extends RequestSummary {
  monitoring?:
    | (import("../requestMonitoring.ts").RequestMonitoring & {
        entryOrder: number;
        isSlaOverdue: boolean | null;
        slaClassification?: SlaClassification | null;
        slaState?: "valid" | "indeterminate" | "unavailable";
        slaReasons?: SlaReason[] | null;
      })
    | null;
  requesterEmail: string;
  assigneeId: string | null;
}
```

#### L119 — interface QueueResponse

```ts
export interface QueueResponse extends PaginatedResponse<QueueItem> {
  assignees: QueueAssignee[];
  /** Departamentos distintos e globais do solicitante, ordenados. */
  departments: string[];
}
```

### [src/shared/types/requests.ts](../src/shared/types/requests.ts)

#### L7 — alias RequestStatus

```ts
export type RequestStatus = string;
```

#### L12 — alias RequestPriority

```ts
export type RequestPriority = (typeof REQUEST_PRIORITIES)[number];
```

#### L23 — alias TriageResult

```ts
export type TriageResult =
  | "Elegível para avaliação"
  | "Pendente de informações"
  | "Fora do escopo"
  | "Direcionada para outra área"
  | "Duplicada"
  | "Cancelada"
  | "Backlog";
```

#### L34 — alias OperationalImpact

```ts
export type OperationalImpact = (typeof OPERATIONAL_IMPACTS)[number];
```

#### L36 — alias YesNoDetail

```ts
export type YesNoDetail = false | string;
```

#### L48 — alias RequestCategoryName

```ts
export type RequestCategoryName = string;
```

#### L50 — interface AttachmentMetadata

```ts
export interface AttachmentMetadata {
  fileName: string; // nome original do arquivo — máx. 255
  mimeType: string; // PDF, DOCX, XLSX, PNG ou JPG
  sizeBytes: number; // máximo 10 * 1024 * 1024 (10MB)
}
```

#### L56 — interface RequesterBlock

```ts
export interface RequesterBlock {
  fullName: string; // obrigatório — máx. 150
  corporateEmail: string; // obrigatório — e-mail corporativo, máx. 254 (RFC 5321)
  area: string; // obrigatório — máx. 100
  department?: string; // opcional (padrão; Admin pode tornar obrigatório) — máx. 100
  // renderização híbrida: <Select> se houver departamentos
  // cadastrados; texto livre caso contrário
  manager: string; // obrigatório — gestor responsável, máx. 150
  additionalContact?: string; // opcional — telefone, ramal ou e-mail secundário, máx. 100
}
```

#### L67 — interface DemandBlock

```ts
export interface DemandBlock {
  title: string; // obrigatório — título resumido, máx. 150
  requestType: string; // obrigatório — Tipo de Solicitação (modalidade macro,
  // ex.: Automação, Manutenção, Nova Demanda), máx. 80
  category: string; // obrigatório — Categoria da Demanda (validada contra o
  // cadastro ativo de `categories`), máx. 80
  processName: string; // obrigatório — nome formal do processo atual, máx. 150
  description: string; // obrigatório — Descrição da Necessidade, máx. 4.000
  problem: string; // obrigatório — Problema ou Oportunidade Identificada, máx. 4.000
  expectedResult: string; // obrigatório — Resultado Esperado, máx. 4.000
  justification: string; // obrigatório — Justificativa da Solicitação, máx. 4.000
}
```

#### L80 — interface OperationalBlock

```ts
export interface OperationalBlock {
  processDescription: string; // 1 — descrição resumida do processo atual, máx. 4.000
  processSteps: string; // 2 — principais etapas em tópicos/passo a passo, máx. 4.000
  systemsUsed: string; // 3 — softwares, ERPs, planilhas envolvidos, máx. 255
  executionFrequency: string; // 4 — Diária, Semanal, Mensal, Por Demanda etc., máx. 50
  volumetry: string; // 5 — ex.: "500 transações/mês", máx. 100
  peopleInvolved: number; // 6 — headcount alocado (INTEGER > 0)
  averageExecutionTime: string; // 7 — tempo médio por ciclo, ex.: "15 minutos", máx. 60
  monthlyEffortHours: number; // 8 — esforço mensal estimado em horas (DECIMAL(10,2))
  hasManualControls: YesNoDetail; // 9 — controles manuais: false ou texto do
  //      detalhamento (obrigatório junto do "Sim")
  mainRisks: string; // 10 — riscos de erro/compliance/operacionais, máx. 2.000
  clientImpact: string; // 11 — reflexo no cliente interno/externo, máx. 2.000
  operationalImpact: OperationalImpact; // 12 — Baixo/Médio/Alto/Crítico
  desiredDeadline: string; // 13 — prazo desejado, data ISO "yyyy-mm-dd"
  perceivedCriticality: RequestPriority; // 14 — criticidade percebida pelo solicitante
}
```

#### L98 — interface ComplementaryBlock

```ts
export interface ComplementaryBlock {
  hasProcessDocumentation?: YesNoDetail; // existência de documentação do processo (+ links)
  hasSimilarSolution?: YesNoDetail; // existência de solução semelhante
  dependsOnOtherAreas?: YesNoDetail; // dependência de outras áreas (+ quais)
  handlesRestrictedInfo?: YesNoDetail; // tratamento de informações restritas (LGPD/sigilo)
  additionalNotes?: string; // observações adicionais, máx. 2.000
}
```

#### L106 — alias SchedulePreferences

```ts
export type SchedulePreferences = string[];
```

#### L108 — interface RequesterTable

```ts
export interface RequesterTable {
  requester_id: string;
  user_id: number | null;
  full_name: string;
  corporate_email: string;
  area: string | null;
  department: string | null;
  manager_name: string | null;
  additional_contact: string | null;
  created_at: Date;
}
```

#### L120 — interface AssignmentContextRow

```ts
export interface AssignmentContextRow {
  status_id: number;
  closure_ref: string | null;
  reopen_ref: string | null;
  request_id: string;
  protocol: string;
  title: string;
  professional_id: string | null;
  mapping_professional_id: string | null;
  status: RequestStatus;
  category: string;
  screening_result: string | null;
  /** Conta do Solicitante; `null` nas linhas anônimas e legadas sem vínculo. */
  requester_user_id: number | null;
  /** `details_professional.user_id` do responsável da triagem (issue #124). */
  assignee_user_id: number | null;
  /** `details_professional.user_id` do designado do mapeamento (issue #124). */
  mapping_assignee_user_id: number | null;
}
```

#### L140 — interface AssignmentCandidateRow

```ts
export interface AssignmentCandidateRow {
  id: string;
  professional_id: string;
  user_id: number;
  name: string;
  email: string;
  professional_status: "active" | "inactive";
  user_is_active: boolean;
  profile_id: number;
  profile_is_active: boolean;
  is_assignable_triage: boolean;
  is_assignable_mapping: boolean;
}
```

#### L164 — interface InternalRequestRow

```ts
export interface InternalRequestRow {
  // requests
  request_id: string; // bigint serializado pelo pg
  requester_id: string; // uuid
  professional_id: string | null;
  requester_user_id: number | null;
  protocol: string;
  title: string;
  status_id: number;
  closure_ref: string | null;
  has_triage: boolean;
  reopen_ref: string | null;
  request_type: string;
  process_name: string;
  need_description: string;
  problem_opportunity: string;
  expected_result: string;
  justification: string;
  process_description: string;
  process_steps: string;
  systems_used: string;
  execution_frequency: string;
  approximate_volume: string;
  people_involved: number;
  average_duration: string;
  estimated_monthly_effort: string | number; // decimal do pg chega como string
  has_manual_controls: boolean;
  manual_controls_detail: string | null;
  main_risks: string;
  client_impact: string;
  operational_impact: OperationalImpact; // enum nativo operational_impact_level
  desired_deadline: string | Date; // coluna date
  perceived_criticality: RequestPriority; // enum nativo request_priority
  has_process_documentation: boolean | null;
  process_documentation_detail: string | null;
  has_similar_solution: boolean | null;
  similar_solution_detail: string | null;
  depends_on_other_areas: boolean | null;
  other_areas_detail: string | null;
  handles_restricted_info: boolean | null;
  restricted_info_detail: string | null;
  additional_notes: string | null;
  internal_notes: string | null;
  meeting_scheduled_for: Date | string | null;
  meeting_link: string | null;
  last_technical_message: string | null;
  last_external_update_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;

  // joins e aliases
  category: string;
  status: string;
  public_status: string;
  priority: string | null;
  assignee_user_id: number | null;
  professional_name: string | null;
  professional_email: string | null;
  requester_name: string;
  requester_email: string;
  requester_area: string | null;
  requester_department: string | null;
  requester_manager: string | null;
  requester_additional_contact: string | null;
  mapping_professional_id: string | null;
  mapping_user_id: number | null;
  mapping_name: string | null;
  mapping_email: string | null;
}
```

### [src/shared/types/sla.ts](../src/shared/types/sla.ts)

#### L16 — alias SlaStageKey

```ts
export type SlaStageKey = (typeof SLA_STAGES)[number];
```

#### L30 — alias SlaTargetStageKey

```ts
export type SlaTargetStageKey = (typeof SLA_TARGET_STAGES)[number];
```

#### L35 — alias SlaAssignmentContext

```ts
export type SlaAssignmentContext = (typeof SLA_ASSIGNMENT_CONTEXTS)[number];
```

#### L39 — alias SlaPolicyState

```ts
export type SlaPolicyState = (typeof SLA_POLICY_STATES)[number];
```

#### L43 — alias SlaHolidayScope

```ts
export type SlaHolidayScope = (typeof SLA_HOLIDAY_SCOPES)[number];
```

#### L83 — alias SlaFederationUnit

```ts
export type SlaFederationUnit = keyof typeof SLA_FEDERATION_UNITS;
```

### [src/shared/types/status.ts](../src/shared/types/status.ts)

#### L20 — alias StatusId

```ts
export type StatusId = (typeof STATUS_IDS)[keyof typeof STATUS_IDS];
```

### [src/shared/types/systemSettings.ts](../src/shared/types/systemSettings.ts)

#### L4 — alias PortalSolicitationMode

```ts
export type PortalSolicitationMode = SolicitationMode;
```

#### L20 — interface SystemSettingsRow

```ts
export interface SystemSettingsRow {
  settings_id: number;
  platform_name: string;
  solicitation_mode: SolicitationMode;
  protocol_mask: string;
  duplicate_detection_enabled: boolean;
  duplicate_completed_window_months: number;
  theme_id: number | null;
  logo_light_url: string | null;
  logo_dark_url: string | null;
  logo_use_primary_color: boolean;
  avatar_light_url: string | null;
  avatar_dark_url: string | null;
  login_image_light_url: string | null;
  login_image_dark_url: string | null;
  favicon_light_url: string | null;
  favicon_dark_url: string | null;
  inactivity_threshold_ms: number | string;
  updated_by: number | null;
  created_at: Date;
  updated_at: Date | null;
}
```

### [src/shared/types/systemTheme.ts](../src/shared/types/systemTheme.ts)

#### L3 — alias StatusTone

```ts
export type StatusTone = (typeof STATUS_TONES)[number];
```

#### L21 — alias ThemeTokenKey

```ts
export type ThemeTokenKey = (typeof THEME_TOKEN_KEYS)[number];
```

#### L24 — alias ThemePalette

```ts
export type ThemePalette = "light" | "dark";
```

#### L36 — interface SystemThemeRow

```ts
export interface SystemThemeRow {
  theme_id: number;
  // light palette
  light_background: string | null;
  light_surface: string | null;
  light_border: string | null;
  light_text_primary: string | null;
  light_text_secondary: string | null;
  light_heading: string | null;
  light_rich_black: string | null;
  light_primary: string | null;
  light_secondary: string | null;
  light_tint: string | null;
  light_on_primary: string | null;
  light_on_dark: string | null;
  light_on_gradient: string | null;
  light_gradient_from: string | null;
  light_gradient_to: string | null;
  light_gradient_angle: number | null;
  light_status_error_color: string | null;
  light_status_error_background: string | null;
  light_status_error_background_locked: boolean | null;
  light_status_success_color: string | null;
  light_status_success_background: string | null;
  light_status_success_background_locked: boolean | null;
  light_status_info_color: string | null;
  light_status_info_background: string | null;
  light_status_info_background_locked: boolean | null;
  light_status_warning_color: string | null;
  light_status_warning_background: string | null;
  light_status_warning_background_locked: boolean | null;
  light_status_neutral_color: string | null;
  light_status_neutral_background: string | null;
  light_status_neutral_background_locked: boolean | null;
  // dark palette
  dark_background: string | null;
  dark_surface: string | null;
  dark_border: string | null;
  dark_text_primary: string | null;
  dark_text_secondary: string | null;
  dark_heading: string | null;
  dark_rich_black: string | null;
  dark_primary: string | null;
  dark_secondary: string | null;
  dark_tint: string | null;
  dark_on_primary: string | null;
  dark_on_dark: string | null;
  dark_on_gradient: string | null;
  dark_gradient_from: string | null;
  dark_gradient_to: string | null;
  dark_gradient_angle: number | null;
  dark_status_error_color: string | null;
  dark_status_error_background: string | null;
  dark_status_error_background_locked: boolean | null;
  dark_status_success_color: string | null;
  dark_status_success_background: string | null;
  dark_status_success_background_locked: boolean | null;
  dark_status_info_color: string | null;
  dark_status_info_background: string | null;
  dark_status_info_background_locked: boolean | null;
  dark_status_warning_color: string | null;
  dark_status_warning_background: string | null;
  dark_status_warning_background_locked: boolean | null;
  dark_status_neutral_color: string | null;
  dark_status_neutral_background: string | null;
  dark_status_neutral_background_locked: boolean | null;
  // auditoria
  updated_at: Date | null;
}
```

### [src/shared/types/user.ts](../src/shared/types/user.ts)

#### L1 — interface User

```ts
export interface User {
  id: string;
  email: string;
  name: string;
  password: string;
  /** `String(profiles.profile_id)` — identidade estável do Perfil. */
  profileId: string;
  /** Nome vigente do Perfil — rótulo, nunca autorização. */
  profileName: string;
}
```

#### L12 — alias AuthenticatedUser

```ts
export type AuthenticatedUser = Omit<User, "password">;
```

#### L13 — alias UserRequestDTO

```ts
export type UserRequestDTO = Omit<User, "id">;
```

#### L16 — interface UserRow

```ts
export interface UserRow {
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  password_hash: string;
  profile_id: number;
  is_active: boolean;
  must_change_password: boolean;
  password_changed_at: Date;
  created_at: Date;
  updated_at: Date;
}
```

#### L31 — interface AuthUserRow

```ts
export interface AuthUserRow extends UserRow {
  profile_name: string;
  profile_is_active: boolean;
  /** Marca de Perfil Admin Root — a conta é única e fora das rotas administrativas. */
  profile_is_root: boolean;
}
```

#### L39 — interface UserMetricsResponse

```ts
export interface UserMetricsResponse {
  total: number;
  active: number;
  pending: number;
  admins: number;
}
```

### [src/shared/utils/contentDisposition.ts](../src/shared/utils/contentDisposition.ts)

#### L1 — alias ContentDispositionType

```ts
export type ContentDispositionType = "inline" | "attachment";
```

### [src/shared/utils/describeFailure.ts](../src/shared/utils/describeFailure.ts)

#### L31 — interface FailureDetails

```ts
interface FailureDetails {
  name: string;
  code?: string;
  message: string;
}
```

### [src/shared/utils/jwtUtil.ts](../src/shared/utils/jwtUtil.ts)

#### L9 — alias TokenScope

```ts
export type TokenScope = "session" | "change_password";
```

#### L11 — interface TokenPayload

```ts
export interface TokenPayload {
  id: string;
  name: string;
  email: string;
  /** Época (ms) de `users.password_changed_at` no momento da emissão — usado
   *  para revogar tokens emitidos antes de uma troca/redefinição de senha. */
  password_changed_at: number;
  /** Identificador estável da sessão, usado para rastrear inatividade. */
  sid: string;
  scope?: TokenScope;
}
```

### [src/shared/utils/xlsx.ts](../src/shared/utils/xlsx.ts)

#### L3 — interface XlsxColumn

```ts
export interface XlsxColumn<T> {
  /** Chave do campo (usada para seleção). */
  key: string;
  /** Cabeçalho exibido na planilha. */
  header: string;
  /** Largura aproximada da coluna. */
  width?: number;
  /** Extrai/forma o valor da linha. */
  value: (row: T) => string | number | boolean | Date | null | undefined;
}
```

#### L14 — interface XlsxOptions

```ts
export interface XlsxOptions {
  /** Título exibido ao lado da logo. Default: nome da aba. */
  title?: string;
  /** Linha de contexto abaixo do título. Default: "Gerado em ...". */
  subtitle?: string;
  /** Logo (PNG) já resolvida — ver `modules/portalConfig/exportLogo.ts`. */
  logo?: Buffer | null;
  /** Mensagem exibida quando não há linhas para exportar. */
  emptyMessage?: string;
}
```

### [src/shared/validation/zodErrors.ts](../src/shared/validation/zodErrors.ts)

#### L23 — interface GroupedIssues

```ts
interface GroupedIssues {
  missing: ZodError["issues"][number][];
  invalid: ZodError["issues"][number][];
}
```

## 2. Declarações sem anotação explícita

### [src/app.ts](../src/app.ts)

- L15 — variável: `app`
- L31 — variável: `uploadRoot`

### [src/bootstrap.ts](../src/bootstrap.ts)

- L39 — variável: `httpServer`
- L40 — variável: `upgradeRouter`
- L41 — variável: `conversationWebSocket`
- L42 — variável: `slaQueueWebSocket`
- L46 — variável: `currentEnabled`
- L47 — variável: `slaOperational`
- L51 — variável: `slaCurrentProducer`
- L54 — parâmetro: `error`
- L54 — retorno da função: `<anônima>()`
- L66 — parâmetro: `error`
- L66 — retorno da função: `<anônima>()`
- L67 — retorno da função: `<anônima>()`
- L72 — variável: `closed`
- L94 — parâmetro: `reject`
- L94 — parâmetro: `resolve`
- L94 — retorno da função: `<anônima>()`
- L95 — parâmetro: `error`
- L95 — retorno da função: `<anônima>()`
- L103 — variável: `appServer`
- L105 — parâmetro: `reject`
- L105 — parâmetro: `resolve`
- L105 — retorno da função: `<anônima>()`
- L106 — variável: `onError`
- L108 — retorno da função: `<anônima>()`

### [src/configs.ts](../src/configs.ts)

- L4 — variável: `NODE_ENV`
- L5 — variável: `UPLOAD_DIR`
- L8 — variável: `key`
- L19 — variável: `EPHEMERAL_KEY_ENVIRONMENTS`
- L23 — variável: `provider`
- L39 — variável: `key`
- L50 — variável: `decoded`
- L63 — variável: `raw`
- L67 — variável: `value`
- L87 — variável: `idleTimeoutSeconds`
- L88 — variável: `warningBeforeSeconds`
- L99 — variável: `sessionIdle`
- L101 — variável: `Config`
- L106 — parâmetro: `s`
- L106 — retorno da função: `<anônima>()`
- L187 — variável: `num`
- L188 — variável: `unit`

### [src/database/conection.ts](../src/database/conection.ts)

- L10 — variável: `db`

### [src/docs/components/parameters.ts](../src/docs/components/parameters.ts)

- L3 — variável: `protocolParam`
- L11 — variável: `appointmentIdParam`
- L19 — variável: `requesterIdentityHeaderParam`
- L29 — variável: `searchParam`
- L42 — variável: `createdFromParam`
- L52 — variável: `createdToParam`
- L61 — variável: `departmentParam`
- L70 — variável: `sortByParam`
- L83 — variável: `exportFieldsParam`
- L99 — variável: `exportPresetIdParam`
- L109 — variável: `sortOrderParam`

### [src/docs/components/responses.ts](../src/docs/components/responses.ts)

- L1 — retorno da função: `<anônima>()`
- L1 — variável: `json`
- L5 — parâmetro: `schema`
- L5 — retorno da função: `<anônima>()`
- L5 — variável: `error`

### [src/docs/components/security.ts](../src/docs/components/security.ts)

- L1 — variável: `securitySchemes`

### [src/docs/openapi.ts](../src/docs/openapi.ts)

- L1 — variável: `openapiBase`

### [src/docs/paths/attachments.ts](../src/docs/paths/attachments.ts)

- L4 — variável: `ACCESS_RULES`
- L13 — variável: `fileHeaders`
- L23 — variável: `commonErrors`

### [src/docs/paths/auditHistory.ts](../src/docs/paths/auditHistory.ts)

- L5 — variável: `auditEntityTypes`

### [src/docs/paths/conversation.ts](../src/docs/paths/conversation.ts)

- L4 — variável: `binaryAttachment`
- L6 — variável: `messageIdParam`
- L14 — variável: `conversationAttachmentIdParam`

### [src/docs/paths/index.ts](../src/docs/paths/index.ts)

- L20 — variável: `paths`

### [src/docs/paths/pendingItems.ts](../src/docs/paths/pendingItems.ts)

- L4 — variável: `dualAuth`
- L6 — variável: `pendingItemParam`

### [src/docs/paths/profiles.ts](../src/docs/paths/profiles.ts)

- L1 — retorno da função: `<anônima>()`
- L1 — variável: `errorResponse`
- L10 — retorno da função: `<anônima>()`
- L10 — variável: `validationErrorResponse`
- L20 — retorno da função: `<anônima>()`
- L20 — variável: `formatErrorCodes`
- L21 — parâmetro: `code`
- L21 — retorno da função: `<anônima>()`
- L24 — variável: `COMPOSITION_ERROR_CODES`
- L36 — variável: `CREATE_ERROR_CODES`
- L38 — variável: `UPDATE_ERROR_CODES`
- L50 — variável: `CONFLICT_ERROR_CODES`
- L52 — variável: `STATUS_ERROR_CODES`

### [src/docs/paths/reports.ts](../src/docs/paths/reports.ts)

- L15 — variável: `slaReportParameters`

### [src/docs/paths/requests.ts](../src/docs/paths/requests.ts)

- L4 — variável: `binaryAttachment`

### [src/docs/paths/slaPolicy.ts](../src/docs/paths/slaPolicy.ts)

- L103 — parâmetro: `code`
- L103 — retorno da função: `<anônima>()`
- L121 — parâmetro: `code`
- L121 — retorno da função: `<anônima>()`

### [src/docs/paths/users.ts](../src/docs/paths/users.ts)

- L3 — variável: `idParam`

### [src/docs/schemas/audit.ts](../src/docs/schemas/audit.ts)

- L3 — parâmetro: `[entity, definition]`
- L3 — retorno da função: `<anônima>()`
- L3 — variável: `auditActionTypes`
- L4 — parâmetro: `action`
- L4 — retorno da função: `<anônima>()`
- L7 — variável: `StatusTimeInterval`
- L57 — variável: `StatusTimeByStatus`
- L86 — variável: `StatusTimeResponse`

### [src/docs/schemas/auditHistory.ts](../src/docs/schemas/auditHistory.ts)

- L7 — variável: `AuditActor`
- L30 — variável: `AuditHistorySummary`
- L52 — variável: `AuditHistoryDetail`
- L106 — variável: `AuditHistoryListResponse`

### [src/docs/schemas/auth.ts](../src/docs/schemas/auth.ts)

- L8 — variável: `SessionProfileReference`
- L22 — variável: `AuthenticatedUser`
- L42 — variável: `SessionInfo`
- L54 — variável: `MeResponse`
- L72 — variável: `LoginRequest`
- L81 — variável: `LoginResponse`
- L94 — variável: `LogoutResponse`
- L102 — variável: `ChangePasswordRequest`
- L112 — variável: `ChangePasswordResponse`

### [src/docs/schemas/common.ts](../src/docs/schemas/common.ts)

- L1 — variável: `ErrorResponse`
- L22 — variável: `ValidationErrorResponse`
- L47 — variável: `AuthenticationErrorResponse`

### [src/docs/schemas/connectors.ts](../src/docs/schemas/connectors.ts)

- L6 — variável: `EmailConnectorState`
- L13 — variável: `EmailConnectorConfig`
- L85 — variável: `UpdateEmailConfigBody`
- L120 — variável: `TestEmailBody`
- L129 — variável: `TestEmailResponse`
- L139 — variável: `PendingEmailOperation`
- L179 — variável: `PendingEmailOperationsResponse`
- L191 — variável: `ReprocessEmailBody`
- L205 — variável: `ReprocessEmailResponse`

### [src/docs/schemas/conversation.ts](../src/docs/schemas/conversation.ts)

- L1 — variável: `ConversationAuthor`
- L24 — variável: `ConversationAttachment`
- L45 — variável: `ConversationReference`
- L97 — variável: `ConversationReferenceRequest`
- L123 — variável: `ConversationMessage`
- L190 — variável: `ConversationState`
- L212 — variável: `ConversationUnread`
- L231 — variável: `ConversationReceipt`
- L255 — variável: `ConversationResponse`
- L311 — variável: `MarkConversationReadRequest`
- L328 — variável: `ConversationReadResponse`
- L336 — variável: `ConversationStateResponse`
- L345 — variável: `UpdateConversationResponseRequest`
- L360 — variável: `CreateConversationMessageRequest`
- L388 — variável: `UpdateConversationMessageRequest`

### [src/docs/schemas/duplicates.ts](../src/docs/schemas/duplicates.ts)

- L13 — variável: `DuplicateCheckDemand`
- L18 — variável: `DuplicateCheckRequest`
- L27 — variável: `DuplicateAlertItem`
- L67 — variável: `DuplicateCheckResponse`
- L86 — variável: `duplicateDetectionSettingsProperties`
- L99 — variável: `DuplicateDetectionSettings`
- L106 — variável: `DuplicateDetectionPatchBody`

### [src/docs/schemas/export.ts](../src/docs/schemas/export.ts)

- L1 — variável: `ExportResource`
- L9 — variável: `ExportPresetConfig`
- L26 — variável: `ExportPreset`
- L39 — variável: `ExportPresetListResponse`
- L47 — variável: `CreateExportPresetRequest`

### [src/docs/schemas/index.ts](../src/docs/schemas/index.ts)

- L301 — variável: `schemas`

### [src/docs/schemas/internalNotes.ts](../src/docs/schemas/internalNotes.ts)

- L8 — variável: `TimelineActor`
- L24 — variável: `TimelineNote`
- L36 — variável: `TimelineEvent`
- L74 — variável: `InternalNotesResponse`
- L94 — variável: `CreateInternalNoteRequest`
- L102 — variável: `MarkInternalNotesReadRequest`

### [src/docs/schemas/notifications.ts](../src/docs/schemas/notifications.ts)

- L3 — variável: `NotificationStatusChangedPayload`
- L17 — variável: `NotificationPendingItemRespondedPayload`
- L34 — variável: `NotificationPendingItemRespondedUnassignedPayload`
- L56 — variável: `NotificationResponsibleAssignedPayload`
- L75 — variável: `NotificationMappingScheduledPayload`
- L93 — variável: `NotificationPendingItemLifecyclePayload`
- L110 — variável: `NotificationConversationPayload`
- L149 — variável: `NotificationConnectorFailedPayload`
- L171 — variável: `NotificationPayload`
- L187 — variável: `NotificationItem`
- L212 — variável: `NotificationListResponse`
- L229 — variável: `NotificationUnreadCountResponse`
- L237 — variável: `NotificationMarkReadResponse`
- L250 — variável: `NotificationMarkAllReadResponse`

### [src/docs/schemas/pendingItems.ts](../src/docs/schemas/pendingItems.ts)

- L1 — variável: `PendingFieldRef`
- L19 — variável: `PendingAttachment`
- L41 — variável: `PendingItem`
- L100 — variável: `ListPendingItemsResponse`
- L113 — variável: `CreatePendingItemsBody`
- L143 — variável: `CreatePendingItemsResponse`
- L153 — variável: `ReviewPendingItemsBody`
- L179 — variável: `ReviewDecisionValidate`
- L189 — variável: `ReviewDecisionReopen`
- L199 — variável: `ReviewPendingItemsResponse`
- L208 — variável: `RespondPendingItemBody`
- L231 — variável: `PublicVerifyBody`
- L245 — variável: `PublicVerifyResponse`

### [src/docs/schemas/portal.ts](../src/docs/schemas/portal.ts)

- L7 — variável: `StatusMode`
- L17 — variável: `StatusToneTokens`
- L35 — variável: `ThemeGradient`
- L49 — variável: `ThemeTokens`
- L136 — variável: `PortalTheme`
- L149 — variável: `PortalAssets`
- L179 — variável: `PortalCategory`
- L195 — variável: `portalStatusPatchRequired`
- L209 — variável: `portalStatusPatchProperties`
- L227 — variável: `PortalStatus`
- L257 — variável: `PortalStatusPatch`
- L268 — variável: `PrioritizationWeights`
- L300 — variável: `PortalConfig`
- L334 — variável: `PortalSections`
- L362 — variável: `PortalAccessPatchBody`
- L375 — variável: `PortalIdentityPatchBody`
- L389 — variável: `PortalThemePatchBody`
- L398 — variável: `PortalCategoriesPatchBody`
- L412 — variável: `PortalStatusesPatchBody`
- L426 — variável: `PortalPrioritizationWeightsPatchBody`

### [src/docs/schemas/prioritization.ts](../src/docs/schemas/prioritization.ts)

- L3 — variável: `PrioritizationCriterion`
- L13 — variável: `PrioritizationCriteriaList`
- L24 — variável: `EvaluatePrioritizationRequest`
- L41 — variável: `EvaluatePrioritizationResponse`
- L56 — variável: `SuggestPrioritizationRequest`
- L75 — variável: `PrioritizationSuggestionSource`
- L90 — variável: `PrioritizationSuggestedCriterion`
- L112 — variável: `PrioritySuggestion`
- L151 — variável: `SuggestPrioritizationResponse`

### [src/docs/schemas/profile.ts](../src/docs/schemas/profile.ts)

- L1 — variável: `profilePermission`
- L10 — variável: `ProfilePermission`
- L20 — variável: `ProfileReference`
- L41 — variável: `ProfileSnapshot`
- L59 — variável: `Profile`
- L99 — variável: `ProfilePermissionCatalogEntry`
- L119 — variável: `ProfileKeyCatalog`
- L147 — variável: `ProfileCreateRequest`
- L176 — variável: `ProfileUpdateRequest`
- L193 — variável: `ProfileStatusRequest`
- L201 — variável: `ProfileStatusResponse`
- L210 — variável: `ProfileDuplicateRequest`

### [src/docs/schemas/queue.ts](../src/docs/schemas/queue.ts)

- L1 — variável: `QueueMetrics`
- L35 — variável: `QueueAssignee`
- L44 — variável: `QueueItem`
- L173 — variável: `QueueResponse`
- L197 — variável: `MappingParticipant`
- L211 — variável: `MappingParticipantInput`
- L225 — variável: `MappingAssignee`
- L241 — variável: `MappingResponse`
- L312 — variável: `MappingHistoryResponse`
- L333 — variável: `MappingPayload`
- L386 — variável: `MappingAppointment`
- L440 — variável: `MappingAppointmentHistoryEntry`
- L465 — variável: `MappingAppointmentsResponse`
- L483 — variável: `CreateMappingAppointmentPayload`
- L510 — variável: `CancelMappingAppointmentPayload`
- L523 — variável: `RescheduleMappingAppointmentPayload`

### [src/docs/schemas/reports.ts](../src/docs/schemas/reports.ts)

- L1 — variável: `DashboardSituation`
- L6 — variável: `SlaReportMode`
- L11 — variável: `SlaReportTimeStats`
- L21 — variável: `SlaReportOldestItem`
- L33 — variável: `SlaReportCurrent`
- L47 — variável: `SlaReportStage`
- L63 — variável: `SlaReportStatus`
- L75 — variável: `SlaReportResponse`
- L147 — variável: `DashboardSummary`
- L167 — variável: `DashboardStatusMetric`
- L182 — variável: `DashboardPriorityMetric`
- L195 — variável: `DashboardCategoryMetric`
- L205 — variável: `DashboardTrendPoint`
- L214 — variável: `DashboardResponse`

### [src/docs/schemas/request.ts](../src/docs/schemas/request.ts)

- L1 — variável: `dateTime`
- L2 — variável: `nullableDateTime`
- L3 — variável: `nullableString`
- L6 — variável: `RequestStatus`
- L13 — variável: `RequestPriority`
- L19 — variável: `RequestCategory`
- L31 — variável: `YesNoDetail`
- L37 — variável: `RequesterBlock`
- L60 — variável: `DemandBlock`
- L84 — variável: `OperationalBlock`
- L124 — variável: `ComplementaryBlock`
- L135 — retorno da função: `<anônima>()`
- L135 — variável: `draftString`
- L137 — variável: `draftYesNo`
- L138 — variável: `draftOperationalImpact`
- L142 — variável: `draftCriticality`
- L146 — variável: `draftStepNumber`
- L148 — variável: `RequestDraftFile`
- L160 — variável: `RequestDraftIdentification`
- L174 — variável: `RequestDraftDemand`
- L199 — variável: `RequestDraftOperational`
- L238 — variável: `RequestDraftComplementary`
- L277 — variável: `RequestDraftPayload`
- L310 — variável: `SaveRequestDraftPayload`
- L319 — variável: `RequestDraftResponse`
- L333 — variável: `CreateRequestPayload`
- L350 — variável: `CreateRequestResponse`
- L360 — variável: `RequestSummary`
- L401 — variável: `PaginatedRequestSummary`
- L413 — variável: `PublicMeeting`
- L422 — variável: `PublicRequestDetail`
- L473 — variável: `Assignee`
- L487 — variável: `PrioritizationBlock`
- L505 — variável: `PendingSummary`
- L516 — variável: `UnreadState`
- L526 — variável: `CorrectionAlert`
- L535 — variável: `InternalAttachment`
- L556 — variável: `InternalRequestDetail`
- L644 — variável: `UpdateRequesterBlock`
- L655 — variável: `UpdateInternalRequestPayload`
- L668 — variável: `RequesterUpdatePayload`
- L700 — variável: `PublicOperationalImpacts`
- L721 — variável: `RequesterOperational`
- L754 — variável: `RequesterAttachment`
- L775 — variável: `PublicRequestDetails`
- L818 — variável: `ReopenRequestPayload`
- L838 — variável: `ReopenRequestResponse`
- L848 — variável: `CancelRequestPayload`
- L870 — variável: `CancelRequestResponse`
- L877 — variável: `RequesterUpdateResponse`
- L890 — variável: `RequesterRequestDetails`
- L987 — variável: `PublicTrackingResponse`
- L996 — variável: `AuthenticatedTrackingResponse`
- L1005 — variável: `TrackingResponse`
- L1013 — variável: `AssigneeSummary`
- L1025 — variável: `AssignRequestPayload`
- L1039 — variável: `AssignRequestResponse`
- L1058 — variável: `AssignAnalystPayload`
- L1081 — variável: `UpdateStatusPayload`
- L1109 — variável: `UpdateStatusResponse`
- L1121 — variável: `MarkDuplicatePayload`
- L1135 — variável: `MarkDuplicateResponse`

### [src/docs/schemas/requestsInternal.ts](../src/docs/schemas/requestsInternal.ts)

- L1 — variável: `AssigneeSummary`
- L13 — variável: `RequestMutationAcknowledgement`
- L22 — variável: `RequestInternalDetail`
- L232 — variável: `AssignRequestResponse`
- L251 — variável: `RequestStatusChangeResponse`
- L263 — variável: `InternalRequestUpdate`

### [src/docs/schemas/sla.ts](../src/docs/schemas/sla.ts)

- L3 — variável: `SlaPauseActor`
- L12 — variável: `SlaPauseStatusSnapshot`
- L26 — variável: `SlaCurrentPause`
- L66 — variável: `SlaPauseHistoryEntry`
- L90 — variável: `SlaPauseStateResponse`
- L122 — variável: `PauseSlaPayload`
- L140 — variável: `ResumeSlaPayload`

### [src/docs/schemas/slaPolicy.ts](../src/docs/schemas/slaPolicy.ts)

- L3 — variável: `SlaStagePolicy`
- L22 — variável: `SlaTarget`
- L54 — variável: `SlaDevelopmentParams`
- L64 — variável: `SlaCalendarInterval`
- L82 — variável: `SlaHoliday`
- L122 — variável: `SlaTimezoneListResponse`
- L136 — variável: `SlaCalendar`
- L161 — variável: `SlaConsumptionTrigger`
- L182 — variável: `SlaPolicyActiveResponse`
- L223 — variável: `versionMetadata`
- L236 — variável: `versionBlocks`
- L247 — variável: `SlaPolicyVersionSummary`
- L264 — variável: `SlaPolicyVersion`
- L286 — variável: `CreateSlaPolicyVersionRequest`
- L309 — variável: `ActivateSlaPolicyVersionRequest`
- L323 — variável: `SlaPolicyVersionListResponse`

### [src/docs/schemas/triage.ts](../src/docs/schemas/triage.ts)

- L1 — variável: `TriageAssignee`
- L11 — variável: `TriagemResponse`
- L64 — variável: `CreateTriagePayload`

### [src/docs/schemas/user.ts](../src/docs/schemas/user.ts)

- L2 — variável: `UserMetrics`
- L29 — variável: `UserSummary`
- L53 — variável: `UserListResponse`
- L65 — variável: `RequesterProfileBlock`
- L76 — variável: `ProfessionalProfileBlock`
- L87 — variável: `UserProfileResponse`
- L109 — variável: `AssignableProfessional`
- L127 — variável: `RequesterInput`
- L138 — variável: `ProfessionalInput`
- L157 — variável: `CreateUserRequest`
- L176 — variável: `CreateUserResponse`
- L203 — variável: `UpdateUserRequest`
- L228 — variável: `UpdateProfilePayload`
- L249 — variável: `ChangeUserStatusRequest`
- L257 — variável: `ChangeUserStatusResponse`
- L266 — variável: `ResetPasswordResponse`

### [src/docs/swagger.ts](../src/docs/swagger.ts)

- L30 — variável: `openapiSpec`
- L39 — variável: `swaggerOptions`
- L48 — retorno da função: `<anônima>()`
- L61 — parâmetro: `_req`
- L61 — parâmetro: `res`
- L61 — retorno da função: `<anônima>()`

### [src/modules/attachments/attachments.controller.ts](../src/modules/attachments/attachments.controller.ts)

- L20 — variável: `PRIVATE_FILE_HEADERS`
- L39 — parâmetro: `reject`
- L39 — parâmetro: `resolve`
- L39 — retorno da função: `<anônima>()`
- L40 — parâmetro: `error`
- L40 — retorno da função: `<anônima>()`
- L70 — variável: `parsed`
- L81 — variável: `{ protocol, attachmentId }`
- L83 — variável: `download`
- L85 — retorno da função: `<anônima>()`
- L104 — variável: `parsed`
- L108 — variável: `query`
- L112 — variável: `file`
- L132 — variável: `getAttachmentsArchive`
- L133 — variável: `params`
- L137 — variável: `archive`

### [src/modules/attachments/attachments.repository.ts](../src/modules/attachments/attachments.repository.ts)

- L9 — variável: `requestAccessRowSchema`
- L10 — parâmetro: `value`
- L10 — retorno da função: `<anônima>()`
- L20 — variável: `attachmentRowSchema`
- L30 — variável: `conversationAttachmentRowSchema`
- L36 — parâmetro: `value`
- L36 — retorno da função: `<anônima>()`
- L42 — variável: `conversationAttachmentSummaryRowSchema`
- L47 — parâmetro: `value`
- L47 — retorno da função: `<anônima>()`
- L55 — variável: `requesterAttachmentRemovalRowSchema`
- L63 — variável: `parsed`
- L78 — variável: `row`
- L109 — variável: `row`
- L131 — variável: `rows`
- L139 — retorno da função: `<anônima>()`
- L169 — variável: `row`
- L215 — parâmetro: `row`
- L215 — retorno da função: `<anônima>()`
- L229 — parâmetro: `attachment`
- L229 — retorno da função: `<anônima>()`
- L229 — variável: `rows`
- L252 — parâmetro: `row`
- L252 — retorno da função: `<anônima>()`
- L265 — variável: `updated`
- L293 — variável: `row`
- L301 — parâmetro: `builder`
- L301 — retorno da função: `<anônima>()`
- L302 — parâmetro: `conversationBuilder`
- L302 — retorno da função: `<anônima>()`
- L322 — variável: `activeAttachments`
- L343 — variável: `STORED_ATTACHMENT_COLUMNS`
- L389 — parâmetro: `trx`
- L389 — retorno da função: `<anônima>()`

### [src/modules/attachments/attachments.router.ts](../src/modules/attachments/attachments.router.ts)

- L10 — variável: `attachmentsRouter`
- L12 — variável: `attachmentGate`

### [src/modules/attachments/attachments.schema.ts](../src/modules/attachments/attachments.schema.ts)

- L3 — variável: `attachmentParamsSchema`
- L10 — variável: `archiveParamsSchema`
- L12 — variável: `attachmentQuerySchema`

### [src/modules/attachments/attachments.service.ts](../src/modules/attachments/attachments.service.ts)

- L56 — variável: `actor`
- L57 — variável: `canReadAssigned`
- L61 — variável: `canTrackOwn`
- L75 — variável: `filePath`
- L78 — variável: `stat`
- L102 — variável: `normalizedProtocol`
- L105 — variável: `actor`
- L106 — variável: `request`
- L119 — variável: `attachment`
- L125 — variável: `mode`
- L130 — variável: `request`
- L137 — variável: `attachment`
- L155 — variável: `normalizedProtocol`
- L158 — variável: `actor`
- L159 — variável: `context`
- L180 — variável: `attachment`
- L189 — variável: `mode`
- L194 — variável: `request`
- L201 — variável: `attachment`
- L209 — variável: `ATTACHMENT_NOT_FOUND_MESSAGE`
- L210 — variável: `FILE_UNAVAILABLE_CODE`
- L211 — variável: `FILE_UNAVAILABLE_MESSAGE`
- L213 — variável: `NO_ATTACHMENTS_CODE`
- L214 — variável: `DENIAL_DETAIL`
- L237 — variável: `request`
- L243 — variável: `isOwner`
- L287 — variável: `stat`
- L289 — variável: `err`
- L298 — variável: `err`
- L315 — variável: `{ request, isOwner }`
- L317 — variável: `attachment`
- L322 — variável: `absolutePath`
- L357 — variável: `{ request, isOwner }`
- L359 — variável: `attachments`
- L364 — parâmetro: `attachment`
- L364 — retorno da função: `<anônima>()`
- L364 — variável: `absolutePaths`
- L367 — parâmetro: `absolutePath`
- L367 — retorno da função: `<anônima>()`
- L373 — variável: `contents`
- L374 — parâmetro: `absolutePath`
- L374 — retorno da função: `<anônima>()`
- L376 — parâmetro: `attachment`
- L376 — retorno da função: `<anônima>()`
- L376 — variável: `entryNames`
- L378 — variável: `content`
- L379 — parâmetro: `attachment`
- L379 — parâmetro: `index`
- L379 — retorno da função: `<anônima>()`

### [src/modules/auditHistory/auditHistory.controller.ts](../src/modules/auditHistory/auditHistory.controller.ts)

- L26 — variável: `parsed`
- L41 — variável: `actor`
- L43 — variável: `parsed`
- L49 — variável: `key`
- L59 — variável: `preset`
- L74 — variável: `parsedFilters`
- L81 — variável: `file`
- L104 — variável: `id`
- L110 — variável: `detail`
- L118 — variável: `parsed`
- L124 — variável: `download`
- L142 — variável: `parsedParams`
- L146 — variável: `protocol`
- L148 — variável: `logs`
- L161 — variável: `parsedParams`
- L165 — variável: `protocol`
- L167 — variável: `result`

### [src/modules/auditHistory/auditHistory.repository.ts](../src/modules/auditHistory/auditHistory.repository.ts)

- L63 — retorno da função: `responsibleProtocols()`
- L75 — retorno da função: `conversationResponsibleProtocols()`
- L89 — retorno da função: `responsibleMappingIds()`
- L98 — retorno da função: `responsiblePendingItemIds()`
- L115 — variável: `userId`
- L117 — parâmetro: `where`
- L117 — retorno da função: `<anônima>()`
- L119 — parâmetro: `requestScope`
- L119 — retorno da função: `<anônima>()`
- L124 — parâmetro: `mappingScope`
- L124 — retorno da função: `<anônima>()`
- L129 — parâmetro: `pendingScope`
- L129 — retorno da função: `<anônima>()`
- L130 — parâmetro: `pendingTarget`
- L130 — retorno da função: `<anônima>()`
- L136 — parâmetro: `conversationScope`
- L136 — retorno da função: `<anônima>()`
- L145 — retorno da função: `mappingIdsForProtocol()`
- L153 — retorno da função: `pendingItemIdsForProtocol()`
- L166 — parâmetro: `where`
- L166 — retorno da função: `<anônima>()`
- L169 — parâmetro: `requestScope`
- L169 — retorno da função: `<anônima>()`
- L174 — parâmetro: `mappingScope`
- L174 — retorno da função: `<anônima>()`
- L179 — parâmetro: `pendingScope`
- L179 — retorno da função: `<anônima>()`
- L180 — parâmetro: `pendingTarget`
- L180 — retorno da função: `<anônima>()`
- L215 — variável: `pattern`
- L216 — parâmetro: `search`
- L216 — retorno da função: `<anônima>()`
- L229 — variável: `direction`
- L237 — variável: `query`
- L258 — variável: `countQuery`
- L265 — variável: `totalRow`
- L266 — variável: `total`
- L268 — variável: `page`
- L269 — variável: `limit`
- L270 — variável: `offset`
- L271 — variável: `items`
- L280 — variável: `query`
- L301 — variável: `query`
- L372 — variável: `row`
- L380 — variável: `byProtocol`
- L385 — variável: `byItem`
- L393 — variável: `row`
- L401 — variável: `row`
- L427 — variável: `row`
- L470 — parâmetro: `where`
- L470 — retorno da função: `<anônima>()`
- L471 — parâmetro: `requestScope`
- L471 — retorno da função: `<anônima>()`
- L477 — parâmetro: `rows`
- L477 — retorno da função: `<anônima>()`
- L483 — parâmetro: `rows`
- L483 — retorno da função: `<anônima>()`

### [src/modules/auditHistory/auditHistory.router.ts](../src/modules/auditHistory/auditHistory.router.ts)

- L13 — variável: `noStore`
- L22 — variável: `auditHistoryRoutes`
- L63 — variável: `auditLogsRouter`

### [src/modules/auditHistory/auditHistory.schema.ts](../src/modules/auditHistory/auditHistory.schema.ts)

- L6 — variável: `optionalPositiveInt`
- L10 — variável: `auditEntityNames`
- L14 — variável: `parsed`
- L18 — variável: `isoDate`
- L24 — variável: `optionalText`
- L27 — variável: `auditFilterShape`
- L38 — variável: `auditExportFilterKeys`
- L55 — variável: `auditHistoryQuerySchema`
- L64 — parâmetro: `query`
- L64 — retorno da função: `<anônima>()`
- L68 — parâmetro: `query`
- L68 — retorno da função: `<anônima>()`
- L72 — parâmetro: `query`
- L72 — retorno da função: `<anônima>()`
- L76 — parâmetro: `query`
- L76 — retorno da função: `<anônima>()`
- L90 — variável: `auditExportFilterSchema`
- L95 — variável: `auditExportQuerySchema`
- L104 — variável: `auditProtocolParamsSchema`
- L110 — variável: `auditAttachmentParamsSchema`

### [src/modules/auditHistory/auditHistory.service.ts](../src/modules/auditHistory/auditHistory.service.ts)

- L69 — variável: `custody`
- L85 — variável: `scope`
- L86 — variável: `[{ items, total }, actorRows]`
- L91 — parâmetro: `row`
- L91 — retorno da função: `<anônima>()`
- L112 — parâmetro: `row`
- L112 — retorno da função: `<anônima>()`
- L119 — variável: `previousMeetingSchema`
- L127 — variável: `occurredAt`
- L129 — variável: `userId`
- L130 — variável: `previousMeeting`
- L167 — variável: `scope`
- L170 — variável: `protocol`
- L173 — variável: `request`
- L174 — variável: `isVisible`
- L202 — variável: `row`
- L223 — variável: `ids`
- L237 — variável: `attachment`
- L262 — variável: `row`
- L279 — variável: `linkedAttachmentIds`
- L287 — variável: `attachment`
- L290 — variável: `filePath`
- L292 — variável: `stat`
- L311 — variável: `parsedStatusName`
- L314 — variável: `statusId`
- L334 — variável: `[statuses, auditRows]`
- L338 — parâmetro: `status`
- L338 — retorno da função: `<anônima>()`
- L338 — variável: `statusIdByName`
- L339 — parâmetro: `status`
- L339 — retorno da função: `<anônima>()`
- L339 — variável: `statusNameById`
- L340 — variável: `pausedStatusIds`
- L341 — parâmetro: `status`
- L341 — retorno da função: `<anônima>()`
- L342 — parâmetro: `status`
- L342 — retorno da função: `<anônima>()`
- L343 — variável: `terminalStatusIds`
- L344 — parâmetro: `status`
- L344 — retorno da função: `<anônima>()`
- L345 — parâmetro: `status`
- L345 — retorno da função: `<anônima>()`
- L347 — variável: `chronologicalRows`
- L350 — variável: `row`
- L353 — variável: `statusTransition`
- L367 — variável: `occurredAt`
- L384 — variável: `openedAt`
- L390 — parâmetro: `row`
- L390 — retorno da função: `<anônima>()`
- L390 — variável: `earliestAuditRow`
- L393 — variável: `previousStatus`
- L399 — variável: `currentStatus`
- L403 — variável: `initialStatus`
- L425 — variável: `error`
- L481 — variável: `request`
- L483 — variável: `calculatedAt`
- L484 — variável: `summary`
- L506 — variável: `request`
- L508 — variável: `rows`
- L509 — parâmetro: `row`
- L509 — retorno da função: `<anônima>()`
- L517 — variável: `filenameDateFormatter`
- L531 — variável: `scope`
- L532 — variável: `columns`
- L538 — variável: `rows`
- L539 — parâmetro: `row`
- L557 — variável: `effectiveColumns`
- L558 — variável: `logo`
- L559 — variável: `buffer`
- L564 — parâmetro: `trx`
- L564 — retorno da função: `<anônima>()`
- L571 — parâmetro: `column`
- L571 — retorno da função: `<anônima>()`

### [src/modules/auditHistory/statusTime.ts](../src/modules/auditHistory/statusTime.ts)

- L55 — variável: `pausedStatusIds`
- L56 — variável: `terminalStatusIds`
- L58 — variável: `status`
- L59 — variável: `statusId`
- L60 — variável: `enteredAt`
- L62 — variável: `transition`
- L65 — variável: `isTerminal`
- L66 — variável: `duration`
- L67 — variável: `isPaused`
- L93 — variável: `currentIsTerminal`
- L95 — variável: `currentEnd`
- L100 — variável: `currentDuration`
- L101 — variável: `currentIsPaused`
- L112 — variável: `totalActiveMilliseconds`
- L113 — variável: `totalPausedMilliseconds`
- L114 — variável: `totalsByStatus`
- L119 — variável: `interval`
- L122 — variável: `total`

### [src/modules/auth/auth.cache.ts](../src/modules/auth/auth.cache.ts)

- L9 — variável: `AUTH_STATE_PREFIX`
- L10 — variável: `PROFILE_PERMISSIONS_PREFIX`
- L32 — retorno da função: `<anônima>()`
- L33 — parâmetro: `state`
- L33 — retorno da função: `<anônima>()`
- L45 — retorno da função: `<anônima>()`

### [src/modules/auth/auth.controller.ts](../src/modules/auth/auth.controller.ts)

- L39 — variável: `sessionId`
- L40 — variável: `token`
- L53 — retorno da função: `<anônima>()`
- L53 — variável: `logout`
- L58 — retorno da função: `<anônima>()`
- L58 — variável: `authenticate`
- L59 — variável: `parsed`
- L65 — variável: `foundUser`
- L96 — retorno da função: `<anônima>()`
- L96 — variável: `me`
- L97 — variável: `userId`
- L98 — variável: `sessionUser`
- L115 — variável: `touchSession`
- L119 — retorno da função: `<anônima>()`
- L119 — variável: `changePassword`
- L120 — variável: `parsed`
- L126 — variável: `userId`
- L127 — variável: `updated`

### [src/modules/auth/auth.cookie.ts](../src/modules/auth/auth.cookie.ts)

- L4 — variável: `BASE_SESSION_COOKIE_OPTIONS`
- L11 — variável: `SESSION_COOKIE_OPTIONS`

### [src/modules/auth/auth.repository.ts](../src/modules/auth/auth.repository.ts)

- L6 — retorno da função: `authUserQuery()`
- L116 — variável: `updated`
- L126 — variável: `passwordChangedAt`

### [src/modules/auth/auth.router.ts](../src/modules/auth/auth.router.ts)

- L2 — variável: `authRoutes`

### [src/modules/auth/auth.schema.ts](../src/modules/auth/auth.schema.ts)

- L4 — variável: `maxPasswordBytes`
- L7 — parâmetro: `value`
- L7 — retorno da função: `<anônima>()`
- L9 — variável: `loginSchema`
- L14 — variável: `changePasswordSchema`
- L20 — parâmetro: `data`
- L20 — retorno da função: `<anônima>()`
- L24 — parâmetro: `data`
- L24 — retorno da função: `<anônima>()`

### [src/modules/auth/auth.service.ts](../src/modules/auth/auth.service.ts)

- L34 — variável: `DUMMY_PASSWORD_HASH`
- L37 — variável: `email`
- L39 — variável: `user`
- L55 — variável: `isPasswordValid`
- L80 — variável: `user`
- L86 — variável: `permissions`
- L105 — variável: `user`
- L115 — variável: `isCurrentPasswordValid`
- L121 — variável: `isSamePassword`
- L127 — variável: `newPasswordHash`
- L131 — parâmetro: `trx`
- L131 — retorno da função: `<anônima>()`
- L131 — variável: `{ password_changed_at }`
- L132 — variável: `result`

### [src/modules/auth/auth.session.ts](../src/modules/auth/auth.session.ts)

- L7 — variável: `IDLE_TIMEOUT_MS`
- L15 — variável: `JWT_LIFETIME_MS`
- L19 — variável: `TOMBSTONE_RETENTION_MS`
- L21 — variável: `INVALID_TOKEN_MESSAGE`
- L22 — variável: `PENDING_PASSWORD_CHANGE_MESSAGE`
- L49 — variável: `payload`
- L50 — variável: `userState`
- L88 — variável: `activityBySession`
- L104 — variável: `[sessionId, entry]`
- L112 — parâmetro: `now`
- L119 — variável: `entry`
- L120 — variável: `lastActivityAt`
- L129 — parâmetro: `now`
- L142 — parâmetro: `now`
- L143 — variável: `lastActivityAt`

### [src/modules/connectors/connectors.controller.ts](../src/modules/connectors/connectors.controller.ts)

- L27 — variável: `parsed`
- L30 — variável: `actor`
- L35 — variável: `parsed`
- L38 — variável: `actor`
- L43 — variável: `parsed`
- L50 — variável: `parsed`
- L53 — variável: `actor`

### [src/modules/connectors/connectors.rateLimit.ts](../src/modules/connectors/connectors.rateLimit.ts)

- L8 — variável: `testEmailLimiter`
- L12 — variável: `parsed`
- L28 — variável: `userId`
- L29 — variável: `key`

### [src/modules/connectors/connectors.repository.ts](../src/modules/connectors/connectors.repository.ts)

- L27 — variável: `CONNECTOR_KIND_EMAIL`
- L30 — variável: `ALERT_MAX_ATTEMPTS`
- L33 — variável: `NO_NEXT_ATTEMPT_AT`
- L108 — variável: `row`
- L120 — variável: `rows`
- L128 — parâmetro: `row`
- L128 — retorno da função: `<anônima>()`
- L151 — variável: `values`
- L179 — variável: `rows`
- L196 — retorno da função: `toOperationRow()`
- L220 — retorno da função: `<anônima>()`
- L221 — variável: `current`
- L243 — variável: `ids`
- L254 — variável: `rows`
- L260 — parâmetro: `row`
- L260 — retorno da função: `<anônima>()`
- L269 — retorno da função: `<anônima>()`
- L270 — variável: `rows`
- L272 — parâmetro: `builder`
- L272 — retorno da função: `<anônima>()`
- L274 — parâmetro: `due`
- L274 — retorno da função: `<anônima>()`
- L279 — parâmetro: `stale`
- L279 — retorno da função: `<anônima>()`
- L280 — parâmetro: `lease`
- L280 — retorno da função: `<anônima>()`
- L294 — variável: `row`
- L295 — variável: `claimToken`
- L296 — variável: `updated`
- L318 — variável: `updated`
- L391 — variável: `locked`
- L406 — variável: `current`
- L409 — variável: `attemptNumber`
- L420 — variável: `updated`
- L451 — retorno da função: `<anônima>()`
- L467 — retorno da função: `<anônima>()`
- L471 — variável: `current`
- L497 — retorno da função: `<anônima>()`
- L500 — variável: `userIds`
- L503 — variável: `operations`
- L516 — variável: `operation`
- L518 — retorno da função: `<anônima>()`
- L518 — variável: `inserted`
- L519 — variável: `payload`
- L525 — variável: `rows`
- L540 — variável: `error`
- L541 — variável: `attempts`
- L592 — variável: `rows`
- L601 — parâmetro: `row`
- L601 — retorno da função: `<anônima>()`
- L624 — parâmetro: `userId`
- L624 — retorno da função: `<anônima>()`
- L639 — variável: `query`

### [src/modules/connectors/connectors.router.ts](../src/modules/connectors/connectors.router.ts)

- L14 — variável: `connectorsRoutes`

### [src/modules/connectors/connectors.schema.ts](../src/modules/connectors/connectors.schema.ts)

- L6 — variável: `updateEmailConfigSchema`
- L17 — parâmetro: `value`
- L17 — retorno da função: `<anônima>()`
- L21 — variável: `testEmailSchema`
- L25 — variável: `reprocessEmailSchema`
- L29 — variável: `listPendingQuerySchema`

### [src/modules/connectors/connectors.service.ts](../src/modules/connectors/connectors.service.ts)

- L44 — variável: `TEST_SEND_DEADLINE_MS`
- L60 — retorno da função: `configFields()`
- L73 — variável: `fields`
- L88 — retorno da função: `publicSnapshot()`
- L94 — variável: `portal`
- L103 — variável: `row`
- L131 — parâmetro: `trx`
- L131 — retorno da função: `<anônima>()`
- L132 — variável: `current`
- L133 — variável: `previous`
- L134 — variável: `credentialValue`
- L136 — variável: `next`
- L158 — variável: `hasChangedCredential`
- L159 — variável: `credential`
- L163 — variável: `isIncomplete`
- L172 — variável: `previousSnapshot`
- L173 — variável: `nextSnapshot`
- L182 — variável: `hasConfigurationChanged`
- L186 — variável: `hasHealthRelevantChange`
- L197 — variável: `row`
- L223 — variável: `wasActive`
- L267 — variável: `config`
- L268 — variável: `sealed`
- L278 — variável: `rendered`
- L279 — variável: `resultPayload`
- L280 — variável: `resultPayloadSuccess`
- L288 — variável: `error`
- L290 — variável: `sanitized`
- L291 — parâmetro: `trx`
- L291 — retorno da função: `<anônima>()`
- L303 — parâmetro: `trx`
- L303 — retorno da função: `<anônima>()`
- L315 — variável: `rows`
- L316 — parâmetro: `row`
- L316 — retorno da função: `<anônima>()`
- L323 — parâmetro: `status`
- L323 — retorno da função: `<anônima>()`
- L335 — parâmetro: `trx`
- L335 — retorno da função: `<anônima>()`
- L337 — variável: `operation`
- L348 — parâmetro: `status`
- L348 — retorno da função: `<anônima>()`
- L357 — variável: `reprocessed`
- L383 — variável: `parsed`

### [src/modules/connectors/emailErrors.ts](../src/modules/connectors/emailErrors.ts)

- L6 — variável: `AUTH_REJECTION_CODES`
- L9 — variável: `MAX_SANITIZED_ERROR_LENGTH`
- L12 — variável: `TRANSIENT_ERROR_CODES`
- L48 — parâmetro: `code`
- L48 — retorno da função: `<anônima>()`
- L67 — variável: `code`
- L81 — variável: `classification`
- L110 — variável: `RETRY_DELAYS_MS`
- L111 — variável: `MAX_ATTEMPTS`

### [src/modules/connectors/emailOperationExecutor.ts](../src/modules/connectors/emailOperationExecutor.ts)

- L44 — variável: `SEND_DEADLINE_MS`
- L45 — variável: `LEASE_MS`
- L46 — variável: `CLAIM_LIMIT`
- L47 — variável: `ALERT_REASON_EXHAUSTED`
- L48 — variável: `ALERT_REASON_INVALID`
- L49 — variável: `ALERT_REASON_CONFIGURATION`
- L50 — variável: `ALERT_REASON_PERMANENT`
- L51 — variável: `ALERT_REASON_AMBIGUOUS`
- L55 — variável: `isStopped`
- L57 — variável: `isShuttingDown`
- L84 — variável: `rendered`
- L91 — variável: `settings`
- L96 — retorno da função: `sendPreparedEmail()`
- L97 — variável: `deadline`
- L98 — variável: `signal`
- L102 — retorno da função: `failureState()`
- L108 — variável: `isAttemptLimitReached`
- L109 — variável: `isTerminal`
- L118 — variável: `delay`
- L171 — variável: `{ isTerminal, outcome, nextState }`
- L191 — variável: `attempts`
- L192 — variável: `sealed`
- L207 — variável: `error`
- L209 — variável: `classification`
- L227 — variável: `error`
- L233 — variável: `classification`
- L254 — variável: `deliveries`
- L256 — variável: `error`
- L263 — variável: `abort`
- L267 — variável: `processed`
- L273 — variável: `config`
- L275 — variável: `[operation]`
- L286 — variável: `error`
- L301 — parâmetro: `limit`
- L305 — retorno da função: `<anônima>()`
- L305 — variável: `sweep`
- L322 — retorno da função: `<anônima>()`
- L324 — retorno da função: `<anônima>()`
- L324 — variável: `tick`
- L325 — parâmetro: `error`
- L325 — retorno da função: `<anônima>()`
- L328 — variável: `timer`
- L332 — retorno da função: `<anônima>()`
- L336 — retorno da função: `<anônima>()`

### [src/modules/connectors/emailOperationSink.ts](../src/modules/connectors/emailOperationSink.ts)

- L23 — retorno da função: `resolveRecipientEmails()`
- L29 — variável: `config`
- L39 — parâmetro: `input`
- L39 — retorno da função: `<anônima>()`

### [src/modules/conversations/conversations.controller.ts](../src/modules/conversations/conversations.controller.ts)

- L19 — variável: `parsed`
- L27 — variável: `parsed`
- L35 — variável: `protocol`
- L36 — variável: `query`
- L41 — variável: `result`
- L48 — retorno da função: `<anônima>()`
- L56 — variável: `protocol`
- L57 — variável: `body`
- L62 — variável: `result`
- L73 — variável: `protocol`
- L74 — variável: `files`
- L75 — variável: `bodyInput`
- L88 — variável: `body`
- L93 — variável: `message`
- L102 — retorno da função: `<anônima>()`
- L117 — variável: `protocol`
- L118 — variável: `body`
- L123 — variável: `result`
- L134 — variável: `{ protocol, messageId }`
- L135 — variável: `body`
- L140 — variável: `message`
- L155 — variável: `{ protocol, messageId }`
- L157 — variável: `message`

### [src/modules/conversations/conversations.events.ts](../src/modules/conversations/conversations.events.ts)

- L32 — variável: `CONVERSATION_EVENT`
- L33 — variável: `emitter`
- L39 — retorno da função: `<anônima>()`
- L45 — variável: `listener`
- L48 — variável: `error`

### [src/modules/conversations/conversations.references.ts](../src/modules/conversations/conversations.references.ts)

- L15 — variável: `MAX_REFERENCE_VALUE_LENGTH`
- L16 — variável: `UNAVAILABLE_REFERENCE_NAME`
- L38 — variável: `text`
- L65 — variável: `{ protocol, request, attachments, pendencies }`
- L72 — variável: `meeting`
- L77 — variável: `fieldKey`
- L78 — variável: `snapshot`
- L82 — parâmetro: `attachment`
- L82 — retorno da função: `<anônima>()`
- L91 — parâmetro: `pendency`
- L91 — retorno da função: `<anônima>()`
- L107 — variável: `seen`
- L110 — variável: `reference`
- L111 — variável: `key`
- L130 — parâmetro: `entry`
- L130 — retorno da função: `<anônima>()`
- L130 — variável: `available`
- L131 — variável: `hasInvalid`
- L132 — parâmetro: `reference`
- L132 — retorno da função: `<anônima>()`
- L152 — parâmetro: `entry`
- L152 — retorno da função: `<anônima>()`
- L152 — variável: `byKey`
- L155 — parâmetro: `reference`
- L155 — retorno da função: `<anônima>()`

### [src/modules/conversations/conversations.repository.ts](../src/modules/conversations/conversations.repository.ts)

- L80 — variável: `row`
- L110 — retorno da função: `messageWithAuthor()`
- L125 — variável: `MESSAGE_COLUMNS`
- L146 — retorno da função: `messageColumns()`
- L164 — variável: `query`
- L197 — variável: `row`
- L209 — variável: `row`
- L254 — variável: `[inserted]`
- L263 — variável: `messageId`
- L268 — variável: `message`
- L288 — variável: `message`
- L311 — variável: `message`
- L324 — variável: `row`
- L340 — variável: `row`
- L360 — variável: `query`
- L372 — variável: `row`
- L415 — variável: `messageFilter`
- L421 — retorno da função: `<anônima>()`
- L430 — variável: `markReceipt`
- L431 — variável: `selectReadAt`
- L432 — variável: `updateClause`
- L445 — variável: `result`
- L463 — parâmetro: `row`
- L463 — retorno da função: `<anônima>()`
- L466 — variável: `deliveredMessageIds`
- L467 — variável: `readMessageIds`
- L538 — parâmetro: `reference`
- L538 — retorno da função: `<anônima>()`

### [src/modules/conversations/conversations.router.ts](../src/modules/conversations/conversations.router.ts)

- L20 — variável: `conversationsRoutes`

### [src/modules/conversations/conversations.schema.ts](../src/modules/conversations/conversations.schema.ts)

- L3 — variável: `protocolParamsSchema`
- L7 — variável: `conversationMessageParamsSchema`
- L12 — variável: `cursorPayloadSchema`
- L32 — variável: `payload`
- L38 — variável: `idNum`
- L53 — variável: `listConversationQuerySchema`
- L64 — parâmetro: `ctx`
- L64 — parâmetro: `query`
- L64 — retorno da função: `<anônima>()`
- L79 — variável: `messageContentSchema`
- L84 — variável: `requiredMessageContentSchema`
- L89 — variável: `MAX_CONVERSATION_REFERENCES_PER_MESSAGE`
- L91 — variável: `conversationReferenceSchema`
- L102 — variável: `conversationReferencesArraySchema`
- L113 — variável: `conversationReferencesSchema`
- L116 — parâmetro: `ctx`
- L116 — parâmetro: `value`
- L129 — variável: `references`
- L141 — variável: `createConversationMessageSchema`
- L153 — variável: `removeAttachmentIdsSchema`
- L156 — parâmetro: `ctx`
- L156 — parâmetro: `value`
- L168 — variável: `ids`
- L177 — variável: `updateConversationMessageSchema`
- L185 — variável: `updateConversationResponseSchema`
- L191 — variável: `markConversationReadSchema`
- L197 — parâmetro: `value`
- L197 — retorno da função: `<anônima>()`
- L205 — variável: `conversationSocketClientMessageSchema`

### [src/modules/conversations/conversations.service.ts](../src/modules/conversations/conversations.service.ts)

- L71 — variável: `AWAITING_RESPONSIBLE_MESSAGE`
- L73 — variável: `TERMINAL_CONVERSATION_MESSAGE`
- L75 — variável: `RESPONSE_LOCKED_MESSAGE`
- L77 — variável: `MESSAGE_EDIT_WINDOW_EXPIRED`
- L79 — variável: `MESSAGE_DELETED`
- L80 — variável: `MESSAGE_NOT_FOUND`
- L82 — variável: `CONVERSATION_FILE_OPTIONS`
- L100 — variável: `id`
- L172 — variável: `count`
- L200 — variável: `responsibleUserId`
- L207 — variável: `requesterUserId`
- L224 — variável: `readState`
- L250 — variável: `recipientUserId`
- L253 — variável: `rows`
- L283 — parâmetro: `trx`
- L295 — variável: `readState`
- L315 — variável: `checkpointAt`
- L348 — variável: `responsavelId`
- L360 — variável: `responsavelId`
- L409 — variável: `awaiting`
- L466 — variável: `context`
- L514 — variável: `createdAt`
- L519 — variável: `deletedAt`
- L520 — variável: `messageId`
- L521 — variável: `storedReferences`
- L522 — parâmetro: `reference`
- L522 — retorno da função: `<anônima>()`
- L523 — parâmetro: `reference`
- L553 — parâmetro: `attachment`
- L553 — retorno da função: `<anônima>()`
- L554 — parâmetro: `attachment`
- L554 — retorno da função: `<anônima>()`
- L585 — variável: `request`
- L586 — variável: `attachments`
- L587 — variável: `pendencies`
- L611 — variável: `at`
- L660 — variável: `polling`
- L661 — variável: `rows`
- L674 — variável: `hasMore`
- L675 — variável: `pageRows`
- L676 — parâmetro: `row`
- L676 — retorno da função: `<anônima>()`
- L676 — variável: `pageMessageIds`
- L677 — variável: `participant`
- L680 — variável: `newestPageMessage`
- L682 — variável: `checkpoint`
- L702 — variável: `[attachments, referenceRows, receipts, parallelCatalog]`
- L703 — parâmetro: `row`
- L703 — retorno da função: `<anônima>()`
- L713 — variável: `referenceCatalog`
- L717 — variável: `orderedRows`
- L718 — parâmetro: `row`
- L718 — retorno da função: `<anônima>()`
- L718 — variável: `items`
- L726 — variável: `oldest`
- L727 — variável: `newestMessageId`
- L756 — variável: `context`
- L771 — variável: `mode`
- L776 — variável: `context`
- L794 — variável: `{ context }`
- L809 — variável: `context`
- L810 — variável: `participant`
- L822 — variável: `result`
- L824 — parâmetro: `trx`
- L835 — variável: `transitions`
- L845 — variável: `readState`
- L852 — variável: `checkpointAt`
- L880 — variável: `[attachments, references]`
- L892 — parâmetro: `attachment`
- L892 — retorno da função: `<anônima>()`
- L900 — parâmetro: `reference`
- L900 — retorno da função: `<anônima>()`
- L940 — variável: `committed`
- L943 — variável: `created`
- L945 — parâmetro: `trx`
- L950 — variável: `locked`
- L955 — variável: `reloaded`
- L966 — variável: `message`
- L992 — variável: `auditId`
- L1007 — variável: `requesterNotificationId`
- L1008 — variável: `recipientUserIds`
- L1014 — variável: `notifications`
- L1041 — variável: `messageIds`
- L1042 — variável: `[attachments, referenceRows, referenceCatalog]`
- L1047 — variável: `dto`
- L1050 — variável: `error`
- L1064 — variável: `text`
- L1065 — variável: `referenceInput`
- L1073 — variável: `context`
- L1079 — variável: `writeVinculo`
- L1080 — variável: `replier`
- L1102 — variável: `saved`
- L1104 — variável: `authorKind`
- L1118 — parâmetro: `reloaded`
- L1118 — retorno da função: `<anônima>()`
- L1156 — variável: `text`
- L1157 — variável: `referenceInput`
- L1165 — variável: `{ context, identity: provedIdentity }`
- L1172 — variável: `saved`
- L1198 — variável: `message`
- L1272 — variável: `blocked`
- L1299 — variável: `isAuthor`
- L1300 — variável: `isModerator`
- L1318 — variável: `blocked`
- L1345 — variável: `contentProvided`
- L1346 — variável: `referenceInput`
- L1364 — variável: `context`
- L1370 — variável: `message`
- L1377 — variável: `saved`
- L1379 — variável: `committed`
- L1382 — variável: `updated`
- L1383 — parâmetro: `trx`
- L1384 — variável: `locked`
- L1389 — variável: `reloaded`
- L1396 — variável: `current`
- L1399 — variável: `currentAttachments`
- L1400 — parâmetro: `attachment`
- L1400 — retorno da função: `<anônima>()`
- L1400 — variável: `activeIds`
- L1401 — variável: `uniqueRemoveIds`
- L1403 — parâmetro: `attachmentId`
- L1403 — retorno da função: `<anônima>()`
- L1411 — variável: `finalAttachmentCount`
- L1421 — variável: `keptIds`
- L1423 — parâmetro: `attachment`
- L1423 — retorno da função: `<anônima>()`
- L1424 — parâmetro: `attachment`
- L1424 — retorno da função: `<anônima>()`
- L1426 — variável: `keptBytes`
- L1427 — parâmetro: `attachment`
- L1427 — retorno da função: `<anônima>()`
- L1428 — parâmetro: `attachment`
- L1428 — parâmetro: `total`
- L1428 — retorno da função: `<anônima>()`
- L1429 — parâmetro: `attachment`
- L1429 — parâmetro: `total`
- L1429 — retorno da função: `<anônima>()`
- L1429 — variável: `savedBytes`
- L1439 — variável: `text`
- L1451 — variável: `previousSnapshot`
- L1473 — variável: `edited`
- L1497 — variável: `messageIds`
- L1498 — variável: `[attachments, referenceRows, referenceCatalog]`
- L1503 — variável: `dto`
- L1506 — variável: `error`
- L1518 — variável: `context`
- L1524 — variável: `message`
- L1527 — parâmetro: `trx`
- L1527 — variável: `deleted`
- L1528 — variável: `locked`
- L1533 — variável: `reloaded`
- L1538 — variável: `current`
- L1539 — variável: `currentMode`
- L1541 — variável: `previousSnapshot`
- L1543 — variável: `tombstone`
- L1577 — variável: `dto`
- L1584 — parâmetro: `responseLocked`
- L1599 — variável: `context`
- L1624 — variável: `result`
- L1626 — parâmetro: `trx`
- L1632 — variável: `locked`
- L1637 — variável: `reloaded`
- L1646 — variável: `previousLocked`
- L1660 — variável: `marker`
- L1667 — variável: `auditId`
- L1680 — variável: `requesterUserId`
- L1681 — variável: `notifications`

### [src/modules/conversations/conversations.websocket.ts](../src/modules/conversations/conversations.websocket.ts)

- L22 — variável: `CONVERSATION_WS_PATH`
- L25 — variável: `MAX_CLIENT_PAYLOAD_BYTES`
- L26 — variável: `HEARTBEAT_INTERVAL_MS`
- L27 — variável: `WS_CLOSE_SESSION_REVOKED`
- L65 — variável: `wss`
- L69 — variável: `clients`
- L72 — variável: `principal`
- L78 — variável: `permissions`
- L105 — variável: `actor`
- L107 — variável: `error`
- L139 — variável: `enqueueDelivery`
- L150 — variável: `context`
- L160 — retorno da função: `<anônima>()`
- L165 — variável: `broadcastEvent`
- L166 — variável: `payload`
- L168 — variável: `[socket, state]`
- L176 — variável: `unsubscribeEvents`
- L178 — variável: `broadcastTyping`
- L183 — variável: `payload`
- L189 — variável: `[socket, state]`
- L199 — variável: `handleClientMessage`
- L216 — variável: `parsed`
- L227 — variável: `context`
- L251 — variável: `kind`
- L257 — variável: `handleUpgrade`
- L259 — variável: `origin`
- L266 — variável: `token`
- L272 — variável: `principal`
- L278 — variável: `permissions`
- L290 — variável: `ipAddress`
- L295 — parâmetro: `webSocket`
- L295 — retorno da função: `<anônima>()`
- L306 — retorno da função: `<anônima>()`
- L310 — parâmetro: `isBinary`
- L310 — parâmetro: `raw`
- L310 — retorno da função: `<anônima>()`
- L320 — retorno da função: `<anônima>()`
- L329 — retorno da função: `<anônima>()`
- L330 — retorno da função: `<anônima>()`
- L332 — variável: `error`
- L333 — variável: `statusCode`
- L339 — variável: `unregisterUpgrade`
- L341 — retorno da função: `<anônima>()`
- L341 — variável: `heartbeat`
- L342 — variável: `socket`
- L343 — variável: `state`
- L358 — variável: `closed`
- L369 — variável: `socket`
- L373 — parâmetro: `resolve`
- L373 — retorno da função: `<anônima>()`
- L374 — retorno da função: `<anônima>()`

### [src/modules/DTOs/connectors/PendingEmailOperation.dto.ts](../src/modules/DTOs/connectors/PendingEmailOperation.dto.ts)

- L3 — variável: `OPERATION_STATUSES`
- L14 — variável: `PENDING_OPERATION_STATUS`
- L15 — variável: `IN_FLIGHT_OPERATION_STATUS`
- L16 — variável: `SENT_DELIVERY_STATUS`
- L17 — variável: `TRANSIENT_FAILURE_STATUS`
- L18 — variável: `PERMANENT_FAILURE_STATUS`
- L19 — variável: `FAILED_TRANSIENT_STATUS`
- L20 — variável: `FAILED_PERMANENT_STATUS`
- L21 — variável: `EXHAUSTED_STATUS`
- L24 — variável: `DUE_OPERATION_STATUSES`
- L27 — variável: `REPROCESSABLE_OPERATION_STATUSES`
- L34 — variável: `CLOSED_OPERATION_STATUS`
- L37 — variável: `DELIVERY_ATTEMPT_STATUSES`

### [src/modules/DTOs/requests/RequestRequests.dto.ts](../src/modules/DTOs/requests/RequestRequests.dto.ts)

- L95 — variável: `REQUEST_DRAFT_YES_NO_VALUES`

### [src/modules/DTOs/users/UpdateProfileRequest.dto.ts](../src/modules/DTOs/users/UpdateProfileRequest.dto.ts)

- L15 — variável: `updateRequesterSelfSchema`
- L29 — variável: `updateRequesterSchema`
- L47 — variável: `updateProfileSchema`

### [src/modules/duplicates/backfillConcludedAt.repository.ts](../src/modules/duplicates/backfillConcludedAt.repository.ts)

- L33 — variável: `source`
- L40 — parâmetro: `row`
- L40 — retorno da função: `<anônima>()`
- L41 — variável: `{ request_id, protocol }`
- L50 — variável: `source`
- L54 — parâmetro: `row`
- L54 — retorno da função: `<anônima>()`
- L55 — variável: `{ status_id, name }`
- L80 — variável: `source`
- L89 — variável: `eventsByProtocol`
- L91 — variável: `row`
- L92 — variável: `{ entity_id }`
- L97 — variável: `event`
- L98 — variável: `events`
- L111 — variável: `{ action_type, previous_value, new_value, occurred_at, audit_id }`
- L141 — variável: `updatedRows`

### [src/modules/duplicates/backfillConcludedAt.ts](../src/modules/duplicates/backfillConcludedAt.ts)

- L37 — variável: `BACKFILL_BATCH_SIZE`
- L76 — parâmetro: `event`
- L76 — retorno da função: `<anônima>()`
- L76 — variável: `replayEvents`
- L77 — variável: `statusId`
- L93 — variável: `replay`
- L107 — parâmetro: `candidate`
- L107 — retorno da função: `<anônima>()`
- L123 — variável: `conclusion`
- L143 — variável: `outcome`
- L144 — variável: `{ concluded, withoutEvent }`
- L148 — parâmetro: `candidate`
- L148 — retorno da função: `<anônima>()`
- L161 — variável: `outcome`
- L162 — variável: `{ concluded, withoutEvent }`
- L168 — variável: `candidate`
- L169 — variável: `didUpdate`
- L196 — variável: `dryRun`
- L197 — variável: `candidates`
- L206 — variável: `statusIdsByName`
- L207 — variável: `window`
- L211 — variável: `start`
- L212 — variável: `batch`
- L213 — parâmetro: `candidate`
- L213 — retorno da função: `<anônima>()`
- L213 — variável: `protocols`
- L216 — variável: `eventsByProtocol`
- L221 — parâmetro: `trx`
- L221 — retorno da função: `<anônima>()`
- L221 — variável: `outcome`
- L222 — variável: `eventsByProtocol`

### [src/modules/duplicates/calibration.ts](../src/modules/duplicates/calibration.ts)

- L81 — variável: `CALIBRATION_FLOOR_MIN`
- L82 — variável: `CALIBRATION_FLOOR_MAX`
- L83 — variável: `CALIBRATION_FLOOR_STEP`
- L84 — variável: `CALIBRATION_MARGIN_MIN`
- L85 — variável: `CALIBRATION_MARGIN_MAX`
- L86 — variável: `CALIBRATION_MARGIN_STEP`
- L88 — variável: `CALIBRATION_FLOOR_COUNT`
- L91 — variável: `CALIBRATION_MARGIN_COUNT`
- L102 — variável: `DEFAULT_CALIBRATION_GRID`
- L103 — parâmetro: `_`
- L103 — parâmetro: `index`
- L103 — retorno da função: `<anônima>()`
- L106 — parâmetro: `_`
- L106 — parâmetro: `index`
- L106 — retorno da função: `<anônima>()`
- L120 — variável: `sum`
- L139 — retorno da função: `observationConfidence()`
- L144 — parâmetro: `hit`
- L144 — retorno da função: `<anônima>()`
- L153 — variável: `predicted`
- L154 — variável: `truePositives`
- L155 — variável: `falsePositives`
- L156 — variável: `actualPositive`
- L157 — variável: `selectedItems`
- L158 — variável: `relevantSelectedItems`
- L160 — variável: `observation`
- L161 — variável: `relevant`
- L162 — variável: `confidence`
- L169 — variável: `selected`
- L170 — parâmetro: `hit`
- L170 — retorno da função: `<anônima>()`
- L170 — variável: `relevantSelected`
- L184 — variável: `precision`
- L185 — variável: `recall`
- L205 — variável: `predicted`
- L206 — variável: `falseNegatives`
- L207 — variável: `trueNegatives`
- L209 — variável: `observation`
- L210 — variável: `confidence`
- L231 — variável: `high`
- L232 — variável: `none`
- L247 — variável: `floor`
- L253 — variável: `margin`
- L268 — variável: `grid`
- L273 — variável: `floor`
- L274 — variável: `margin`
- L285 — parâmetro: `observation`
- L285 — retorno da função: `<anônima>()`
- L285 — variável: `observedTopScores`
- L286 — variável: `top`
- L296 — variável: `floorSeparationByFloor`
- L297 — variável: `floor`
- L298 — variável: `separation`
- L301 — variável: `score`
- L308 — variável: `floorSeparation`
- L310 — parâmetro: `left`
- L310 — parâmetro: `right`
- L310 — retorno da função: `<anônima>()`
- L319 — variável: `best`
- L329 — parâmetro: `observation`
- L329 — retorno da função: `<anônima>()`
- L331 — parâmetro: `observation`
- L331 — retorno da função: `<anônima>()`

### [src/modules/duplicates/completedWindow.ts](../src/modules/duplicates/completedWindow.ts)

- L8 — variável: `DUPLICATE_COMPLETED_WINDOW_MONTHS`
- L30 — variável: `DEFAULT_DUPLICATE_COMPLETED_WINDOW`
- L57 — variável: `hasWarned`
- L59 — parâmetro: `message`
- L59 — retorno da função: `<anônima>()`
- L71 — variável: `warnDuplicateCompletedWindowFallback`
- L72 — parâmetro: `message`
- L72 — retorno da função: `<anônima>()`

### [src/modules/duplicates/completedWindowSweep.ts](../src/modules/duplicates/completedWindowSweep.ts)

- L25 — variável: `SWEEP_BATCH_SIZE`
- L28 — variável: `window`
- L33 — variável: `candidates`
- L35 — variável: `start`
- L36 — variável: `batch`
- L38 — parâmetro: `trx`
- L38 — retorno da função: `<anônima>()`
- L39 — variável: `requestId`

### [src/modules/duplicates/concludedAtReplay.ts](../src/modules/duplicates/concludedAtReplay.ts)

- L27 — variável: `event`
- L52 — variável: `statusName`
- L72 — variável: `{ exitStatus }`

### [src/modules/duplicates/confidence.ts](../src/modules/duplicates/confidence.ts)

- L31 — variável: `DUPLICATE_CONFIDENCE_CONFIG`
- L38 — variável: `DUPLICATE_ALERT_ITEM_LIMIT`
- L62 — variável: `top`
- L81 — variável: `top`
- L85 — variável: `minimumScore`
- L88 — parâmetro: `hit`
- L88 — parâmetro: `index`
- L88 — retorno da função: `<anônima>()`

### [src/modules/duplicates/duplicates.controller.ts](../src/modules/duplicates/duplicates.controller.ts)

- L15 — variável: `parsed`
- L18 — variável: `{ message, fields }`
- L26 — variável: `error`

### [src/modules/duplicates/duplicates.rateLimit.ts](../src/modules/duplicates/duplicates.rateLimit.ts)

- L10 — variável: `RATE_LIMIT_MESSAGE`
- L13 — variável: `perTenSeconds`
- L14 — variável: `perMinute`
- L17 — variável: `ip`
- L28 — variável: `duplicateCheckRateLimit`
- L29 — variável: `duplicateTrackingRateLimit`

### [src/modules/duplicates/duplicates.repository.ts](../src/modules/duplicates/duplicates.repository.ts)

- L92 — variável: `PROJECTION_COLUMNS`
- L109 — variável: `PUBLISHED_PROJECTION_FILTER`
- L162 — variável: `{ request_id, public_id, public_title, public_summary, public_category, public_status, public_period, publication_status, is_publicly_listable, redaction_version, version, public_concluded_at, updated_at, }`
- L221 — variável: `{ request_id, created_at, title, need_description, problem_opportunity, concluded_at, is_within_window, handles_restricted_info, category_name, category_is_publicly_listable, status_id, status_is_active, status_is_terminal, status_is_restricted, status_is_duplicate_corpus_eligible, }`
- L279 — variável: `{ public_id, public_title, public_summary, public_category, public_status, public_period, publication_status, is_publicly_listable, redaction_version, suppression_reason, published_at, suppressed_at, version, }`
- L379 — variável: `rows`
- L411 — parâmetro: `row`
- L411 — retorno da função: `<anônima>()`
- L412 — variável: `{ request_id }`
- L425 — variável: `rows`
- L441 — variável: `source`
- L481 — variável: `source`
- L486 — variável: `window`
- L506 — variável: `source`
- L507 — variável: `window`
- L515 — parâmetro: `builder`
- L515 — retorno da função: `<anônima>()`
- L537 — variável: `part`
- L562 — variável: `source`
- L590 — variável: `source`
- L601 — parâmetro: `row`
- L601 — retorno da função: `<anônima>()`
- L602 — variável: `{ request_id }`
- L619 — variável: `source`
- L630 — parâmetro: `row`
- L630 — retorno da função: `<anônima>()`
- L631 — variável: `{ request_id }`
- L653 — parâmetro: `builder`
- L653 — retorno da função: `<anônima>()`
- L670 — variável: `source`

### [src/modules/duplicates/duplicates.republish.ts](../src/modules/duplicates/duplicates.republish.ts)

- L32 — variável: `REPUBLISH_BATCH_SIZE`
- L45 — variável: `[sources, existing]`
- L51 — parâmetro: `source`
- L51 — retorno da função: `<anônima>()`
- L72 — variável: `requestIds`
- L75 — variável: `completedWindow`
- L80 — variável: `start`
- L81 — variável: `batch`
- L82 — variável: `{ rows }`

### [src/modules/duplicates/duplicates.republishPublished.ts](../src/modules/duplicates/duplicates.republishPublished.ts)

- L29 — variável: `REPUBLISH_PUBLISHED_BATCH_SIZE`
- L31 — variável: `TEXT_REDACTION_VERSIONS`
- L57 — parâmetro: `[left]`
- L57 — parâmetro: `[right]`
- L57 — retorno da função: `<anônima>()`
- L93 — variável: `dryRun`
- L94 — variável: `batchSize`
- L107 — variável: `requestIds`
- L110 — variável: `start`
- L111 — variável: `batch`
- L113 — parâmetro: `trx`
- L113 — retorno da função: `<anônima>()`
- L116 — variável: `completedWindow`
- L120 — variável: `{ rows, existing }`
- L122 — parâmetro: `row`
- L122 — retorno da função: `<anônima>()`
- L122 — variável: `changedRows`
- L123 — variável: `previous`
- L127 — variável: `row`

### [src/modules/duplicates/duplicates.schema.ts](../src/modules/duplicates/duplicates.schema.ts)

- L10 — variável: `duplicateCheckPayloadSchema`

### [src/modules/duplicates/duplicates.service.ts](../src/modules/duplicates/duplicates.service.ts)

- L51 — parâmetro: `hit`
- L51 — retorno da função: `<anônima>()`
- L51 — variável: `confidence`
- L73 — variável: `query`
- L94 — variável: `query`
- L100 — variável: `ownPublicId`
- L106 — variável: `hits`
- L107 — parâmetro: `hit`
- L107 — retorno da função: `<anônima>()`

### [src/modules/duplicates/indexLifecycle.ts](../src/modules/duplicates/indexLifecycle.ts)

- L24 — variável: `ready`
- L51 — variável: `enabled`
- L62 — variável: `projections`
- L91 — retorno da função: `<anônima>()`
- L92 — variável: `projections`
- L95 — parâmetro: `since`
- L95 — retorno da função: `<anônima>()`
- L96 — variável: `changes`
- L97 — parâmetro: `change`
- L97 — retorno da função: `<anônima>()`
- L107 — parâmetro: `document`
- L107 — retorno da função: `<anônima>()`
- L110 — parâmetro: `publicId`
- L110 — retorno da função: `<anônima>()`
- L113 — retorno da função: `<anônima>()`
- L117 — retorno da função: `<anônima>()`
- L121 — retorno da função: `<anônima>()`

### [src/modules/duplicates/indexPoller.ts](../src/modules/duplicates/indexPoller.ts)

- L45 — variável: `DUPLICATE_INDEX_POLL_INTERVAL_MS`
- L46 — variável: `DUPLICATE_INDEX_OVERLAP_MS`
- L49 — variável: `intervalMs`
- L50 — variável: `overlapMs`
- L51 — retorno da função: `<anônima>()`
- L51 — variável: `now`
- L59 — variável: `enabled`
- L70 — variável: `runAt`
- L75 — variável: `documents`
- L77 — variável: `document`
- L86 — variável: `since`
- L87 — variável: `changes`
- L89 — variável: `change`
- L104 — retorno da função: `<anônima>()`
- L107 — variável: `error`
- L122 — retorno da função: `<anônima>()`

### [src/modules/duplicates/miniSearchIndex.ts](../src/modules/duplicates/miniSearchIndex.ts)

- L21 — variável: `INDEXED_FIELDS`
- L27 — variável: `MAINTENANCE_MIN_DIRT_COUNT`
- L28 — variável: `MAINTENANCE_MIN_DIRT_FACTOR`
- L29 — variável: `CONTENT_FIELDS`
- L30 — variável: `STORED_FIELDS`
- L32 — variável: `SEARCH_OPTIONS`
- L77 — variável: `categoryTerms`
- L80 — parâmetro: `[term, fields]`
- L80 — retorno da função: `<anônima>()`
- L81 — parâmetro: `field`
- L81 — retorno da função: `<anônima>()`
- L103 — variável: `cappedLimit`
- L110 — parâmetro: `result`
- L110 — retorno da função: `<anônima>()`
- L111 — variável: `publicId`
- L129 — variável: `indexedDocument`
- L151 — retorno da função: `<anônima>()`

### [src/modules/duplicates/normalize.ts](../src/modules/duplicates/normalize.ts)

- L10 — variável: `STOPWORDS`
- L33 — variável: `SYNONYM_GROUPS`
- L76 — parâmetro: `term`
- L76 — retorno da função: `<anônima>()`
- L92 — variável: `SYNONYM_MAP`
- L93 — variável: `group`
- L94 — variável: `canonical`
- L95 — variável: `variant`
- L96 — variável: `key`
- L102 — variável: `normalized`
- L105 — variável: `stemmed`
- L106 — variável: `canonical`

### [src/modules/duplicates/projection.ts](../src/modules/duplicates/projection.ts)

- L118 — variável: `isCompleted`
- L121 — variável: `fallback`
- L130 — variável: `redacted`
- L148 — variável: `fallback`
- L157 — variável: `redacted`
- L186 — variável: `suppressionReason`
- L187 — variável: `template`
- L188 — variável: `isPubliclyListable`
- L195 — variável: `now`
- L196 — variável: `publishedAt`
- L200 — variável: `suppressedAt`
- L245 — variável: `resolvedWindow`
- L248 — variável: `source`
- L253 — variável: `existing`
- L254 — variável: `row`

### [src/modules/duplicates/query.ts](../src/modules/duplicates/query.ts)

- L18 — variável: `DUPLICATE_QUERY_TERM_LIMIT`
- L31 — variável: `rawTerm`
- L32 — variável: `processed`
- L35 — variável: `candidates`
- L36 — parâmetro: `candidate`
- L36 — retorno da função: `<anônima>()`
- L38 — variável: `candidate`
- L54 — variável: `seen`
- L56 — variável: `field`

### [src/modules/duplicates/redact.ts](../src/modules/duplicates/redact.ts)

- L64 — parâmetro: `pattern`
- L64 — retorno da função: `<anônima>()`
- L92 — variável: `title`
- L93 — variável: `summary`
- L94 — parâmetro: `part`
- L94 — retorno da função: `<anônima>()`
- L121 — variável: `fallback`
- L133 — variável: `fallback`

### [src/modules/duplicates/similarityIndex.ts](../src/modules/duplicates/similarityIndex.ts)

- L15 — variável: `DUPLICATE_SEARCH_LIMIT`

### [src/modules/duplicates/template.ts](../src/modules/duplicates/template.ts)

- L12 — variável: `OPEN_REQUEST_PUBLIC_STATUS`
- L14 — variável: `OPEN_REQUEST_REDACTION_VERSION`
- L16 — variável: `OPEN_REQUEST_TEMPLATE_VERSION`
- L17 — variável: `COMPLETED_REQUEST_PUBLIC_STATUS`
- L19 — variável: `COMPLETED_REQUEST_REDACTION_VERSION`
- L21 — variável: `COMPLETED_REQUEST_TEMPLATE_VERSION`
- L28 — variável: `COMPLETED_TEMPLATE_COLUMNS`
- L43 — variável: `COMPLETED_TITLE_TEMPLATE`
- L49 — variável: `COMPLETED_SUMMARY_TEMPLATE`
- L70 — parâmetro: `part`
- L70 — retorno da função: `<anônima>()`
- L78 — variável: `dateOnly`
- L84 — variável: `[yearPart, monthPart]`
- L85 — variável: `year`
- L86 — variável: `month`
- L103 — variável: `period`
- L124 — variável: `period`
- L125 — variável: `values`

### [src/modules/exportPresets/exportPresets.controller.ts](../src/modules/exportPresets/exportPresets.controller.ts)

- L13 — variável: `actor`
- L14 — variável: `parsed`
- L18 — variável: `items`
- L23 — variável: `actor`
- L24 — variável: `parsed`
- L28 — variável: `preset`
- L38 — variável: `actor`
- L39 — variável: `parsed`

### [src/modules/exportPresets/exportPresets.repository.ts](../src/modules/exportPresets/exportPresets.repository.ts)

- L37 — variável: `rows`
- L56 — variável: `row`

### [src/modules/exportPresets/exportPresets.router.ts](../src/modules/exportPresets/exportPresets.router.ts)

- L10 — variável: `exportPresetsRoutes`

### [src/modules/exportPresets/exportPresets.schemas.ts](../src/modules/exportPresets/exportPresets.schemas.ts)

- L11 — variável: `exportResourceSchema`
- L14 — variável: `queueFieldKeys`
- L15 — variável: `auditFieldKeys`
- L19 — variável: `allowed`
- L20 — parâmetro: `field`
- L20 — retorno da função: `<anônima>()`
- L27 — variável: `schema`
- L34 — variável: `createPresetSchema`
- L46 — parâmetro: `ctx`
- L46 — parâmetro: `value`
- L46 — retorno da função: `<anônima>()`
- L55 — variável: `filterError`
- L67 — variável: `presetResourceQuerySchema`
- L73 — variável: `presetIdParamsSchema`

### [src/modules/exportPresets/exportPresets.service.ts](../src/modules/exportPresets/exportPresets.service.ts)

- L15 — variável: `requiredKey`
- L16 — parâmetro: `permission`
- L16 — retorno da função: `<anônima>()`
- L44 — parâmetro: `field`
- L52 — variável: `createdAt`
- L54 — variável: `updatedAt`
- L71 — variável: `rows`
- L83 — variável: `row`
- L90 — variável: `error`
- L91 — variável: `code`
- L101 — variável: `existing`
- L106 — variável: `deleted`
- L117 — variável: `row`

### [src/modules/internalNotes/internalNotes.controller.ts](../src/modules/internalNotes/internalNotes.controller.ts)

- L15 — variável: `parsed`
- L23 — variável: `actor`
- L24 — variável: `profileId`
- L25 — variável: `profileName`
- L34 — variável: `listInternalNotes`
- L35 — variável: `parsed`
- L40 — variável: `response`
- L49 — variável: `createInternalNote`
- L50 — variável: `parsed`
- L55 — variável: `response`
- L64 — variável: `markInternalNotesRead`
- L65 — variável: `parsed`

### [src/modules/internalNotes/internalNotes.repository.ts](../src/modules/internalNotes/internalNotes.repository.ts)

- L34 — variável: `MAPPING_RECORD_ACTIONS`
- L36 — variável: `NOTE_COLUMNS`
- L80 — variável: `query`
- L86 — parâmetro: `builder`
- L86 — retorno da função: `<anônima>()`
- L87 — parâmetro: `nested`
- L87 — retorno da função: `<anônima>()`
- L111 — variável: `query`
- L113 — parâmetro: `scope`
- L113 — retorno da função: `<anônima>()`
- L115 — parâmetro: `requestScope`
- L115 — retorno da função: `<anônima>()`
- L121 — parâmetro: `mappingScope`
- L121 — retorno da função: `<anônima>()`
- L134 — variável: `auditId`
- L135 — parâmetro: `builder`
- L135 — retorno da função: `<anônima>()`
- L136 — parâmetro: `nested`
- L136 — retorno da função: `<anônima>()`
- L170 — variável: `query`
- L178 — variável: `row`
- L185 — variável: `TRIAGE_HISTORY_COLUMNS`
- L232 — variável: `latestAudit`
- L241 — variável: `rows`
- L243 — retorno da função: `<anônima>()`
- L276 — parâmetro: `row`
- L276 — retorno da função: `<anônima>()`
- L276 — variável: `mappingIds`
- L277 — variável: `professionalIds`
- L278 — parâmetro: `id`
- L278 — parâmetro: `row`
- L278 — retorno da função: `<anônima>()`
- L281 — variável: `[participantRows, assigneeRows]`
- L308 — variável: `participantsByMapping`
- L309 — variável: `participant`
- L310 — variável: `list`
- L319 — parâmetro: `assignee`
- L319 — retorno da função: `<anônima>()`
- L319 — variável: `assigneeById`
- L321 — parâmetro: `row`
- L321 — retorno da função: `<anônima>()`
- L338 — parâmetro: `row`
- L338 — retorno da função: `<anônima>()`
- L346 — variável: `rows`
- L350 — parâmetro: `row`
- L350 — retorno da função: `<anônima>()`
- L367 — parâmetro: `row`
- L367 — retorno da função: `<anônima>()`
- L384 — variável: `rows`
- L394 — variável: `row`

### [src/modules/internalNotes/internalNotes.router.ts](../src/modules/internalNotes/internalNotes.router.ts)

- L10 — variável: `internalNotesRoutes`

### [src/modules/internalNotes/internalNotes.schema.ts](../src/modules/internalNotes/internalNotes.schema.ts)

- L3 — variável: `protocolParamsSchema`
- L7 — variável: `createInternalNoteSchema`
- L15 — variável: `markInternalNotesReadSchema`
- L22 — variável: `cursorPayloadSchema`
- L28 — parâmetro: `ctx`
- L28 — parâmetro: `cursor`
- L28 — retorno da função: `<anônima>()`
- L29 — variável: `pattern`
- L37 — variável: `listTimelineQuerySchema`
- L48 — parâmetro: `ctx`
- L48 — parâmetro: `raw`
- L61 — variável: `payload`

### [src/modules/internalNotes/internalNotes.service.ts](../src/modules/internalNotes/internalNotes.service.ts)

- L33 — variável: `EVENT_ID_PREFIX`
- L34 — variável: `NOTE_RANK`
- L35 — variável: `EVENT_RANK`
- L65 — variável: `request`
- L89 — variável: `payload`
- L127 — variável: `entries`
- L128 — variável: `page`
- L129 — variável: `oldest`
- L130 — variável: `nextCursor`
- L132 — parâmetro: `entry`
- L132 — retorno da função: `<anônima>()`
- L137 — variável: `parsed`
- L175 — variável: `statusName`
- L184 — variável: `numericId`
- L185 — variável: `statusName`
- L189 — variável: `userId`
- L190 — variável: `name`
- L194 — variável: `userId`
- L195 — variável: `name`
- L202 — variável: `name`
- L234 — variável: `date`
- L278 — parâmetro: `participant`
- L278 — retorno da função: `<anônima>()`
- L309 — variável: `userIds`
- L310 — variável: `professionalIds`
- L311 — variável: `statusIds`
- L313 — variável: `row`
- L315 — variável: `userId`
- L320 — variável: `statusId`
- L329 — variável: `[userNames, professionalNames, statusNames]`
- L335 — parâmetro: `row`
- L335 — retorno da função: `<anônima>()`
- L358 — variável: `requestId`
- L359 — variável: `cursor`
- L360 — variável: `pageLimit`
- L362 — variável: `readState`
- L364 — variável: `[noteRows, eventRows, unseenCount, triageRows, mappingRows]`
- L372 — variável: `events`
- L373 — variável: `notes`
- L374 — variável: `{ items, nextCursor }`
- L391 — variável: `requestId`
- L392 — variável: `internalNoteId`
- L397 — variável: `note`
- L411 — variável: `requestId`
- L412 — variável: `note`

### [src/modules/notifications/notifications.controller.ts](../src/modules/notifications/notifications.controller.ts)

- L16 — variável: `HEARTBEAT_INTERVAL_MS`
- L17 — variável: `SSE_RETRY_MS`
- L24 — variável: `userId`
- L34 — variável: `parsed`
- L40 — variável: `result`
- L45 — variável: `result`
- L50 — variável: `parsed`
- L56 — variável: `result`
- L61 — variável: `result`
- L66 — variável: `header`
- L67 — variável: `raw`
- L83 — variável: `userId`
- L95 — variável: `sentIds`
- L97 — variável: `writeNotification`
- L104 — variável: `deliver`
- L105 — variável: `items`
- L106 — variável: `item`
- L111 — variável: `isReplaying`
- L112 — variável: `isClosed`
- L115 — parâmetro: `payload`
- L115 — retorno da função: `<anônima>()`
- L115 — variável: `unsubscribe`
- L123 — retorno da função: `<anônima>()`
- L129 — retorno da função: `<anônima>()`
- L129 — variável: `heartbeat`
- L151 — variável: `lastEventId`
- L154 — variável: `missed`
- L155 — variável: `item`
- L162 — variável: `payload`
- L165 — variável: `error`

### [src/modules/notifications/notifications.repository.ts](../src/modules/notifications/notifications.repository.ts)

- L23 — variável: `insertedNotificationRowSchema`
- L41 — variável: `inserted`
- L43 — parâmetro: `row`
- L43 — retorno da função: `<anônima>()`
- L56 — variável: `parsed`
- L60 — parâmetro: `row`
- L60 — retorno da função: `<anônima>()`
- L78 — variável: `NOTIFICATION_COLUMNS`
- L96 — variável: `row`
- L112 — variável: `query`
- L125 — variável: `anchorCreatedAt`
- L168 — variável: `anchorCreatedAt`
- L187 — variável: `row`
- L205 — variável: `updated`
- L214 — variável: `row`
- L218 — variável: `existing`
- L242 — variável: `updated`
- L255 — variável: `updated`

### [src/modules/notifications/notifications.router.ts](../src/modules/notifications/notifications.router.ts)

- L11 — variável: `notificationsRoutes`

### [src/modules/notifications/notifications.schema.ts](../src/modules/notifications/notifications.schema.ts)

- L3 — variável: `notificationIdSchema`
- L5 — variável: `CURSOR_SEPARATOR`
- L7 — variável: `notificationCursorPayloadSchema`
- L14 — variável: `listNotificationsQuerySchema`
- L26 — parâmetro: `ctx`
- L26 — parâmetro: `raw`
- L34 — variável: `text`
- L35 — variável: `separatorIndex`
- L50 — variável: `payload`
- L61 — variável: `notificationIdParamSchema`

### [src/modules/notifications/notifications.service.ts](../src/modules/notifications/notifications.service.ts)

- L15 — variável: `CURSOR_SEPARATOR`
- L18 — variável: `payload`
- L19 — variável: `createdAt`
- L53 — variável: `rows`
- L59 — variável: `hasNextPage`
- L60 — variável: `pageRows`
- L61 — variável: `items`
- L62 — variável: `lastItem`
- L80 — variável: `row`
- L86 — variável: `readAt`
- L104 — variável: `rows`
- L112 — variável: `rows`

### [src/modules/pendingItems/pendingItems.controller.ts](../src/modules/pendingItems/pendingItems.controller.ts)

- L25 — variável: `p`
- L32 — variável: `protocol`
- L33 — variável: `parsed`
- L35 — variável: `result`
- L45 — variável: `protocol`
- L46 — variável: `result`
- L51 — variável: `protocol`
- L52 — variável: `pendingItemId`
- L55 — variável: `item`
- L66 — variável: `protocol`
- L67 — variável: `pendingItemId`
- L70 — variável: `file`
- L72 — variável: `result`
- L83 — variável: `protocol`
- L84 — variável: `parsed`
- L86 — variável: `result`
- L96 — variável: `protocol`
- L97 — variável: `body`
- L105 — variável: `parsed`

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

- L29 — variável: `pendingFieldValueSchema`
- L32 — variável: `dbBigIntStringSchema`
- L34 — parâmetro: `value`
- L34 — retorno da função: `<anônima>()`
- L36 — variável: `dbTimestampSchema`
- L39 — variável: `pendingItemRowSchema`
- L62 — variável: `pendingAttachmentRowSchema`
- L69 — parâmetro: `value`
- L69 — retorno da função: `<anônima>()`
- L75 — variável: `parsed`
- L98 — variável: `conn`
- L99 — variável: `row`
- L132 — variável: `conn`
- L133 — variável: `row`
- L162 — retorno da função: `currentPendingRows()`
- L169 — parâmetro: `query`
- L169 — retorno da função: `<anônima>()`
- L177 — retorno da função: `lockActiveRequest()`
- L178 — variável: `request`
- L180 — variável: `status`
- L196 — variável: `custodian`
- L226 — variável: `row`
- L239 — variável: `conn`
- L240 — variável: `row`
- L250 — variável: `conn`
- L251 — variável: `rows`
- L261 — variável: `conn`
- L262 — variável: `row`
- L273 — variável: `grouped`
- L276 — variável: `conn`
- L277 — variável: `rows`
- L282 — variável: `row`
- L283 — variável: `attachment`
- L284 — variável: `list`
- L296 — variável: `conn`
- L297 — variável: `row`
- L310 — variável: `conn`
- L311 — variável: `rows`
- L316 — parâmetro: `r`
- L316 — retorno da função: `<anônima>()`
- L316 — variável: `map`
- L317 — variável: `requested`
- L318 — variável: `responded`
- L319 — variável: `validated`
- L332 — variável: `conn`
- L334 — variável: `rows`
- L343 — variável: `byBatch`
- L344 — variável: `row`
- L345 — variável: `entry`
- L346 — variável: `count`
- L353 — variável: `candidates`
- L354 — parâmetro: `[, s]`
- L354 — retorno da função: `<anônima>()`
- L358 — variável: `requiresAttachment`
- L362 — parâmetro: `[batchId]`
- L362 — retorno da função: `<anônima>()`
- L366 — parâmetro: `r`
- L366 — retorno da função: `<anônima>()`
- L366 — variável: `requiresSet`
- L368 — variável: `attachmentCounts`
- L370 — variável: `counts`
- L380 — variável: `c`
- L383 — variável: `[batchId, summary]`
- L394 — variável: `conn`
- L395 — variável: `row`
- L401 — variável: `count`
- L403 — variável: `lastUnreadAt`
- L408 — variável: `row`
- L507 — variável: `conn`
- L508 — variável: `rows`
- L528 — variável: `current`
- L541 — parâmetro: `row`
- L541 — retorno da função: `<anônima>()`
- L541 — variável: `toInsert`
- L557 — variável: `pendingStatusId`
- L592 — variável: `rows`
- L630 — variável: `current`
- L631 — variável: `row`
- L632 — variável: `currentItem`
- L645 — variável: `auditId`
- L656 — variável: `requestedCount`
- L660 — variável: `requestedRemaining`
- L662 — variável: `requiresAttachment`
- L665 — variável: `attachmentSatisfied`
- L669 — variável: `nextStatusName`
- L676 — variável: `statusId`
- L690 — variável: `updated`
- L703 — variável: `attachmentId`
- L705 — parâmetro: `trx`
- L705 — retorno da função: `<anônima>()`
- L753 — variável: `current`
- L755 — variável: `currentBatch`
- L760 — parâmetro: `{ id }`
- L760 — retorno da função: `<anônima>()`
- L763 — variável: `currentStatuses`
- L764 — parâmetro: `{ pending_item_id, status }`
- L764 — retorno da função: `<anônima>()`
- L766 — parâmetro: `{ id }`
- L766 — retorno da função: `<anônima>()`
- L772 — variável: `hasReopen`
- L773 — variável: `appliedField`
- L775 — variável: `actionAuditIds`
- L776 — variável: `rememberFirstAudit`
- L780 — variável: `dec`
- L781 — variável: `currentStatus`
- L794 — variável: `validateAuditId`
- L820 — variável: `reopenAuditId`
- L841 — variável: `nextStatusName`
- L843 — variável: `statusId`
- L855 — variável: `rows`
- L858 — parâmetro: `d`
- L858 — retorno da função: `<anônima>()`
- L881 — variável: `col`
- L883 — variável: `v`
- L887 — variável: `requesterRow`
- L909 — variável: `col`
- L912 — variável: `category`
- L955 — variável: `col`
- L982 — variável: `entry`

### [src/modules/pendingItems/pendingItems.router.ts](../src/modules/pendingItems/pendingItems.router.ts)

- L20 — variável: `router`
- L22 — variável: `upload`
- L25 — parâmetro: `_req`
- L25 — parâmetro: `cb`
- L25 — parâmetro: `file`
- L25 — retorno da função: `<anônima>()`
- L36 — variável: `uploadSingle`
- L62 — parâmetro: `next`
- L62 — parâmetro: `req`
- L62 — parâmetro: `res`
- L62 — retorno da função: `<anônima>()`
- L63 — parâmetro: `err`
- L63 — retorno da função: `<anônima>()`
- L78 — variável: `publicVerifyRouter`

### [src/modules/pendingItems/pendingItems.schema.ts](../src/modules/pendingItems/pendingItems.schema.ts)

- L7 — variável: `createPendingItemsSchema`
- L21 — parâmetro: `ctx`
- L21 — parâmetro: `data`
- L21 — retorno da função: `<anônima>()`
- L22 — variável: `hasObservation`
- L24 — variável: `hasItems`
- L34 — variável: `verifySchema`
- L45 — variável: `pendingItemResponseBodySchema`
- L54 — variável: `reviewSchema`

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

- L45 — variável: `TERMINAL_STATUSES`
- L57 — variável: `request`
- L77 — variável: `{ result, notifications }`
- L103 — parâmetro: `userId`
- L103 — retorno da função: `<anônima>()`
- L111 — variável: `assigneeUserId`
- L129 — parâmetro: `row`
- L129 — retorno da função: `<anônima>()`
- L129 — variável: `bases`
- L130 — variável: `base`
- L134 — parâmetro: `b`
- L134 — retorno da função: `<anônima>()`
- L134 — variável: `attachmentsByItem`
- L137 — variável: `base`
- L138 — variável: `atts`
- L139 — parâmetro: `attachment`
- L139 — retorno da função: `<anônima>()`
- L139 — variável: `attachments`
- L149 — variável: `currentValue`
- L152 — variável: `parsed`
- L161 — variável: `corrected`
- L164 — variável: `parsed`
- L184 — variável: `request`
- L200 — variável: `observation`
- L201 — variável: `items`
- L202 — variável: `hasObservation`
- L203 — variável: `hasItems`
- L213 — variável: `raw`
- L219 — variável: `item`
- L220 — variável: `fieldKey`
- L242 — variável: `batchId`
- L243 — variável: `requestAttachment`
- L260 — variável: `item`
- L261 — variável: `fieldKey`
- L262 — variável: `snapshot`
- L279 — parâmetro: `trx`
- L279 — retorno da função: `<anônima>()`
- L279 — variável: `createdRows`
- L280 — variável: `{ rows: insertedRows, auditId }`
- L291 — variável: `notifications`
- L300 — variável: `mapped`
- L320 — variável: `request`
- L323 — variável: `actor`
- L328 — variável: `canReadAssigned`
- L333 — variável: `canRespondOwn`
- L363 — variável: `request`
- L366 — variável: `actor`
- L388 — variável: `request`
- L389 — variável: `rows`
- L390 — variável: `items`
- L399 — parâmetro: `row`
- L399 — retorno da função: `<anônima>()`
- L399 — variável: `openRow`
- L400 — variável: `targetRow`
- L401 — variável: `batchId`
- L402 — variável: `requestAttachment`
- L404 — parâmetro: `row`
- L404 — retorno da função: `<anônima>()`
- L416 — variável: `{ request, actorEmail }`
- L422 — variável: `row`
- L430 — variável: `type`
- L448 — variável: `response`
- L461 — parâmetro: `trx`
- L461 — retorno da função: `<anônima>()`
- L461 — variável: `updated`
- L462 — variável: `result`
- L472 — parâmetro: `facts`
- L472 — retorno da função: `<anônima>()`
- L480 — variável: `actorUserId`
- L481 — variável: `audience`
- L487 — variável: `committedNotifications`
- L501 — variável: `list`
- L520 — variável: `{ request }`
- L526 — variável: `row`
- L542 — variável: `[saved]`
- L553 — variável: `err`
- L595 — variável: `date`
- L617 — variável: `nullableComplement`
- L647 — variável: `request`
- L657 — variável: `batchId`
- L658 — variável: `batchRows`
- L661 — parâmetro: `row`
- L661 — retorno da função: `<anônima>()`
- L661 — variável: `byId`
- L663 — variável: `decision`
- L664 — variável: `row`
- L666 — variável: `status`
- L678 — parâmetro: `decision`
- L678 — retorno da função: `<anônima>()`
- L682 — variável: `row`
- L684 — variável: `fieldKey`
- L693 — parâmetro: `trx`
- L693 — retorno da função: `<anônima>()`
- L693 — variável: `decidedRows`
- L694 — variável: `{ rows: reviewedRows, actionAuditIds }`
- L704 — parâmetro: `facts`
- L704 — retorno da função: `<anônima>()`
- L708 — variável: `notifications`
- L711 — parâmetro: `[action, auditId]`
- L711 — retorno da função: `<anônima>()`
- L717 — variável: `mapped`
- L727 — variável: `mode`
- L732 — variável: `found`

### [src/modules/portalConfig/exportLogo.ts](../src/modules/portalConfig/exportLogo.ts)

- L17 — variável: `FALLBACK_LOGO_PATH`
- L18 — variável: `UPLOAD_ROOT`
- L19 — variável: `LOGO_RENDER_WIDTH`
- L33 — variável: `info`
- L39 — variável: `svg`
- L40 — variável: `rendered`
- L41 — variável: `png`
- L49 — variável: `ext`
- L51 — variável: `buffer`
- L65 — variável: `clean`
- L69 — variável: `relative`
- L70 — variável: `absolute`
- L76 — variável: `assetsRoot`
- L77 — variável: `absolute`
- L87 — variável: `key`
- L90 — variável: `png`
- L103 — variável: `settings`
- L109 — variável: `url`
- L110 — variável: `filePath`
- L113 — variável: `png`

### [src/modules/portalConfig/portalConfig.cache.ts](../src/modules/portalConfig/portalConfig.cache.ts)

- L7 — variável: `PORTAL_MODE_KEY`
- L8 — variável: `PORTAL_CONFIG_KEY`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L29 — variável: `id`
- L40 — variável: `getSections`
- L45 — variável: `response`
- L66 — variável: `getConfig`
- L67 — variável: `response`
- L75 — variável: `updateAccess`
- L76 — variável: `parsed`
- L81 — variável: `response`
- L85 — variável: `updateDashboardInactivityThreshold`
- L89 — variável: `parsed`
- L94 — variável: `response`
- L105 — variável: `updateIdentity`
- L106 — variável: `parsed`
- L111 — variável: `response`
- L119 — variável: `updateTheme`
- L120 — variável: `parsed`
- L125 — variável: `response`
- L133 — variável: `updateAssets`
- L138 — variável: `rawAssets`
- L139 — variável: `filesMap`
- L140 — parâmetro: `list`
- L140 — retorno da função: `<anônima>()`
- L140 — variável: `hasBinary`
- L153 — variável: `validated`
- L161 — variável: `files`
- L169 — variável: `[fieldName, fileArray]`
- L171 — variável: `file`
- L177 — variável: `targetDir`
- L179 — variável: `saved`
- L180 — parâmetro: `[, file]`
- L180 — retorno da função: `<anônima>()`
- L182 — parâmetro: `[fieldName]`
- L182 — retorno da função: `<anônima>()`
- L186 — parâmetro: `attachment`
- L186 — parâmetro: `index`
- L186 — retorno da função: `<anônima>()`
- L187 — variável: `fieldName`
- L197 — variável: `response`
- L199 — variável: `err`
- L212 — variável: `updateCategories`
- L213 — variável: `parsed`
- L218 — variável: `response`
- L226 — variável: `updateStatuses`
- L227 — variável: `parsed`
- L232 — variável: `response`
- L240 — variável: `updatePrioritizationWeights`
- L244 — variável: `parsed`
- L249 — variável: `response`
- L260 — variável: `getDuplicateDetection`
- L261 — variável: `response`
- L269 — variável: `updateDuplicateDetection`
- L270 — variável: `parsed`
- L275 — variável: `response`

### [src/modules/portalConfig/portalConfig.mappers.ts](../src/modules/portalConfig/portalConfig.mappers.ts)

- L27 — variável: `TONES`
- L121 — variável: `palette`
- L122 — variável: `tokens`
- L123 — variável: `token`
- L130 — variável: `tone`
- L131 — variável: `{ color, background, backgroundLocked }`
- L151 — variável: `read`
- L155 — variável: `readGradient`
- L159 — variável: `readAngle`
- L163 — variável: `readStatus`
- L167 — variável: `{ color, background, backgroundLocked }`
- L181 — variável: `buildPalette`
- L182 — parâmetro: `token`
- L182 — retorno da função: `<anônima>()`
- L182 — variável: `tokenEntries`

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

- L23 — variável: `source`
- L24 — variável: `row`
- L47 — variável: `source`
- L55 — variável: `source`
- L61 — variável: `source`
- L74 — variável: `source`
- L142 — variável: `now`
- L160 — variável: `now`
- L188 — variável: `category`
- L208 — parâmetro: `c`
- L208 — retorno da função: `<anônima>()`
- L208 — variável: `keepIds`
- L231 — parâmetro: `index`
- L231 — parâmetro: `status`
- L231 — retorno da função: `<anônima>()`
- L231 — variável: `orderById`
- L233 — variável: `status`
- L234 — variável: `orderNumber`
- L235 — variável: `triageMode`
- L236 — variável: `mappingMode`
- L237 — variável: `isTerminal`
- L238 — variável: `row`
- L260 — parâmetro: `status`
- L260 — retorno da função: `<anônima>()`
- L260 — variável: `keepIds`
- L262 — variável: `omitted`
- L267 — variável: `nextOrder`
- L268 — variável: `row`
- L297 — variável: `[contractKey, weight]`
- L298 — variável: `criterionId`
- L311 — variável: `now`

### [src/modules/portalConfig/portalConfig.router.ts](../src/modules/portalConfig/portalConfig.router.ts)

- L24 — variável: `portalConfigRoutes`

### [src/modules/portalConfig/portalConfig.schema.ts](../src/modules/portalConfig/portalConfig.schema.ts)

- L23 — variável: `hexColorSchema`
- L27 — variável: `ThemeGradientSchema`
- L40 — variável: `StatusToneSchema`
- L48 — variável: `statusTonesShape`
- L49 — parâmetro: `tone`
- L49 — retorno da função: `<anônima>()`
- L52 — variável: `tokenShape`
- L53 — parâmetro: `key`
- L53 — retorno da função: `<anônima>()`
- L56 — variável: `ThemePaletteSchema`
- L64 — variável: `updateThemeSchema`
- L75 — variável: `updateAccessSchema`
- L83 — variável: `updateIdentitySchema`
- L100 — parâmetro: `identity`
- L100 — retorno da função: `<anônima>()`
- L107 — variável: `portalCategorySchema`
- L119 — variável: `updateCategoriesSchema`
- L125 — parâmetro: `categories`
- L125 — parâmetro: `ctx`
- L125 — retorno da função: `<anônima>()`
- L126 — variável: `seen`
- L127 — parâmetro: `category`
- L127 — parâmetro: `index`
- L127 — retorno da função: `<anônima>()`
- L128 — variável: `key`
- L138 — parâmetro: `category`
- L138 — retorno da função: `<anônima>()`
- L149 — variável: `StatusModeSchema`
- L153 — variável: `portalStatusSchema`
- L175 — parâmetro: `ctx`
- L175 — parâmetro: `status`
- L175 — retorno da função: `<anônima>()`
- L185 — variável: `updateStatusesSchema`
- L191 — parâmetro: `ctx`
- L191 — parâmetro: `statuses`
- L191 — retorno da função: `<anônima>()`
- L192 — variável: `seenNames`
- L193 — parâmetro: `index`
- L193 — parâmetro: `status`
- L193 — retorno da função: `<anônima>()`
- L194 — variável: `nameKey`
- L222 — parâmetro: `status`
- L222 — retorno da função: `<anônima>()`
- L238 — variável: `prioritizationWeightSchema`
- L244 — variável: `updatePrioritizationWeightsSchema`
- L252 — parâmetro: `ctx`
- L252 — parâmetro: `{ prioritizationWeights }`
- L252 — retorno da função: `<anônima>()`
- L253 — variável: `missing`
- L254 — parâmetro: `criterion`
- L254 — retorno da função: `<anônima>()`
- L265 — variável: `updateDashboardInactivityThresholdSchema`
- L281 — variável: `assetUrlSchema`
- L287 — parâmetro: `url`
- L287 — retorno da função: `<anônima>()`
- L291 — variável: `portalAssetsPatchSchema`
- L305 — parâmetro: `assets`
- L305 — retorno da função: `<anônima>()`
- L310 — variável: `updateDuplicateDetectionSchema`

### [src/modules/portalConfig/portalConfig.service.ts](../src/modules/portalConfig/portalConfig.service.ts)

- L46 — retorno da função: `assetsFromRow()`
- L101 — parâmetro: `row`
- L101 — retorno da função: `<anônima>()`
- L101 — variável: `previousById`
- L102 — variável: `incomingIds`
- L103 — variável: `affected`
- L105 — variável: `after`
- L106 — variável: `before`
- L109 — variável: `before`
- L128 — parâmetro: `permission`
- L128 — retorno da função: `<anônima>()`
- L128 — variável: `readableKeys`
- L129 — variável: `config`
- L169 — variável: `[settings, themeRow, categories, statuses, criteria]`
- L177 — variável: `theme`
- L188 — parâmetro: `c`
- L188 — retorno da função: `<anônima>()`
- L189 — variável: `key`
- L205 — variável: `result`
- L218 — parâmetro: `trx`
- L218 — retorno da função: `<anônima>()`
- L221 — variável: `settings`
- L222 — variável: `previous`
- L243 — parâmetro: `trx`
- L243 — retorno da função: `<anônima>()`
- L246 — variável: `settings`
- L247 — variável: `previous`
- L272 — parâmetro: `trx`
- L272 — retorno da função: `<anônima>()`
- L275 — variável: `settings`
- L276 — variável: `previous`
- L283 — variável: `updated`
- L284 — variável: `newValue`
- L310 — parâmetro: `trx`
- L310 — retorno da função: `<anônima>()`
- L314 — variável: `themeRow`
- L315 — variável: `previousTheme`
- L316 — variável: `columns`
- L341 — parâmetro: `trx`
- L341 — retorno da função: `<anônima>()`
- L344 — variável: `settings`
- L345 — variável: `previous`
- L349 — variável: `updated`
- L350 — variável: `newValue`
- L373 — parâmetro: `trx`
- L373 — retorno da função: `<anônima>()`
- L376 — variável: `prevRows`
- L377 — variável: `previous`
- L383 — variável: `affectedIds`
- L386 — parâmetro: `row`
- L386 — retorno da função: `<anônima>()`
- L387 — parâmetro: `category`
- L387 — retorno da função: `<anônima>()`
- L388 — parâmetro: `after`
- L388 — parâmetro: `before`
- L388 — retorno da função: `<anônima>()`
- L393 — variável: `updatedRows`
- L394 — variável: `newValue`
- L417 — parâmetro: `trx`
- L417 — retorno da função: `<anônima>()`
- L420 — variável: `prevRows`
- L421 — variável: `previous`
- L422 — parâmetro: `st`
- L422 — retorno da função: `<anônima>()`
- L422 — variável: `prevById`
- L423 — parâmetro: `s`
- L423 — retorno da função: `<anônima>()`
- L423 — variável: `incomingById`
- L425 — variável: `coreId`
- L426 — variável: `existing`
- L435 — variável: `incoming`
- L499 — variável: `affectedStatusIds`
- L502 — parâmetro: `row`
- L502 — retorno da função: `<anônima>()`
- L503 — parâmetro: `status`
- L503 — retorno da função: `<anônima>()`
- L504 — parâmetro: `after`
- L504 — parâmetro: `before`
- L504 — retorno da função: `<anônima>()`
- L512 — variável: `updatedRows`
- L513 — variável: `newValue`
- L536 — parâmetro: `trx`
- L536 — retorno da função: `<anônima>()`
- L539 — variável: `prevRows`
- L540 — variável: `previous`
- L541 — parâmetro: `c`
- L541 — retorno da função: `<anônima>()`
- L542 — variável: `key`
- L573 — variável: `settings`
- L589 — parâmetro: `trx`
- L589 — retorno da função: `<anônima>()`
- L592 — variável: `current`
- L601 — variável: `updated`

### [src/modules/prioritization/prioritization.controller.ts](../src/modules/prioritization/prioritization.controller.ts)

- L10 — variável: `protocolParamsSchema`
- L14 — variável: `listCriteria`
- L15 — variável: `response`
- L20 — variável: `evaluateScore`
- L21 — variável: `parsedParams`
- L26 — variável: `parsed`
- L32 — variável: `response`
- L42 — variável: `suggestPriority`
- L43 — variável: `parsedParams`
- L48 — variável: `parsed`
- L54 — variável: `response`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L57 — variável: `row`
- L117 — variável: `scoreRounded`
- L136 — variável: `row`
- L151 — variável: `data`
- L161 — variável: `rows`
- L167 — variável: `row`

### [src/modules/prioritization/prioritization.router.ts](../src/modules/prioritization/prioritization.router.ts)

- L9 — variável: `prioritizationRoutes`

### [src/modules/prioritization/prioritization.rules.ts](../src/modules/prioritization/prioritization.rules.ts)

- L19 — variável: `RULES_VERSION`
- L26 — variável: `MIN_NOTE`
- L27 — variável: `MAX_NOTE`
- L28 — variável: `MS_PER_DAY`
- L70 — variável: `score`
- L83 — variável: `{ max, score }`
- L113 — variável: `match`
- L116 — variável: `raw`
- L127 — variável: `parsed`
- L140 — variável: `match`
- L143 — variável: `year`
- L144 — variável: `month`
- L145 — variável: `day`
- L146 — variável: `utc`
- L165 — variável: `deadline`
- L166 — variável: `current`
- L169 — variável: `days`
- L196 — variável: `volume`
- L241 — variável: `text`
- L242 — variável: `totalMinutes`
- L243 — variável: `matched`
- L246 — variável: `unitRegex`
- L247 — variável: `match`
- L249 — variável: `amountGroup`
- L250 — variável: `unitGroup`
- L252 — variável: `amount`
- L253 — variável: `unit`
- L260 — variável: `amount`
- L273 — variável: `minutes`
- L339 — variável: `text`
- L341 — variável: `distinct`
- L342 — variável: `group`
- L352 — variável: `DOT_ABBREVIATIONS`
- L361 — variável: `previous`
- L362 — variável: `next`
- L368 — variável: `word`
- L377 — variável: `current`
- L378 — variável: `index`
- L379 — variável: `char`
- L393 — variável: `text`
- L395 — variável: `items`
- L396 — parâmetro: `item`
- L396 — retorno da função: `<anônima>()`
- L397 — parâmetro: `item`
- L397 — retorno da função: `<anônima>()`
- L406 — variável: `text`
- L408 — variável: `count`
- L443 — variável: `text`
- L445 — variável: `scores`
- L447 — parâmetro: `token`
- L447 — retorno da função: `<anônima>()`
- L448 — parâmetro: `score`
- L475 — parâmetro: `signals`
- L475 — retorno da função: `<anônima>()`
- L480 — parâmetro: `signals`
- L480 — retorno da função: `<anônima>()`
- L487 — parâmetro: `signals`
- L487 — retorno da função: `<anônima>()`
- L492 — parâmetro: `signals`
- L492 — retorno da função: `<anônima>()`
- L499 — parâmetro: `signals`
- L499 — parâmetro: `today`
- L499 — retorno da função: `<anônima>()`
- L504 — parâmetro: `signals`
- L504 — retorno da função: `<anônima>()`
- L511 — parâmetro: `signals`
- L511 — retorno da função: `<anônima>()`
- L516 — parâmetro: `signals`
- L516 — retorno da função: `<anônima>()`
- L523 — parâmetro: `signals`
- L523 — retorno da função: `<anônima>()`
- L528 — parâmetro: `signals`
- L528 — retorno da função: `<anônima>()`
- L535 — parâmetro: `signals`
- L535 — retorno da função: `<anônima>()`
- L540 — parâmetro: `signals`
- L540 — retorno da função: `<anônima>()`
- L547 — parâmetro: `signals`
- L547 — parâmetro: `today`
- L547 — retorno da função: `<anônima>()`
- L552 — parâmetro: `signals`
- L552 — retorno da função: `<anônima>()`
- L559 — parâmetro: `signals`
- L559 — retorno da função: `<anônima>()`
- L564 — parâmetro: `signals`
- L564 — retorno da função: `<anônima>()`
- L571 — parâmetro: `signals`
- L571 — retorno da função: `<anônima>()`
- L576 — parâmetro: `signals`
- L576 — retorno da função: `<anônima>()`
- L583 — parâmetro: `signals`
- L583 — retorno da função: `<anônima>()`
- L588 — parâmetro: `signals`
- L588 — retorno da função: `<anônima>()`
- L593 — parâmetro: `signals`
- L593 — retorno da função: `<anônima>()`
- L605 — parâmetro: `[criterio, regras]`
- L605 — retorno da função: `<anônima>()`
- L605 — variável: `partes`
- L606 — parâmetro: `{ field, weight }`
- L606 — retorno da função: `<anônima>()`
- L606 — variável: `sinais`
- L613 — variável: `JUSTIFICATION`
- L624 — variável: `clamped`
- L635 — parâmetro: `source`
- L635 — retorno da função: `<anônima>()`
- L635 — variável: `available`
- L641 — parâmetro: `source`
- L641 — parâmetro: `total`
- L641 — retorno da função: `<anônima>()`
- L641 — variável: `weighted`
- L642 — parâmetro: `source`
- L642 — parâmetro: `total`
- L642 — retorno da função: `<anônima>()`
- L642 — variável: `weights`
- L664 — parâmetro: `criterion`
- L664 — retorno da função: `<anônima>()`
- L665 — parâmetro: `[id]`
- L665 — retorno da função: `<anônima>()`
- L665 — variável: `entry`
- L666 — variável: `rules`
- L672 — parâmetro: `rule`
- L672 — retorno da função: `<anônima>()`
- L673 — variável: `conversion`
- L681 — variável: `combined`

### [src/modules/prioritization/prioritization.schema.ts](../src/modules/prioritization/prioritization.schema.ts)

- L6 — variável: `noteSchema`
- L13 — variável: `criterionKeySchema`
- L25 — variável: `evaluateScoreSchema`
- L26 — parâmetro: `notes`
- L26 — retorno da função: `<anônima>()`
- L40 — variável: `suggestPrioritySchema`

### [src/modules/prioritization/prioritization.service.ts](../src/modules/prioritization/prioritization.service.ts)

- L31 — variável: `rows`
- L32 — parâmetro: `row`
- L32 — retorno da função: `<anônima>()`
- L54 — variável: `can`
- L85 — variável: `observed`
- L100 — variável: `criteria`
- L104 — variável: `score`
- L105 — variável: `classification`
- L113 — parâmetro: `trx`
- L113 — retorno da função: `<anônima>()`
- L113 — variável: `evaluation`
- L115 — variável: `current`
- L133 — variável: `previous`
- L142 — variável: `row`
- L173 — variável: `MAX_PRIORITIZATION_SCORE`
- L188 — variável: `observed`
- L203 — variável: `criteria`
- L205 — parâmetro: `criterion`
- L205 — retorno da função: `<anônima>()`
- L205 — variável: `missingRule`
- L213 — variável: `today`
- L225 — variável: `suggestion`
- L226 — variável: `score`
- L227 — variável: `classification`
- L256 — parâmetro: `row`
- L256 — retorno da função: `<anônima>()`
- L256 — variável: `validIds`
- L258 — parâmetro: `row`
- L258 — retorno da função: `<anônima>()`
- L258 — variável: `missing`
- L260 — parâmetro: `row`
- L260 — retorno da função: `<anônima>()`
- L260 — variável: `list`
- L264 — parâmetro: `key`
- L264 — retorno da função: `<anônima>()`
- L264 — variável: `unknown`
- L272 — variável: `shown`
- L278 — variável: `somaPonderada`
- L279 — parâmetro: `acc`
- L279 — parâmetro: `row`
- L279 — retorno da função: `<anônima>()`
- L282 — parâmetro: `acc`
- L282 — parâmetro: `row`
- L282 — retorno da função: `<anônima>()`
- L282 — variável: `somaPesos`
- L293 — variável: `range`

### [src/modules/profiles/profiles.composition.ts](../src/modules/profiles/profiles.composition.ts)

- L25 — variável: `ASSIGNABILITY_STAGES`
- L31 — variável: `STAGE_FLAG_FIELD`
- L37 — variável: `STAGE_LABEL`
- L51 — parâmetro: `entry`
- L51 — retorno da função: `<anônima>()`
- L79 — parâmetro: `grant`
- L79 — retorno da função: `<anônima>()`
- L105 — variável: `seen`
- L107 — variável: `grant`
- L108 — variável: `entry`
- L140 — variável: `grant`
- L141 — variável: `entry`
- L143 — variável: `dependency`
- L160 — parâmetro: `permission`
- L160 — retorno da função: `<anônima>()`
- L160 — variável: `keys`
- L162 — variável: `stage`
- L163 — variável: `flagOn`
- L169 — parâmetro: `key`
- L169 — retorno da função: `<anônima>()`
- L169 — variável: `missing`
- L187 — parâmetro: `permission`
- L187 — retorno da função: `<anônima>()`
- L187 — variável: `hasAssigned`
- L217 — parâmetro: `permission`
- L217 — retorno da função: `<anônima>()`
- L217 — variável: `sourceKeys`
- L218 — parâmetro: `permission`
- L218 — retorno da função: `<anônima>()`
- L218 — variável: `targetKeys`
- L221 — variável: `stage`
- L222 — variável: `predicate`
- L223 — parâmetro: `key`
- L223 — retorno da função: `<anônima>()`
- L223 — variável: `hadCompletePredicate`
- L224 — parâmetro: `key`
- L224 — retorno da função: `<anônima>()`
- L224 — variável: `missingKeys`
- L227 — variável: `flagField`
- L249 — variável: `actorCustodyByKey`
- L250 — parâmetro: `permission`
- L250 — retorno da função: `<anônima>()`
- L253 — variável: `grant`
- L254 — variável: `actorCustody`

### [src/modules/profiles/profiles.controller.ts](../src/modules/profiles/profiles.controller.ts)

- L17 — variável: `parsed`
- L32 — variável: `actor`
- L37 — variável: `listProfiles`
- L41 — variável: `getKeyCatalog`
- L45 — variável: `getProfile`
- L49 — variável: `createProfile`
- L50 — variável: `parsed`
- L53 — variável: `{ message, fields }`
- L57 — variável: `created`
- L62 — variável: `updateProfile`
- L63 — variável: `parsed`
- L66 — variável: `{ message, fields }`
- L70 — variável: `updated`
- L80 — variável: `changeProfileStatus`
- L81 — variável: `parsed`
- L84 — variável: `{ message, fields }`
- L88 — variável: `updated`
- L98 — variável: `duplicateProfile`
- L99 — variável: `parsed`
- L102 — variável: `{ message, fields }`
- L106 — variável: `created`

### [src/modules/profiles/profiles.repository.ts](../src/modules/profiles/profiles.repository.ts)

- L17 — variável: `PROFILE_COLUMNS`
- L34 — parâmetro: `row`
- L34 — retorno da função: `<anônima>()`
- L39 — variável: `rows`
- L42 — parâmetro: `column`
- L42 — retorno da função: `<anônima>()`
- L50 — variável: `rows`
- L54 — parâmetro: `column`
- L54 — retorno da função: `<anônima>()`
- L78 — variável: `query`
- L84 — parâmetro: `column`
- L84 — retorno da função: `<anônima>()`
- L89 — variável: `row`
- L107 — variável: `inserted`
- L116 — variável: `row`
- L155 — variável: `updated`
- L175 — parâmetro: `permission`
- L175 — retorno da função: `<anônima>()`
- L223 — variável: `assignedColumn`
- L225 — variável: `rows`
- L234 — parâmetro: `row`
- L234 — retorno da função: `<anônima>()`

### [src/modules/profiles/profiles.router.ts](../src/modules/profiles/profiles.router.ts)

- L14 — variável: `profilesRoutes`

### [src/modules/profiles/profiles.schema.ts](../src/modules/profiles/profiles.schema.ts)

- L6 — variável: `profileNameSchema`
- L9 — variável: `profileDescriptionSchema`
- L12 — variável: `profilePermissionSchema`
- L18 — variável: `profileIdParamSchema`
- L22 — variável: `profilePermissionsSchema`
- L26 — variável: `createProfileSchema`
- L34 — variável: `updateProfileSchema`
- L42 — parâmetro: `ctx`
- L42 — parâmetro: `value`
- L42 — retorno da função: `<anônima>()`
- L43 — variável: `hasField`
- L59 — variável: `changeProfileStatusSchema`
- L63 — variável: `duplicateProfileSchema`

### [src/modules/profiles/profiles.service.ts](../src/modules/profiles/profiles.service.ts)

- L42 — variável: `id`
- L57 — variável: `PROFILE_NAME_CONSTRAINTS`
- L65 — parâmetro: `conflictMessage`
- L69 — variável: `error`
- L70 — variável: `hasNameConflict`
- L114 — variável: `existing`
- L138 — variável: `loss`
- L157 — variável: `loss`
- L162 — variável: `protocols`
- L177 — variável: `rows`
- L178 — parâmetro: `row`
- L178 — retorno da função: `<anônima>()`
- L178 — variável: `grants`
- L179 — variável: `grantsByProfile`
- L181 — variável: `grant`
- L182 — variável: `list`
- L187 — parâmetro: `row`
- L187 — retorno da função: `<anônima>()`
- L194 — variável: `id`
- L195 — variável: `row`
- L207 — parâmetro: `entry`
- L207 — retorno da função: `<anônima>()`
- L226 — variável: `permissions`
- L227 — variável: `flags`
- L237 — retorno da função: `<anônima>()`
- L237 — variável: `created`
- L238 — parâmetro: `trx`
- L238 — retorno da função: `<anônima>()`
- L239 — variável: `row`
- L269 — variável: `id`
- L270 — variável: `current`
- L276 — variável: `currentPermissions`
- L287 — variável: `nextPermissions`
- L291 — variável: `nextFlags`
- L298 — parâmetro: `permission`
- L298 — retorno da função: `<anônima>()`
- L319 — variável: `currentState`
- L320 — variável: `nextState`
- L339 — retorno da função: `<anônima>()`
- L340 — parâmetro: `trx`
- L340 — retorno da função: `<anônima>()`
- L385 — variável: `id`
- L386 — variável: `current`
- L413 — variável: `currentPermissions`
- L416 — retorno da função: `<anônima>()`
- L417 — parâmetro: `trx`
- L417 — retorno da função: `<anônima>()`
- L453 — variável: `id`
- L454 — variável: `source`
- L460 — variável: `sourcePermissions`
- L461 — variável: `flags`
- L471 — variável: `description`
- L473 — retorno da função: `<anônima>()`
- L473 — variável: `created`
- L474 — parâmetro: `trx`
- L474 — retorno da função: `<anônima>()`
- L475 — variável: `row`

### [src/modules/queue/mapping.controller.ts](../src/modules/queue/mapping.controller.ts)

- L27 — variável: `protocol`
- L36 — variável: `getMappingController`
- L37 — variável: `protocol`
- L44 — variável: `putMappingController`
- L45 — variável: `protocol`
- L49 — variável: `actor`
- L56 — variável: `parsed`
- L58 — variável: `{ message, fields }`
- L62 — variável: `response`
- L69 — variável: `appointmentId`
- L70 — variável: `parsed`
- L85 — variável: `listMappingAppointmentsController`
- L89 — variável: `protocol`
- L96 — variável: `createMappingAppointmentController`
- L100 — variável: `protocol`
- L101 — variável: `actor`
- L105 — variável: `parsed`
- L107 — variável: `{ message, fields }`
- L116 — variável: `confirmMappingAppointmentController`
- L120 — variável: `protocol`
- L121 — variável: `appointmentId`
- L122 — variável: `actor`
- L129 — variável: `cancelMappingAppointmentController`
- L133 — variável: `protocol`
- L134 — variável: `appointmentId`
- L135 — variável: `actor`
- L139 — variável: `parsed`
- L141 — variável: `{ message, fields }`
- L152 — variável: `rescheduleMappingAppointmentController`
- L156 — variável: `protocol`
- L157 — variável: `appointmentId`
- L158 — variável: `actor`
- L162 — variável: `parsed`
- L164 — variável: `{ message, fields }`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L119 — variável: `findMappingRequestContext`
- L123 — variável: `row`
- L159 — variável: `findMappingScheduledAssigneeUserId`
- L163 — variável: `row`
- L204 — variável: `resolveMappingTarget`
- L215 — retorno da função: `<anônima>()`
- L237 — variável: `findMappingAssigneeCandidate`
- L245 — variável: `row`
- L264 — retorno da função: `currentMappingRows()`
- L271 — parâmetro: `query`
- L271 — retorno da função: `<anônima>()`
- L291 — variável: `findCurrentMapping`
- L295 — variável: `row`
- L304 — variável: `findLatestOpenMapping`
- L308 — variável: `row`
- L318 — variável: `findMappingById`
- L323 — variável: `row`
- L334 — variável: `findLatestActiveAppointment`
- L339 — variável: `query`
- L348 — variável: `row`
- L353 — variável: `findAppointmentById`
- L359 — variável: `query`
- L375 — variável: `listAppointments`
- L386 — variável: `listAppointmentHistory`
- L419 — variável: `findMappingParticipants`
- L439 — variável: `findMappingParticipantsByMappingIds`
- L443 — variável: `result`
- L448 — variável: `rows`
- L460 — variável: `row`
- L461 — variável: `list`
- L473 — variável: `findMappingAssigneesByProfessionalIds`
- L477 — variável: `uniqueIds`
- L482 — variável: `rows`
- L498 — parâmetro: `row`
- L498 — retorno da função: `<anônima>()`
- L507 — variável: `resolveParticipantUsers`
- L515 — variável: `rows`
- L526 — parâmetro: `id`
- L526 — retorno da função: `<anônima>()`
- L526 — variável: `invalid`
- L527 — parâmetro: `r`
- L527 — retorno da função: `<anônima>()`
- L527 — variável: `row`
- L536 — parâmetro: `row`
- L536 — retorno da função: `<anônima>()`
- L543 — variável: `insertMapping`
- L557 — variável: `[row]`
- L587 — variável: `updateMapping`
- L624 — variável: `updateRequestMappingMeeting`
- L645 — variável: `clearRequestMappingAssignee`
- L658 — variável: `replaceMappingParticipants`
- L670 — parâmetro: `participant`
- L670 — retorno da função: `<anônima>()`
- L695 — variável: `updateMappingAppointment`
- L722 — variável: `insertMappingAppointmentEvent`

### [src/modules/queue/mapping.schemas.ts](../src/modules/queue/mapping.schemas.ts)

- L30 — variável: `participantIdSchema`
- L40 — parâmetro: `value`
- L40 — retorno da função: `<anônima>()`
- L43 — parâmetro: `value`
- L43 — retorno da função: `<anônima>()`
- L45 — variável: `mappingParticipantSchema`
- L51 — variável: `noDuplicateParticipants`
- L52 — variável: `seen`
- L54 — variável: `participant`
- L58 — variável: `key`
- L72 — variável: `mappingAssigneeIdSchema`
- L78 — variável: `scheduledForSchema`
- L83 — variável: `durationMinutesSchema`
- L89 — variável: `modalitySchema`
- L93 — variável: `meetingLinkSchema`
- L94 — variável: `locationSchema`
- L95 — variável: `notesSchema`
- L97 — variável: `participantsSchema`
- L105 — variável: `mappingPayloadSchema`
- L139 — variável: `createMappingAppointmentPayloadSchema`
- L150 — variável: `cancelMappingAppointmentPayloadSchema`
- L154 — variável: `rescheduleMappingAppointmentPayloadSchema`

### [src/modules/queue/mapping.service.ts](../src/modules/queue/mapping.service.ts)

- L205 — parâmetro: `trx`
- L205 — retorno da função: `<anônima>()`
- L205 — variável: `result`
- L207 — variável: `context`
- L212 — variável: `denied`
- L273 — parâmetro: `participant`
- L273 — retorno da função: `<anônima>()`
- L311 — retorno da função: `<anônima>()`
- L311 — variável: `textField`
- L331 — variável: `date`
- L394 — parâmetro: `participant`
- L394 — retorno da função: `<anônima>()`
- L456 — parâmetro: `participant`
- L456 — retorno da função: `<anônima>()`
- L501 — variável: `textField`
- L502 — variável: `next`
- L503 — variável: `normalized`
- L550 — parâmetro: `participant`
- L550 — retorno da função: `<anônima>()`
- L550 — variável: `userIds`
- L554 — variável: `usersById`
- L556 — parâmetro: `participant`
- L556 — variável: `resolved`
- L561 — variável: `user`
- L568 — variável: `seenEmails`
- L569 — variável: `seenUserIds`
- L570 — variável: `participant`
- L571 — variável: `emailKey`
- L599 — variável: `getMappingService`
- L604 — variável: `context`
- L621 — variável: `mapping`
- L626 — variável: `[participants, assigneeCandidate]`
- L639 — variável: `upsertMappingService`
- L646 — variável: `result`
- L652 — parâmetro: `trx`
- L652 — retorno da função: `<anônima>()`
- L655 — variável: `context`
- L660 — variável: `denied`
- L667 — variável: `activeAppointment`
- L676 — variável: `mapping`
- L687 — variável: `previousProfessionalId`
- L694 — variável: `explicitDesignation`
- L695 — variável: `isNullOnCreate`
- L696 — variável: `designationAction`
- L700 — variável: `contentAction`
- L737 — variável: `candidate`
- L770 — variável: `currentValues`
- L771 — variável: `values`
- L773 — variável: `concluding`
- L783 — variável: `target`
- L814 — variável: `missing`
- L834 — variável: `resolvedParticipants`
- L841 — variável: `designationChanged`
- L880 — variável: `appointment`
- L882 — variável: `now`
- L926 — variável: `changeOrigin`
- L930 — variável: `previousAuditValues`
- L937 — variável: `nextAuditValues`
- L949 — variável: `mappingAuditId`
- L974 — variável: `scheduling`
- L1041 — parâmetro: `participant`
- L1041 — retorno da função: `<anônima>()`
- L1048 — variável: `assigneeCandidate`
- L1058 — variável: `scheduledAt`
- L1061 — variável: `scheduledAssigneeUserId`
- L1065 — variável: `committedNotifications`
- L1080 — variável: `response`
- L1107 — variável: `createMappingAppointmentService`
- L1127 — variável: `listMappingAppointmentsService`
- L1132 — variável: `context`
- L1149 — variável: `[appointments, history]`
- L1154 — parâmetro: `appointment`
- L1154 — retorno da função: `<anônima>()`
- L1154 — variável: `professionals`
- L1157 — variável: `[participantsByMapping, assignees]`
- L1160 — parâmetro: `appointment`
- L1160 — retorno da função: `<anônima>()`
- L1167 — parâmetro: `appointment`
- L1167 — retorno da função: `<anônima>()`
- L1189 — variável: `[participants, assigneeCandidate]`
- L1202 — variável: `confirmMappingAppointmentService`
- L1212 — parâmetro: `context`
- L1212 — parâmetro: `trx`
- L1212 — retorno da função: `<anônima>()`
- L1213 — variável: `appointment`
- L1237 — variável: `now`
- L1261 — variável: `updated`
- L1271 — variável: `cancelMappingAppointmentService`
- L1282 — parâmetro: `context`
- L1282 — parâmetro: `trx`
- L1282 — retorno da função: `<anônima>()`
- L1283 — variável: `appointment`
- L1304 — variável: `reason`
- L1305 — variável: `now`
- L1340 — variável: `updated`
- L1351 — variável: `rescheduleMappingAppointmentService`
- L1358 — variável: `result`
- L1361 — parâmetro: `context`
- L1361 — parâmetro: `trx`
- L1361 — retorno da função: `<anônima>()`
- L1362 — variável: `appointment`
- L1383 — variável: `currentValues`
- L1384 — variável: `values`
- L1386 — variável: `missing`
- L1393 — variável: `professionalId`
- L1394 — variável: `designationChanged`
- L1416 — variável: `candidate`
- L1437 — variável: `participants`
- L1441 — parâmetro: `participant`
- L1448 — variável: `now`
- L1449 — variável: `reason`
- L1450 — variável: `changeOrigin`
- L1466 — variável: `newMappingId`
- L1477 — variável: `previousAuditValues`
- L1483 — variável: `nextAuditValues`
- L1505 — variável: `mappingAuditId`
- L1543 — variável: `scheduledAt`
- L1544 — variável: `scheduledAssigneeUserId`
- L1548 — variável: `committed`

### [src/modules/queue/queue.controller.ts](../src/modules/queue/queue.controller.ts)

- L9 — variável: `getMetricsController`
- L10 — variável: `metrics`
- L18 — variável: `centralizedQueue`
- L19 — variável: `parsed`
- L25 — variável: `result`

### [src/modules/queue/queue.filters.ts](../src/modules/queue/queue.filters.ts)

- L19 — parâmetro: `mappingFilter`
- L19 — retorno da função: `<anônima>()`
- L21 — parâmetro: `currentMapping`
- L21 — retorno da função: `<anônima>()`
- L44 — parâmetro: `initialMappingAssignee`
- L44 — retorno da função: `<anônima>()`
- L50 — parâmetro: `mapping`
- L50 — retorno da função: `<anônima>()`
- L79 — variável: `{ search, status, priority, assigneeId, unassigned, createdFrom, createdTo, department, scopedUserId, noteCustodianUserId, }`
- L93 — variável: `searchPattern`
- L95 — parâmetro: `builder`
- L95 — retorno da função: `<anônima>()`
- L105 — parâmetro: `notesQuery`
- L105 — retorno da função: `<anônima>()`
- L116 — parâmetro: `custody`
- L116 — retorno da função: `<anônima>()`
- L150 — parâmetro: `builder`
- L150 — retorno da função: `<anônima>()`
- L158 — parâmetro: `builder`
- L158 — retorno da função: `<anônima>()`
- L170 — parâmetro: `builder`
- L170 — retorno da função: `<anônima>()`

### [src/modules/queue/queue.repository.ts](../src/modules/queue/queue.repository.ts)

- L18 — variável: `IN_PROGRESS_STATUS_NAMES`
- L26 — variável: `fetchQueueMetrics`
- L28 — parâmetro: `connection`
- L30 — variável: `query`
- L49 — variável: `result`
- L56 — retorno da função: `<anônima>()`
- L72 — parâmetro: `connection`
- L72 — retorno da função: `queueBase()`
- L95 — variável: `findQueueRequests`
- L97 — parâmetro: `connection`
- L98 — parâmetro: `allMatches`
- L100 — variável: `{ limit, offset }`
- L101 — variável: `baseQuery`
- L104 — variável: `countQuery`
- L106 — variável: `itemsQuery`
- L123 — variável: `items`
- L128 — variável: `[countResult, items]`
- L129 — variável: `total`
- L140 — variável: `fetchAllDepartments`
- L143 — variável: `rows`
- L153 — variável: `porChave`
- L154 — variável: `row`
- L155 — variável: `chave`
- L158 — parâmetro: `a`
- L158 — parâmetro: `b`
- L158 — retorno da função: `<anônima>()`
- L163 — variável: `fetchAllAssignees`
- L164 — variável: `profileIds`

### [src/modules/queue/queue.router.ts](../src/modules/queue/queue.router.ts)

- L15 — variável: `queueRoutes`

### [src/modules/queue/queue.schemas.ts](../src/modules/queue/queue.schemas.ts)

- L12 — variável: `queueFilterShape`
- L32 — parâmetro: `value`
- L32 — retorno da função: `<anônima>()`
- L44 — variável: `queueSortShape`
- L58 — retorno da função: `applyQueueRefinements()`
- L66 — parâmetro: `filters`
- L66 — retorno da função: `<anônima>()`
- L76 — variável: `queueFilterQuerySchema`
- L93 — variável: `queueQuerySchema`

### [src/modules/queue/queue.service.ts](../src/modules/queue/queue.service.ts)

- L26 — variável: `resolveQueueScope`
- L27 — variável: `scope`
- L41 — variável: `resolveNoteCustodianUserId`
- L42 — variável: `custody`
- L50 — variável: `getQueueMetricsService`
- L63 — variável: `listQueueService`
- L71 — variável: `{ page, pageSize, assigneeId, sortBy, sortOrder, monitoring, ...queueFilters }`
- L72 — variável: `offset`
- L74 — variável: `repoUnassigned`
- L75 — variável: `repoAssigneeId`
- L77 — variável: `scopedUserId`
- L78 — variável: `noteCustodianUserId`
- L80 — variável: `params`
- L93 — variável: `[{ items, total }, assignees, departments]`
- L99 — variável: `totalPages`
- L102 — variável: `effectivePage`
- L104 — parâmetro: `item`
- L104 — retorno da função: `<anônima>()`
- L104 — variável: `formattedData`

### [src/modules/queue/queue.sort.ts](../src/modules/queue/queue.sort.ts)

- L10 — variável: `SORT_COLUMNS`
- L34 — variável: `direction`

### [src/modules/queue/queueMonitoring.repository.ts](../src/modules/queue/queueMonitoring.repository.ts)

- L26 — retorno da função: `activeQueueUser()`
- L40 — retorno da função: `openQueuePublication()`
- L49 — variável: `publication`
- L51 — parâmetro: `notice`
- L51 — retorno da função: `<anônima>()`
- L55 — retorno da função: `read()`
- L56 — variável: `now`
- L57 — variável: `result`
- L64 — parâmetro: `allowed`
- L64 — parâmetro: `trx`
- L64 — retorno da função: `<anônima>()`
- L68 — variável: `items`
- L69 — variável: `unique`
- L70 — variável: `item`
- L74 — parâmetro: `i`
- L74 — retorno da função: `<anônima>()`
- L78 — parâmetro: `l`
- L78 — retorno da função: `<anônima>()`
- L90 — retorno da função: `<anônima>()`
- L103 — variável: `custodia`
- L118 — retorno da função: `snapshot()`
- L127 — retorno da função: `<anônima>()`
- L127 — variável: `capture`
- L128 — variável: `grant`
- L140 — variável: `data`
- L141 — variável: `threshold`
- L142 — variável: `base`
- L144 — variável: `rank`
- L155 — variável: `query`
- L167 — variável: `protocols`
- L168 — variável: `reasons`
- L173 — variável: `delays`
- L176 — parâmetro: `now`
- L176 — parâmetro: `trx`
- L176 — retorno da função: `<anônima>()`
- L180 — parâmetro: `trx`
- L180 — retorno da função: `<anônima>()`
- L186 — variável: `{ data, facts, threshold, now, reasons }`
- L187 — variável: `signals`
- L188 — variável: `f`
- L190 — variável: `delay`
- L220 — variável: `rows`
- L245 — parâmetro: `r`
- L245 — retorno da função: `<anônima>()`
- L265 — retorno da função: `monitoredPage()`
- L271 — variável: `{ data, signals, reasons }`
- L275 — parâmetro: `trx`
- L275 — retorno da função: `<anônima>()`
- L276 — parâmetro: `i`
- L276 — parâmetro: `value`
- L276 — retorno da função: `<anônima>()`
- L276 — retorno da função: `<anônima>()`
- L277 — parâmetro: `value`
- L277 — retorno da função: `<anônima>()`
- L279 — parâmetro: `i`
- L279 — retorno da função: `<anônima>()`
- L282 — variável: `explicar`
- L285 — variável: `m`
- L289 — parâmetro: `i`
- L289 — retorno da função: `<anônima>()`
- L289 — variável: `items`
- L293 — variável: `matches`
- L294 — parâmetro: `{ monitoring: m }`
- L294 — retorno da função: `<anônima>()`
- L308 — retorno da função: `monitoredMetrics()`
- L313 — parâmetro: `trx`
- L313 — retorno da função: `<anônima>()`
- L313 — variável: `{ data, signals }`
- L316 — variável: `rows`
- L317 — variável: `disponivel`
- L319 — variável: `atrasadas`
- L320 — parâmetro: `r`
- L320 — retorno da função: `<anônima>()`
- L326 — parâmetro: `r`
- L326 — retorno da função: `<anônima>()`
- L327 — parâmetro: `r`
- L327 — retorno da função: `<anônima>()`
- L328 — parâmetro: `r`
- L328 — retorno da função: `<anônima>()`

### [src/modules/queue/queueSla.operational.ts](../src/modules/queue/queueSla.operational.ts)

- L21 — variável: `GRUPO_DE_PRODUCAO`
- L22 — variável: `AUTORIDADE`
- L109 — variável: `ms`
- L111 — variável: `t`
- L114 — variável: `dataCivil`
- L116 — variável: `m`
- L119 — variável: `d`
- L123 — retorno da função: `<anônima>()`
- L123 — variável: `hash`
- L126 — variável: `{ ativadaEm, vigenciaDesde, corteAplicacao, limite }`
- L149 — parâmetro: `fusoFallback`
- L151 — variável: `rows`
- L152 — variável: `intervalos`
- L153 — variável: `porVersao`
- L154 — variável: `intervalo`
- L156 — variável: `versao`
- L157 — variável: `lista`
- L164 — variável: `r`
- L165 — variável: `criadaEm`
- L167 — variável: `timezone`
- L168 — variável: `versao`
- L169 — variável: `intervalosDaVersao`
- L171 — variável: `intervalo`
- L172 — variável: `effectiveFrom`
- L174 — variável: `civil`
- L176 — variável: `inicio`
- L210 — variável: `ativadaEm`
- L211 — variável: `corteAplicacao`
- L213 — variável: `civil`
- L215 — variável: `inicio`
- L243 — parâmetro: `a`
- L243 — parâmetro: `b`
- L243 — retorno da função: `<anônima>()`
- L244 — parâmetro: `i`
- L244 — parâmetro: `x`
- L244 — retorno da função: `<anônima>()`
- L244 — variável: `comLimite`
- L245 — variável: `seguinte`
- L246 — variável: `limite`
- L253 — parâmetro: `a`
- L253 — parâmetro: `b`
- L253 — retorno da função: `<anônima>()`
- L263 — parâmetro: `a`
- L263 — retorno da função: `<anônima>()`
- L267 — retorno da função: `lerGradeDeStatus()`
- L268 — retorno da função: `<anônima>()`
- L269 — variável: `rows`
- L309 — variável: `revisao`
- L314 — parâmetro: `r`
- L314 — retorno da função: `<anônima>()`
- L329 — parâmetro: `r`
- L329 — variável: `modos`
- L351 — variável: `pausas`
- L352 — parâmetro: `p`
- L352 — retorno da função: `<anônima>()`
- L372 — variável: `r`
- L392 — variável: `requestId`
- L393 — variável: `criadaEm`
- L394 — variável: `statusCorrente`
- L395 — variável: `prioridadeCorrente`
- L405 — variável: `ultimaReabertura`
- L407 — variável: `ativacoes`
- L414 — variável: `ativaAgora`
- L416 — parâmetro: `a`
- L416 — retorno da função: `<anônima>()`
- L417 — variável: `fuso`
- L426 — variável: `auditoria`
- L433 — parâmetro: `l`
- L433 — retorno da função: `<anônima>()`
- L433 — variável: `mapeadas`
- L434 — variável: `statusRows`
- L438 — parâmetro: `s`
- L438 — retorno da função: `<anônima>()`
- L438 — variável: `idPorNome`
- L450 — variável: `coberturaComprovada`
- L451 — variável: `{ linha, registro }`
- L452 — variável: `ocorridoEm`
- L457 — variável: `acao`
- L470 — variável: `novo`
- L471 — variável: `anterior`
- L472 — variável: `destino`
- L473 — variável: `origem`
- L474 — variável: `transicao`
- L504 — parâmetro: `a`
- L504 — parâmetro: `b`
- L504 — retorno da função: `<anônima>()`
- L506 — parâmetro: `p`
- L506 — retorno da função: `<anônima>()`
- L506 — variável: `pausas`
- L507 — variável: `criada`
- L510 — parâmetro: `p`
- L510 — retorno da função: `<anônima>()`
- L510 — variável: `pausasNoCorte`
- L511 — variável: `inicio`
- L515 — variável: `statusInicial`
- L517 — variável: `ultimoDestino`
- L518 — variável: `destinoNoInstante`
- L523 — variável: `identidade`
- L533 — variável: `derivada`
- L536 — variável: `execucoes`
- L537 — parâmetro: `x`
- L537 — retorno da função: `<anônima>()`
- L537 — variável: `execucao`
- L541 — variável: `ativacaoNaCriacao`
- L544 — variável: `ativacaoDeTrabalho`
- L546 — variável: `versao`
- L548 — variável: `lerGrade`
- L549 — variável: `gradeFato`
- L552 — variável: `metas`
- L559 — variável: `etapaCorrente`
- L560 — parâmetro: `l`
- L560 — retorno da função: `<anônima>()`
- L562 — variável: `contexts`
- L564 — parâmetro: `l`
- L564 — retorno da função: `<anônima>()`
- L565 — parâmetro: `l`
- L565 — retorno da função: `<anônima>()`
- L569 — parâmetro: `p`
- L569 — retorno da função: `<anônima>()`
- L569 — variável: `prioridades`
- L570 — variável: `temMetas`
- L572 — parâmetro: `c`
- L572 — retorno da função: `<anônima>()`
- L573 — parâmetro: `p`
- L573 — retorno da função: `<anônima>()`
- L575 — parâmetro: `m`
- L575 — retorno da função: `<anônima>()`
- L583 — variável: `revisao`
- L590 — parâmetro: `p`
- L590 — retorno da função: `<anônima>()`
- L591 — parâmetro: `a`
- L591 — retorno da função: `<anônima>()`
- L612 — parâmetro: `p`
- L612 — retorno da função: `<anônima>()`
- L613 — variável: `fim`
- L614 — variável: `aberta`
- L643 — variável: `asOf`
- L644 — variável: `c`
- L646 — variável: `ativacao`
- L647 — parâmetro: `a`
- L647 — retorno da função: `<anônima>()`
- L647 — variável: `criacaoEvento`
- L649 — variável: `prioridadeEvento`
- L651 — parâmetro: `a`
- L651 — retorno da função: `<anônima>()`
- L653 — variável: `reaberturaEvento`
- L655 — parâmetro: `a`
- L655 — retorno da função: `<anônima>()`
- L656 — variável: `ativacaoReabertura`
- L660 — parâmetro: `i`
- L660 — parâmetro: `t`
- L660 — retorno da função: `<anônima>()`
- L660 — variável: `precedencias`
- L661 — variável: `seguinte`
- L704 — parâmetro: `a`
- L704 — retorno da função: `<anônima>()`
- L729 — parâmetro: `a`
- L729 — retorno da função: `<anônima>()`
- L741 — parâmetro: `t`
- L741 — retorno da função: `<anônima>()`
- L742 — parâmetro: `t`
- L742 — retorno da função: `<anônima>()`
- L754 — parâmetro: `p`
- L754 — retorno da função: `<anônima>()`

### [src/modules/queue/queueSla.repository.ts](../src/modules/queue/queueSla.repository.ts)

- L29 — variável: `ids`
- L31 — variável: `rows`
- L57 — parâmetro: `r`
- L57 — retorno da função: `<anônima>()`
- L58 — parâmetro: `r`
- L58 — retorno da função: `<anônima>()`

### [src/modules/queue/queueSla.runtime.ts](../src/modules/queue/queueSla.runtime.ts)

- L19 — parâmetro: `error`
- L19 — retorno da função: `<anônima>()`
- L24 — parâmetro: `error`
- L24 — retorno da função: `<anônima>()`

### [src/modules/queue/queueSla.service.ts](../src/modules/queue/queueSla.service.ts)

- L20 — retorno da função: `connectQueueSla()`
- L21 — variável: `{ clock, selection, intervalMs }`
- L28 — parâmetro: `x`
- L28 — retorno da função: `<anônima>()`
- L32 — variável: `observers`
- L33 — variável: `closed`
- L36 — variável: `current`
- L38 — variável: `publication`
- L43 — parâmetro: `notice`
- L43 — retorno da função: `<anônima>()`
- L45 — parâmetro: `allowed`
- L45 — parâmetro: `now`
- L45 — parâmetro: `trx`
- L45 — retorno da função: `<anônima>()`
- L50 — retorno da função: `release()`
- L54 — retorno da função: `refresh()`
- L55 — variável: `observer`
- L58 — variável: `error`
- L64 — retorno da função: `schedule()`
- L65 — retorno da função: `<anônima>()`
- L69 — variável: `error`
- L80 — retorno da função: `<anônima>()`
- L81 — retorno da função: `<anônima>()`
- L83 — retorno da função: `close()`
- L87 — variável: `id`

### [src/modules/queue/queueSlaReasons.ts](../src/modules/queue/queueSlaReasons.ts)

- L35 — variável: `p`
- L36 — variável: `conhecimento`
- L40 — variável: `lacunas`
- L41 — variável: `limitacoes`
- L43 — parâmetro: `x`
- L49 — variável: `m`
- L77 — variável: `out`
- L78 — retorno da função: `<anônima>()`
- L78 — variável: `add`
- L79 — variável: `key`
- L82 — variável: `e`
- L87 — variável: `stage`
- L88 — variável: `policyVersion`
- L92 — variável: `extra`
- L100 — variável: `mapped`
- L101 — variável: `message`
- L102 — variável: `code`

### [src/modules/reports/dashboardIndicators.repository.ts](../src/modules/reports/dashboardIndicators.repository.ts)

- L45 — variável: `row`
- L50 — variável: `row`
- L58 — variável: `threshold`
- L72 — variável: `result`

### [src/modules/reports/dashboardIndicators.service.ts](../src/modules/reports/dashboardIndicators.service.ts)

- L15 — variável: `DAY_MS`
- L35 — variável: `nextDay`
- L46 — variável: `startDay`
- L47 — variável: `endDay`
- L48 — variável: `numberOfDays`
- L57 — variável: `timestamp`
- L78 — parâmetro: `total`
- L78 — parâmetro: `value`
- L78 — retorno da função: `<anônima>()`
- L87 — variável: `bucketStart`
- L99 — variável: `bucketStart`
- L111 — variável: `endDay`
- L112 — variável: `cursor`
- L169 — variável: `now`
- L170 — variável: `endAt`
- L171 — variável: `oldestRequestDate`
- L172 — variável: `requestedStartAt`
- L177 — variável: `startAt`
- L179 — variável: `[rows, inactivityThresholdMs]`
- L183 — parâmetro: `row`
- L183 — retorno da função: `<anônima>()`
- L183 — variável: `matchingRows`
- L187 — parâmetro: `row`
- L187 — retorno da função: `<anônima>()`
- L187 — variável: `createdRows`
- L188 — parâmetro: `row`
- L188 — retorno da função: `<anônima>()`
- L188 — variável: `completedRows`
- L197 — parâmetro: `row`
- L197 — retorno da função: `<anônima>()`
- L197 — variável: `openAtEndRows`
- L198 — variável: `unreconstructableStatusAtStart`
- L199 — parâmetro: `row`
- L199 — retorno da função: `<anônima>()`
- L201 — variável: `unreconstructableStatusAtEnd`
- L202 — parâmetro: `row`
- L202 — retorno da função: `<anônima>()`
- L204 — variável: `backlogAtStartRows`
- L205 — parâmetro: `row`
- L205 — retorno da função: `<anônima>()`
- L209 — variável: `inactivityCutoff`
- L211 — parâmetro: `row`
- L211 — retorno da função: `<anônima>()`
- L211 — variável: `firstResponseDurations`
- L215 — variável: `duration`
- L218 — parâmetro: `row`
- L218 — retorno da função: `<anônima>()`
- L218 — variável: `completedDurations`
- L220 — variável: `duration`
- L223 — parâmetro: `row`
- L223 — retorno da função: `<anônima>()`
- L223 — variável: `handlingDurations`
- L225 — variável: `duration`
- L229 — variável: `granularity`
- L230 — variável: `timeSeries`
- L231 — parâmetro: `item`
- L231 — retorno da função: `<anônima>()`
- L231 — variável: `timeSeriesByPeriod`
- L232 — variável: `row`
- L234 — variável: `period`
- L238 — variável: `row`
- L240 — variável: `period`
- L245 — variável: `statusCounts`
- L256 — variável: `row`
- L266 — variável: `id`
- L267 — variável: `existing`
- L282 — variável: `priorityCounts`
- L291 — variável: `row`
- L292 — parâmetro: `item`
- L292 — retorno da função: `<anônima>()`
- L297 — variável: `id`
- L298 — variável: `key`
- L299 — variável: `existing`
- L312 — variável: `categoryCounts`
- L313 — variável: `row`
- L314 — parâmetro: `item`
- L314 — retorno da função: `<anônima>()`
- L319 — variável: `id`
- L320 — variável: `existing`
- L325 — variável: `categoriesByCount`
- L326 — parâmetro: `left`
- L326 — parâmetro: `right`
- L326 — retorno da função: `<anônima>()`
- L328 — parâmetro: `item`
- L328 — parâmetro: `total`
- L328 — retorno da função: `<anônima>()`
- L328 — variável: `categoryTotal`
- L329 — variável: `cumulativeShare`
- L330 — parâmetro: `index`
- L330 — parâmetro: `item`
- L330 — retorno da função: `<anônima>()`
- L330 — variável: `categoryPareto`
- L331 — variável: `share`
- L367 — parâmetro: `row`
- L367 — retorno da função: `<anônima>()`
- L368 — parâmetro: `row`
- L368 — retorno da função: `<anônima>()`
- L376 — parâmetro: `left`
- L376 — parâmetro: `right`
- L376 — retorno da função: `<anônima>()`
- L377 — parâmetro: `{ order: _order, ...item }`
- L377 — retorno da função: `<anônima>()`
- L380 — parâmetro: `left`
- L380 — parâmetro: `right`
- L380 — retorno da função: `<anônima>()`
- L383 — parâmetro: `{ order: _order, ...item }`
- L383 — retorno da função: `<anônima>()`

### [src/modules/reports/reports.controller.ts](../src/modules/reports/reports.controller.ts)

- L24 — retorno da função: `parseSlaReportQuery()`
- L25 — variável: `parsed`
- L27 — variável: `{ message, fields }`
- L34 — variável: `parsed`
- L40 — variável: `pdfBuffer`
- L62 — variável: `rawProtocol`
- L63 — variável: `protocol`
- L69 — variável: `pdfBuffer`
- L87 — variável: `parsed`
- L90 — variável: `dateIssue`
- L91 — parâmetro: `issue`
- L91 — retorno da função: `<anônima>()`
- L104 — variável: `file`
- L117 — variável: `parsed`
- L123 — variável: `file`
- L137 — variável: `actor`
- L139 — variável: `options`
- L155 — variável: `preset`
- L165 — variável: `explicitFilters`
- L180 — variável: `parsedFilters`
- L187 — variável: `file`

### [src/modules/reports/reports.repository.ts](../src/modules/reports/reports.repository.ts)

- L10 — variável: `DASHBOARD_TIME_ZONE`
- L11 — variável: `OPENED_MONTH_SQL`
- L102 — variável: `query`
- L125 — variável: `query`
- L144 — variável: `query`
- L159 — variável: `query`
- L173 — variável: `query`
- L187 — variável: `[statuses, categories, priorities]`
- L209 — variável: `query`

### [src/modules/reports/reports.router.ts](../src/modules/reports/reports.router.ts)

- L15 — variável: `reportsRoutes`
- L16 — parâmetro: `_req`
- L16 — parâmetro: `next`
- L16 — parâmetro: `res`
- L16 — retorno da função: `<anônima>()`

### [src/modules/reports/reports.schema.ts](../src/modules/reports/reports.schema.ts)

- L6 — variável: `optionalDate`
- L7 — variável: `optionalId`
- L9 — variável: `requestPdfExportSchema`
- L14 — parâmetro: `data`
- L14 — retorno da função: `<anônima>()`
- L18 — variável: `dashboardQuerySchema`
- L28 — parâmetro: `query`
- L28 — retorno da função: `<anônima>()`
- L32 — parâmetro: `query`
- L32 — retorno da função: `<anônima>()`
- L38 — variável: `queueExportOptionsSchema`

### [src/modules/reports/reports.service.ts](../src/modules/reports/reports.service.ts)

- L40 — variável: `CSV_HEADERS`
- L55 — variável: `dateTimeFormatter`
- L65 — variável: `filenameDateFormatter`
- L72 — variável: `PDF_MARGIN`
- L73 — variável: `PDF_BOTTOM_MARGIN`
- L74 — variável: `PDF_HEADING_COLOR`
- L75 — variável: `PDF_LABEL_COLOR`
- L76 — variável: `PDF_RULE_COLOR`
- L77 — variável: `PDF_TEXT_COLOR`
- L86 — variável: `[year, month, day]`
- L97 — variável: `{ score, maxScore, label }`
- L107 — variável: `lineY`
- L154 — variável: `range`
- L155 — variável: `contentWidth`
- L157 — variável: `pageIndex`
- L169 — variável: `footer`
- L172 — variável: `footerX`
- L182 — parâmetro: `reject`
- L182 — parâmetro: `resolve`
- L182 — retorno da função: `<anônima>()`
- L183 — variável: `doc`
- L200 — retorno da função: `<anônima>()`
- L201 — retorno da função: `<anônima>()`
- L209 — variável: `error`
- L287 — variável: `complementary`
- L324 — variável: `preference`
- L337 — variável: `attachment`
- L353 — parâmetro: `doc`
- L353 — retorno da função: `<anônima>()`
- L442 — variável: `complementary`
- L461 — parâmetro: `doc`
- L461 — retorno da função: `<anônima>()`
- L475 — variável: `detail`
- L488 — variável: `tracking`
- L493 — variável: `[indicators, summary, byStatus, byPriority, byCategory, openedOverTime, filterOptions]`
- L522 — parâmetro: `item`
- L522 — retorno da função: `<anônima>()`
- L529 — parâmetro: `item`
- L534 — parâmetro: `item`
- L534 — retorno da função: `<anônima>()`
- L539 — parâmetro: `item`
- L539 — retorno da função: `<anônima>()`
- L547 — variável: `filterOptions`
- L549 — parâmetro: `item`
- L549 — retorno da função: `<anônima>()`
- L553 — parâmetro: `item`
- L553 — retorno da função: `<anônima>()`
- L557 — parâmetro: `item`
- L557 — retorno da função: `<anônima>()`
- L567 — variável: `date`
- L578 — variável: `record`
- L579 — variável: `assessment`
- L615 — variável: `scope`
- L619 — variável: `scopedUserId`
- L620 — variável: `rows`
- L621 — variável: `lines`
- L634 — retorno da função: `formatQueueRow()`
- L658 — variável: `scope`
- L662 — variável: `scopedUserId`
- L664 — variável: `columns`
- L669 — variável: `rows`
- L672 — variável: `effectiveColumns`
- L673 — variável: `logo`
- L674 — variável: `buffer`
- L679 — parâmetro: `trx`
- L679 — retorno da função: `<anônima>()`
- L686 — parâmetro: `column`
- L686 — retorno da função: `<anônima>()`

### [src/modules/reports/slaReport.calculations.ts](../src/modules/reports/slaReport.calculations.ts)

- L27 — variável: `INITIAL_STATUS_NAME`
- L28 — variável: `REPORT_MODES`
- L29 — variável: `DAY_MS`
- L95 — variável: `parsedName`
- L98 — variável: `statusId`
- L111 — variável: `transition`
- L113 — variável: `occurredAt`
- L126 — variável: `currentStatusId`
- L127 — variável: `currentStatus`
- L130 — parâmetro: `row`
- L130 — retorno da função: `<anônima>()`
- L130 — variável: `chronologicalRows`
- L134 — variável: `row`
- L135 — variável: `transition`
- L140 — variável: `earliest`
- L141 — variável: `previous`
- L149 — variável: `initialStatus`
- L150 — variável: `initialStatusId`
- L151 — variável: `openedAt`
- L155 — variável: `summary`
- L163 — parâmetro: `status`
- L163 — retorno da função: `<anônima>()`
- L164 — parâmetro: `status`
- L164 — retorno da função: `<anônima>()`
- L165 — parâmetro: `status`
- L165 — parâmetro: `status`
- L165 — retorno da função: `<anônima>()`
- L165 — retorno da função: `<anônima>()`
- L170 — parâmetro: `interval`
- L170 — retorno da função: `<anônima>()`
- L172 — variável: `error`
- L183 — variável: `createdAt`
- L187 — variável: `toExclusive`
- L199 — parâmetro: `left`
- L199 — parâmetro: `right`
- L199 — retorno da função: `<anônima>()`
- L199 — variável: `sorted`
- L209 — parâmetro: `duration`
- L209 — parâmetro: `sum`
- L209 — retorno da função: `<anônima>()`
- L215 — variável: `ordered`
- L216 — parâmetro: `left`
- L216 — parâmetro: `right`
- L216 — retorno da função: `<anônima>()`
- L223 — parâmetro: `item`
- L223 — parâmetro: `sum`
- L223 — retorno da função: `<anônima>()`
- L224 — parâmetro: `item`
- L224 — retorno da função: `<anônima>()`
- L256 — variável: `index`
- L257 — variável: `interval`
- L258 — variável: `status`
- L272 — variável: `buckets`
- L273 — variável: `stage`
- L274 — variável: `stageId`
- L275 — variável: `destinations`
- L276 — variável: `nextStageId`
- L292 — parâmetro: `stage`
- L292 — retorno da função: `<anônima>()`
- L293 — variável: `stageId`
- L294 — variável: `destinations`
- L295 — parâmetro: `nextStageId`
- L295 — retorno da função: `<anônima>()`
- L296 — variável: `bucket`
- L311 — parâmetro: `mode`
- L311 — retorno da função: `<anônima>()`
- L317 — parâmetro: `status`
- L317 — retorno da função: `<anônima>()`
- L318 — parâmetro: `status`
- L318 — retorno da função: `<anônima>()`
- L323 — parâmetro: `row`
- L323 — retorno da função: `<anônima>()`
- L341 — variável: `stageDurations`
- L342 — variável: `statusDurations`
- L344 — variável: `interval`
- L345 — variável: `status`
- L347 — variável: `duration`
- L349 — variável: `key`
- L358 — variável: `[key, duration]`
- L359 — variável: `bucket`
- L361 — variável: `isCurrentGroup`
- L368 — variável: `[statusId, duration]`
- L369 — variável: `bucket`
- L376 — variável: `currentInterval`
- L380 — variável: `bucket`
- L383 — variável: `entry`
- L396 — variável: `statusBucket`
- L406 — parâmetro: `left`
- L406 — parâmetro: `right`
- L406 — retorno da função: `<anônima>()`
- L407 — parâmetro: `{ status, stats, current }`
- L407 — retorno da função: `<anônima>()`
- L424 — variável: `statuses`
- L425 — parâmetro: `status`
- L425 — retorno da função: `<anônima>()`
- L425 — variável: `statusById`
- L426 — parâmetro: `status`
- L426 — retorno da função: `<anônima>()`
- L426 — variável: `statusByName`
- L427 — parâmetro: `status`
- L427 — retorno da função: `<anônima>()`
- L427 — variável: `statusIdByName`
- L428 — variável: `auditByProtocol`
- L429 — variável: `row`
- L430 — variável: `grouped`
- L434 — variável: `stageBuckets`
- L435 — variável: `statusBuckets`
- L437 — variável: `requestCount`
- L438 — variável: `unreconstructableCount`
- L439 — variável: `request`
- L440 — variável: `isPopulation`
- L442 — variável: `reconstructed`

### [src/modules/reports/slaReport.csv.ts](../src/modules/reports/slaReport.csv.ts)

- L4 — variável: `CSV_HEADERS`
- L16 — variável: `STAGE_NAMES`
- L37 — variável: `destination`
- L44 — parâmetro: `stage`
- L44 — retorno da função: `<anônima>()`
- L44 — variável: `stageLines`
- L59 — parâmetro: `status`
- L59 — retorno da função: `<anônima>()`
- L59 — variável: `statusLines`
- L74 — variável: `header`

### [src/modules/reports/slaReport.repository.ts](../src/modules/reports/slaReport.repository.ts)

- L41 — variável: `STATUS_TRANSITION_ACTIONS`
- L61 — parâmetro: `scope`
- L61 — retorno da função: `<anônima>()`
- L63 — parâmetro: `population`
- L63 — retorno da função: `<anônima>()`
- L67 — parâmetro: `current`
- L67 — retorno da função: `<anônima>()`
- L82 — variável: `query`
- L123 — variável: `query`
- L138 — parâmetro: `builder`
- L138 — retorno da função: `<anônima>()`
- L139 — parâmetro: `builder`
- L139 — retorno da função: `<anônima>()`

### [src/modules/reports/slaReport.schema.ts](../src/modules/reports/slaReport.schema.ts)

- L5 — variável: `optionalDate`
- L6 — variável: `optionalId`
- L8 — variável: `slaReportQuerySchema`
- L16 — parâmetro: `query`
- L16 — retorno da função: `<anônima>()`
- L20 — parâmetro: `query`
- L20 — retorno da função: `<anônima>()`

### [src/modules/reports/slaReport.service.ts](../src/modules/reports/slaReport.service.ts)

- L14 — variável: `calculatedAt`
- L15 — variável: `[requests, statuses, stages, filterOptions]`
- L21 — variável: `auditRows`
- L23 — variável: `report`
- L34 — variável: `report`

### [src/modules/requests/duplicateMarking.service.ts](../src/modules/requests/duplicateMarking.service.ts)

- L21 — variável: `TERMINAL_DUPLICATE_STATUS_IDS`
- L136 — variável: `duplicateProtocol`
- L137 — variável: `primaryProtocolNormalized`
- L146 — variável: `observedDuplicate`
- L152 — parâmetro: `row`
- L152 — retorno da função: `<anônima>()`
- L156 — variável: `observedPrimary`
- L162 — parâmetro: `row`
- L162 — retorno da função: `<anônima>()`
- L168 — variável: `observedStatus`
- L173 — parâmetro: `trx`
- L173 — retorno da função: `<anônima>()`
- L179 — variável: `duplicate`
- L180 — variável: `primary`
- L209 — variável: `duplicateStatus`
- L232 — variável: `error`

### [src/modules/requests/requestDuplicates.repository.ts](../src/modules/requests/requestDuplicates.repository.ts)

- L45 — variável: `row`
- L64 — parâmetro: `row`
- L64 — retorno da função: `<anônima>()`
- L71 — variável: `row`
- L81 — variável: `row`
- L91 — parâmetro: `left`
- L91 — parâmetro: `right`
- L91 — retorno da função: `<anônima>()`
- L91 — variável: `orderedIds`
- L92 — variável: `leftId`
- L93 — variável: `rightId`

### [src/modules/requests/requests-reopen.service.ts](../src/modules/requests/requests-reopen.service.ts)

- L15 — variável: `REOPEN_TARGET`
- L21 — variável: `REOPEN_PUBLIC_MESSAGE`
- L46 — variável: `protocol`
- L51 — variável: `justification`
- L59 — parâmetro: `trx`
- L59 — retorno da função: `<anônima>()`
- L60 — variável: `request`
- L65 — variável: `previousStatusId`
- L85 — variável: `previousMeeting`

### [src/modules/requests/requests-requester-update.controller.ts](../src/modules/requests/requests-requester-update.controller.ts)

- L14 — variável: `patchRequesterRequest`
- L15 — variável: `protocol`
- L39 — variável: `parsed`
- L41 — variável: `{ message, fields }`
- L45 — variável: `actor`
- L54 — variável: `attachments`
- L59 — variável: `response`

### [src/modules/requests/requests-requester-update.repository.ts](../src/modules/requests/requests-requester-update.repository.ts)

- L63 — variável: `triages`
- L79 — variável: `row`

### [src/modules/requests/requests-requester-update.service.ts](../src/modules/requests/requests-requester-update.service.ts)

- L47 — variável: `REQUESTER_ATTACHMENT_REMOVAL_ERROR`
- L55 — variável: `uniqueIds`
- L56 — variável: `rows`
- L57 — parâmetro: `row`
- L57 — retorno da função: `<anônima>()`
- L57 — variável: `rowsById`
- L58 — parâmetro: `id`
- L58 — retorno da função: `<anônima>()`
- L58 — variável: `orderedRows`
- L59 — variável: `row`
- L102 — parâmetro: `value`
- L102 — retorno da função: `<anônima>()`
- L179 — variável: `before`
- L180 — variável: `after`
- L187 — variável: `before`
- L188 — variável: `after`
- L189 — variável: `keys`
- L190 — variável: `key`
- L198 — variável: `[path, change]`
- L210 — variável: `locked`
- L211 — variável: `request`
- L243 — variável: `previous`
- L244 — variável: `next`
- L253 — parâmetro: `attachment`
- L253 — retorno da função: `<anônima>()`
- L258 — parâmetro: `attachment`
- L258 — retorno da função: `<anônima>()`
- L276 — variável: `request`
- L279 — variável: `categoryId`
- L284 — variável: `scheduleRows`
- L285 — variável: `previousPreferences`
- L286 — parâmetro: `preference`
- L286 — retorno da função: `<anônima>()`
- L288 — variável: `removedAttachments`
- L293 — variável: `existingAttachmentCount`
- L296 — variável: `changes`
- L322 — variável: `removedCount`
- L325 — parâmetro: `attachment`
- L325 — retorno da função: `<anônima>()`
- L336 — variável: `values`
- L369 — parâmetro: `trx`
- L369 — retorno da função: `<anônima>()`
- L376 — parâmetro: `trx`
- L376 — retorno da função: `<anônima>()`
- L377 — variável: `request`
- L379 — variável: `categoryId`
- L383 — variável: `removedAttachments`
- L388 — variável: `existingAttachmentCount`
- L396 — variável: `savedAttachments`
- L398 — parâmetro: `trx`
- L398 — retorno da função: `<anônima>()`
- L401 — variável: `error`
- L404 — variável: `cleanupError`

### [src/modules/requests/requests.controller.ts](../src/modules/requests/requests.controller.ts)

- L34 — variável: `userId`
- L48 — variável: `getRequestsByProtocol`
- L49 — variável: `protocol`
- L51 — variável: `foundRequest`
- L59 — variável: `getTracking`
- L60 — variável: `response`
- L68 — variável: `getRequestDuplicates`
- L69 — variável: `response`
- L77 — variável: `postReopenRequest`
- L78 — variável: `protocol`
- L79 — variável: `parsed`
- L81 — variável: `{ message, fields }`
- L88 — variável: `response`
- L101 — variável: `getInternalRequestByProtocol`
- L105 — variável: `protocol`
- L107 — variável: `request`
- L114 — variável: `protocol`
- L132 — variável: `id`
- L145 — variável: `patchInternalRequestByProtocol`
- L149 — variável: `protocol`
- L151 — variável: `parsed`
- L153 — variável: `{ message, fields }`
- L157 — variável: `updated`
- L167 — variável: `postRequest`
- L181 — variável: `parsed`
- L185 — variável: `multerFiles`
- L186 — variável: `attachments`
- L188 — variável: `savedAttachments`
- L190 — variável: `response`
- L199 — variável: `getRequestsByEmail`
- L207 — variável: `parsed`
- L213 — variável: `requests`
- L225 — variável: `parsed`
- L231 — variável: `requests`
- L236 — variável: `getAssignees`
- L240 — variável: `patchAssignee`
- L241 — variável: `protocol`
- L243 — variável: `parsed`
- L248 — variável: `response`
- L258 — variável: `patchInternalAssignee`
- L259 — variável: `protocol`
- L261 — variável: `parsed`
- L266 — variável: `response`
- L276 — variável: `patchRequestStatus`
- L277 — variável: `protocol`
- L279 — variável: `parsed`
- L284 — variável: `response`
- L294 — variável: `postMarkDuplicate`
- L295 — variável: `protocol`
- L297 — variável: `parsed`
- L302 — variável: `response`
- L312 — variável: `postCancelRequest`
- L313 — variável: `protocol`
- L314 — variável: `parsed`
- L316 — variável: `{ fields, message }`
- L320 — variável: `response`
- L331 — variável: `getRequestDraft`
- L332 — variável: `userId`
- L333 — variável: `response`
- L337 — variável: `putRequestDraft`
- L338 — variável: `userId`
- L339 — variável: `parsed`
- L342 — variável: `{ fields, message }`
- L346 — variável: `response`
- L350 — variável: `deleteRequestDraft`
- L351 — variável: `userId`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L47 — variável: `INITIAL_REQUEST_STATUS`
- L94 — variável: `{ request_id, meeting_scheduled_for, meeting_link }`
- L97 — variável: `mapping`
- L105 — variável: `reopenedAt`
- L165 — variável: `email`
- L212 — variável: `row`
- L226 — variável: `requesterId`
- L249 — variável: `result`
- L253 — variável: `row`
- L270 — variável: `email`
- L271 — variável: `requestId`
- L273 — variável: `manualControls`
- L274 — variável: `processDocumentation`
- L275 — variável: `similarSolution`
- L276 — variável: `otherAreas`
- L277 — variável: `restrictedInfo`
- L279 — variável: `insertedRows`
- L338 — variável: `row`
- L357 — parâmetro: `scheduledFor`
- L357 — retorno da função: `<anônima>()`
- L385 — parâmetro: `attachment`
- L385 — retorno da função: `<anônima>()`
- L402 — parâmetro: `trx`
- L402 — retorno da função: `<anônima>()`
- L403 — variável: `categoryId`
- L409 — variável: `statusId`
- L410 — variável: `requesterId`
- L411 — variável: `saved`
- L420 — variável: `email`
- L441 — variável: `row`
- L458 — variável: `PUBLIC_STATUS_SUMMARY_SQL`
- L461 — retorno da função: `baseSummaryQuery()`
- L489 — parâmetro: `builder`
- L489 — retorno da função: `<anônima>()`
- L499 — variável: `countRows`
- L505 — variável: `total`
- L507 — variável: `rows`
- L524 — parâmetro: `row`
- L524 — retorno da função: `<anônima>()`
- L552 — variável: `response`
- L585 — variável: `meetingScheduledFor`
- L587 — variável: `meeting`
- L591 — variável: `openedAt`
- L635 — variável: `hasMapping`
- L637 — variável: `query`
- L665 — variável: `baseSelect`
- L736 — variável: `mappingSelect`
- L776 — variável: `query`
- L788 — variável: `row`
- L799 — variável: `row`
- L802 — parâmetro: `query`
- L802 — retorno da função: `<anônima>()`
- L827 — variável: `profileIds`
- L853 — variável: `numericId`
- L905 — variável: `hasMapping`
- L927 — variável: `query`
- L939 — variável: `row`
- L987 — variável: `statusId`
- L988 — variável: `expectedStatusId`
- L1021 — variável: `triages`
- L1084 — variável: `hasMappingColumn`
- L1104 — variável: `query`
- L1117 — variável: `row`
- L1146 — retorno da função: `<anônima>()`
- L1225 — variável: `manualControls`
- L1226 — variável: `processDocumentation`
- L1227 — variável: `similarSolution`
- L1228 — variável: `otherAreas`
- L1229 — variável: `restrictedInfo`
- L1310 — variável: `parsed`
- L1315 — variável: `date`
- L1320 — variável: `draft`
- L1321 — variável: `updatedAt`
- L1330 — variável: `row`
- L1341 — variável: `[row]`

### [src/modules/requests/requests.router.ts](../src/modules/requests/requests.router.ts)

- L36 — variável: `requestsRoutes`

### [src/modules/requests/requests.schema.ts](../src/modules/requests/requests.schema.ts)

- L23 — variável: `reopenJustificationSchema`
- L25 — variável: `reopenRequestSchema`
- L30 — variável: `yesNoDetailSchema`
- L40 — variável: `requesterSchema`
- L49 — variável: `demandSchema`
- L60 — variável: `operationalSchema`
- L87 — variável: `complementarySchema`
- L95 — variável: `isRealCalendarDateTime`
- L96 — variável: `[datePart, timePart]`
- L97 — variável: `[year, month, day]`
- L98 — variável: `[hour = 0, minute = 0]`
- L101 — variável: `lastDay`
- L105 — variável: `schedulePreferenceDateTimePattern`
- L109 — variável: `parts`
- L118 — variável: `getPart`
- L119 — parâmetro: `part`
- L119 — retorno da função: `<anônima>()`
- L119 — variável: `value`
- L129 — variável: `schedulePreferencesSchema`
- L142 — parâmetro: `preferences`
- L142 — retorno da função: `<anônima>()`
- L145 — parâmetro: `context`
- L145 — parâmetro: `preferences`
- L145 — retorno da função: `<anônima>()`
- L146 — variável: `nowInBusinessTimeZone`
- L148 — parâmetro: `index`
- L148 — parâmetro: `preference`
- L148 — retorno da função: `<anônima>()`
- L164 — variável: `createRequestPayloadSchema`
- L184 — variável: `todaySaoPauloYmd`
- L186 — variável: `desiredDeadlineUpdateSchema`
- L189 — parâmetro: `value`
- L189 — retorno da função: `<anônima>()`
- L193 — variável: `operationalUpdateSchema`
- L199 — variável: `updateRequesterSchema`
- L201 — variável: `updateRequestPayloadSchema`
- L210 — variável: `requesterUpdatePayloadSchema`
- L229 — variável: `parsed`
- L233 — variável: `{ fields, message }`
- L238 — variável: `listRequestsQuerySchema`
- L259 — variável: `listAuthenticatedRequestsQuerySchema`
- L261 — variável: `assignRequestSchema`
- L272 — variável: `analystIdSchema`
- L274 — variável: `assignAnalystSchema`
- L279 — parâmetro: `ctx`
- L279 — parâmetro: `data`
- L279 — retorno da função: `<anônima>()`
- L280 — variável: `hasAssignee`
- L281 — variável: `hasMapping`
- L300 — variável: `cancelRequestSchema`
- L309 — variável: `updateStatusSchema`
- L326 — variável: `markDuplicateSchema`
- L339 — variável: `REQUEST_DRAFT_STEP_COUNT`
- L340 — variável: `REQUEST_DRAFT_MAX_FILES`
- L341 — variável: `REQUEST_DRAFT_MAX_SCHEDULE_OPTIONS`
- L343 — retorno da função: `<anônima>()`
- L343 — variável: `draftString`
- L346 — variável: `draftYesNoSchema`
- L348 — variável: `draftOperationalImpactSchema`
- L350 — variável: `draftCriticalitySchema`
- L352 — variável: `draftFileSchema`
- L359 — variável: `draftIdentificationSchema`
- L368 — variável: `draftDemandSchema`
- L379 — variável: `draftOperationalSchema`
- L397 — variável: `draftComplementarySchema`
- L411 — variável: `draftStepNumberSchema`
- L413 — variável: `draftStepListSchema`
- L415 — variável: `requestDraftPayloadSchema`
- L426 — variável: `saveRequestDraftSchema`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L121 — variável: `user`
- L134 — variável: `normalizedProtocol`
- L136 — variável: `found`
- L146 — variável: `identity`
- L147 — variável: `isOwner`
- L163 — retorno da função: `registerRequest()`
- L171 — variável: `payload`
- L177 — variável: `err`
- L187 — variável: `identity`
- L204 — variável: `email`
- L213 — variável: `normalizedEmail`
- L250 — parâmetro: `value`
- L250 — retorno da função: `<anônima>()`
- L258 — variável: `request`
- L270 — parâmetro: `row`
- L270 — retorno da função: `<anônima>()`
- L280 — variável: `canReadInternalNotes`
- L284 — variável: `canReadPendingItems`
- L290 — variável: `requestId`
- L291 — variável: `[attachments, schedulePreferences, evaluation, duplicateOfProtocol, duplicateProtocols]`
- L303 — variável: `meeting`
- L313 — retorno da função: `<anônima>()`
- L313 — variável: `pendingSummary`
- L323 — variável: `summary`
- L324 — variável: `correctionAlert`
- L325 — variável: `unreadRaw`
- L364 — variável: `openedAt`
- L365 — variável: `lastUpdate`
- L367 — variável: `assigneeUserId`
- L368 — variável: `mappingUserId`
- L370 — variável: `assignee`
- L379 — variável: `mappingAssignee`
- L445 — parâmetro: `row`
- L445 — retorno da função: `<anônima>()`
- L449 — parâmetro: `attachment`
- L449 — retorno da função: `<anônima>()`
- L484 — variável: `trimmed`
- L491 — variável: `record`
- L495 — variável: `{ __triage: _triage, observations: _obs, ...rest }`
- L521 — variável: `scheduledFor`
- L606 — variável: `openedAt`
- L607 — variável: `protocol`
- L623 — parâmetro: `attachment`
- L623 — retorno da função: `<anônima>()`
- L627 — variável: `INITIAL_CANCEL_CYCLE`
- L639 — parâmetro: `trx`
- L639 — retorno da função: `<anônima>()`
- L640 — variável: `locked`
- L642 — variável: `request`
- L661 — variável: `lastTechnicalMessage`
- L697 — variável: `requestId`
- L698 — variável: `[attachments, schedulePreferences, duplicateOfProtocol]`
- L704 — variável: `meeting`
- L705 — variável: `complementary`
- L708 — variável: `{ impacts, ...base }`
- L709 — variável: `closureRef`
- L714 — variável: `canCancel`
- L740 — parâmetro: `preference`
- L740 — retorno da função: `<anônima>()`
- L764 — variável: `normalizedProtocol`
- L789 — variável: `row`
- L802 — variável: `mode`
- L808 — variável: `identity`
- L815 — variável: `row`
- L840 — variável: `access`
- L849 — variável: `[attachments, duplicateOfProtocol]`
- L868 — variável: `access`
- L987 — variável: `request`
- L993 — parâmetro: `row`
- L993 — retorno da função: `<anônima>()`
- L998 — parâmetro: `trx`
- L998 — retorno da função: `<anônima>()`
- L1018 — variável: `updatedRequest`
- L1040 — variável: `RN010_ELIGIBLE_SCREENING`
- L1077 — variável: `candidate`
- L1078 — variável: `assignable`
- L1092 — variável: `candidate`
- L1093 — variável: `assignable`
- L1110 — variável: `error`
- L1134 — variável: `request`
- L1140 — parâmetro: `row`
- L1140 — retorno da função: `<anônima>()`
- L1150 — variável: `assignee`
- L1153 — retorno da função: `<anônima>()`
- L1157 — variável: `previousId`
- L1158 — variável: `nextId`
- L1160 — variável: `auditNext`
- L1161 — variável: `auditPrev`
- L1164 — variável: `action`
- L1166 — variável: `shouldAdvanceStatus`
- L1174 — variável: `previousMapping`
- L1175 — variável: `auditPrevMapping`
- L1181 — parâmetro: `trx`
- L1181 — retorno da função: `<anônima>()`
- L1185 — variável: `auditId`
- L1269 — variável: `request`
- L1275 — parâmetro: `row`
- L1275 — retorno da função: `<anônima>()`
- L1285 — variável: `hasAssignee`
- L1286 — variável: `hasMapping`
- L1291 — variável: `raw`
- L1293 — variável: `previous`
- L1294 — variável: `auditPrev`
- L1297 — parâmetro: `trx`
- L1297 — retorno da função: `<anônima>()`
- L1315 — retorno da função: `<anônima>()`
- L1315 — variável: `resolved`
- L1318 — variável: `previous`
- L1319 — variável: `auditPrev`
- L1322 — variável: `previousMapping`
- L1323 — variável: `auditPrevMapping`
- L1326 — variável: `action`
- L1327 — variável: `shouldAdvance`
- L1330 — parâmetro: `trx`
- L1330 — retorno da função: `<anônima>()`
- L1338 — variável: `auditId`
- L1401 — variável: `raw`
- L1403 — variável: `previous`
- L1404 — variável: `auditPrev`
- L1407 — parâmetro: `trx`
- L1407 — retorno da função: `<anônima>()`
- L1425 — retorno da função: `<anônima>()`
- L1425 — variável: `resolved`
- L1428 — variável: `previous`
- L1429 — variável: `auditPrev`
- L1432 — variável: `previousAssignee`
- L1433 — variável: `auditPrevAssignee`
- L1436 — variável: `action`
- L1437 — parâmetro: `trx`
- L1437 — retorno da função: `<anônima>()`
- L1445 — variável: `auditId`
- L1493 — variável: `updatedRequest`
- L1563 — variável: `current`
- L1597 — variável: `request`
- L1603 — parâmetro: `row`
- L1603 — retorno da função: `<anônima>()`
- L1627 — variável: `target`
- L1655 — variável: `requiresOverride`
- L1657 — variável: `hasStatusOverride`
- L1680 — variável: `changeOrigin`
- L1682 — parâmetro: `trx`
- L1682 — retorno da função: `<anônima>()`
- L1682 — variável: `{ lastUpdate, committed }`
- L1683 — variável: `locked`
- L1697 — variável: `current`
- L1710 — variável: `persistedAt`
- L1723 — variável: `auditId`
- L1750 — variável: `committedNotifications`
- L1782 — variável: `DRAFT_TTL_MS`
- L1806 — variável: `record`
- L1814 — variável: `identity`
- L1826 — variável: `identity`
- L1827 — variável: `record`

### [src/modules/requests/statusTransition.ts](../src/modules/requests/statusTransition.ts)

- L34 — variável: `lastTechnicalMessage`
- L43 — variável: `query`
- L47 — variável: `rows`
- L48 — variável: `row`

### [src/modules/requests/triage/triage.controller.ts](../src/modules/requests/triage/triage.controller.ts)

- L10 — variável: `protocolParamsSchema`
- L15 — variável: `parsed`
- L23 — variável: `getTriage`
- L24 — variável: `protocol`
- L25 — variável: `actor`
- L27 — variável: `triage`
- L32 — variável: `saveTriage`
- L33 — variável: `protocol`
- L34 — variável: `actor`
- L36 — variável: `parsed`
- L38 — variável: `{ message, fields }`
- L42 — variável: `triage`

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

- L83 — variável: `TRIAGE_COLUMNS`
- L136 — variável: `row`
- L172 — retorno da função: `<anônima>()`
- L194 — variável: `raw`
- L214 — variável: `{ protocol, categoryId, statusId, isStatusPublic, lastTechnicalMessage, expectedStatusId, updatedBy, trx, }`
- L224 — variável: `source`
- L252 — variável: `updatedRows`

### [src/modules/requests/triage/triage.router.ts](../src/modules/requests/triage/triage.router.ts)

- L6 — variável: `triageRoutes`

### [src/modules/requests/triage/triage.schema.ts](../src/modules/requests/triage/triage.schema.ts)

- L33 — variável: `triageChoice`
- L35 — retorno da função: `<anônima>()`
- L35 — variável: `textField`
- L42 — variável: `createTriagePayloadSchema`
- L80 — parâmetro: `ctx`
- L80 — parâmetro: `value`
- L80 — retorno da função: `<anônima>()`

### [src/modules/requests/triage/triage.service.ts](../src/modules/requests/triage/triage.service.ts)

- L83 — variável: `{ protocol, request, triage, categoryId, exitStatus, actor, ipAddress }`
- L85 — parâmetro: `trx`
- L85 — retorno da função: `<anônima>()`
- L86 — variável: `current`
- L110 — variável: `triageAuditId`
- L179 — variável: `request`
- L184 — variável: `canAccess`
- L201 — variável: `request`
- L224 — variável: `canAccess`
- L241 — variável: `exitStatus`
- L262 — variável: `categoryName`
- L264 — variável: `newCategory`
- L299 — variável: `committedNotifications`

### [src/modules/sla/engine/contracts/foundation.ts](../src/modules/sla/engine/contracts/foundation.ts)

- L56 — variável: `{ inicio, fim }`
- L109 — variável: `ids`
- L125 — parâmetro: `item`
- L125 — retorno da função: `<anônima>()`
- L126 — variável: `j`

### [src/modules/sla/engine/contracts/operationalFacts.ts](../src/modules/sla/engine/contracts/operationalFacts.ts)

- L119 — parâmetro: `j`
- L119 — retorno da função: `<anônima>()`
- L124 — variável: `w`
- L131 — variável: `registros`
- L132 — variável: `o`
- L143 — variável: `p`
- L153 — variável: `c`

### [src/modules/sla/engine/contracts/policyBinding.ts](../src/modules/sla/engine/contracts/policyBinding.ts)

- L120 — variável: `l`
- L141 — variável: `h`
- L146 — variável: `ids`
- L147 — variável: `v`
- L151 — variável: `a`

### [src/modules/sla/engine/contracts/statusMetadata.ts](../src/modules/sla/engine/contracts/statusMetadata.ts)

- L138 — variável: `g`
- L141 — variável: `ids`
- L142 — variável: `l`

### [src/modules/sla/engine/contracts/statusTrajectory.ts](../src/modules/sla/engine/contracts/statusTrajectory.ts)

- L137 — variável: `v`
- L160 — variável: `ids`
- L161 — variável: `e`

### [src/modules/sla/engine/contracts/temporalMeasure.ts](../src/modules/sla/engine/contracts/temporalMeasure.ts)

- L109 — parâmetro: `y`
- L145 — variável: `corte`
- L153 — variável: `papel`

### [src/modules/sla/engine/domain/associateExecutionSuspensions.ts](../src/modules/sla/engine/domain/associateExecutionSuspensions.ts)

- L24 — variável: `s`
- L38 — variável: `p`
- L68 — parâmetro: `j`
- L68 — retorno da função: `<anônima>()`
- L77 — variável: `s`
- L80 — variável: `exec`
- L82 — variável: `fimEfetivo`
- L98 — variável: `item`
- L99 — variável: `s`
- L104 — variável: `recorte`
- L109 — variável: `p`
- L136 — variável: `fim`
- L153 — variável: `efetivo`
- L160 — variável: `j`
- L172 — variável: `composicao`
- L174 — variável: `coberturaBruta`
- L176 — variável: `cobertura`
- L178 — variável: `falta`
- L180 — variável: `coberturaComprovada`
- L183 — variável: `conhecimento`
- L207 — parâmetro: `x`
- L207 — retorno da função: `<anônima>()`
- L208 — parâmetro: `j`
- L208 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/consolidateChangeCommunication.ts](../src/modules/sla/engine/domain/consolidateChangeCommunication.ts)

- L53 — variável: `p`
- L63 — variável: `a`
- L66 — variável: `escopo`
- L68 — variável: `vistas`
- L70 — variável: `a`
- L94 — variável: `ordenadas`
- L95 — parâmetro: `x`
- L95 — parâmetro: `y`
- L95 — retorno da função: `<anônima>()`
- L101 — variável: `porIdentidade`
- L102 — variável: `i`
- L104 — variável: `inicio`
- L105 — variável: `fim`
- L108 — parâmetro: `g`
- L108 — retorno da função: `<anônima>()`
- L108 — variável: `solicitacoes`
- L109 — variável: `identidade`
- L117 — parâmetro: `g`
- L117 — retorno da função: `<anônima>()`
- L118 — parâmetro: `g`
- L118 — retorno da função: `<anônima>()`
- L119 — parâmetro: `g`
- L119 — retorno da função: `<anônima>()`
- L121 — parâmetro: `g`
- L121 — retorno da função: `<anônima>()`
- L123 — parâmetro: `g`
- L123 — retorno da função: `<anônima>()`
- L131 — parâmetro: `c`
- L131 — retorno da função: `<anônima>()`
- L135 — variável: `conhecimento`
- L137 — parâmetro: `x`
- L137 — retorno da função: `<anônima>()`
- L144 — parâmetro: `x`
- L144 — parâmetro: `y`
- L144 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/coordinateEvaluationWork.ts](../src/modules/sla/engine/domain/coordinateEvaluationWork.ts)

- L34 — variável: `efetiva`
- L52 — variável: `p`
- L68 — variável: `t`
- L71 — variável: `e`
- L85 — parâmetro: `t`
- L85 — retorno da função: `<anônima>()`
- L85 — variável: `emExecucao`
- L86 — parâmetro: `t`
- L86 — retorno da função: `<anônima>()`
- L86 — variável: `identidadesEmExecucao`
- L88 — variável: `pendentes`
- L89 — variável: `t`
- L95 — variável: `anterior`
- L104 — variável: `invalidados`
- L105 — variável: `e`
- L106 — variável: `t`
- L116 — variável: `recuperaveis`
- L117 — parâmetro: `t`
- L117 — retorno da função: `<anônima>()`
- L118 — parâmetro: `t`
- L118 — retorno da função: `<anônima>()`
- L119 — variável: `vagas`
- L120 — parâmetro: `t`
- L120 — retorno da função: `<anônima>()`
- L120 — variável: `disponiveis`
- L121 — parâmetro: `t`
- L121 — retorno da função: `<anônima>()`
- L121 — variável: `interativos`
- L122 — parâmetro: `t`
- L122 — retorno da função: `<anônima>()`
- L122 — variável: `outros`
- L123 — variável: `reservadas`
- L124 — variável: `capacidadeNaoInterativa`
- L125 — retorno da função: `<anônima>()`
- L125 — variável: `ordem`
- L127 — variável: `ea`
- L128 — variável: `eb`
- L133 — variável: `ordenadosInterativos`
- L134 — parâmetro: `a`
- L134 — parâmetro: `b`
- L134 — retorno da função: `<anônima>()`
- L134 — variável: `ordenadosOutros`
- L135 — variável: `esperaA`
- L136 — variável: `esperaB`
- L140 — variável: `limiteInterativo`
- L145 — retorno da função: `<anônima>()`
- L145 — variável: `adicionar`
- L160 — variável: `t`
- L162 — variável: `restante`
- L163 — variável: `t`
- L175 — parâmetro: `x`
- L175 — retorno da função: `<anônima>()`
- L175 — variável: `selecionadosIds`
- L176 — variável: `adiados`
- L177 — parâmetro: `id`
- L177 — retorno da função: `<anônima>()`
- L181 — parâmetro: `id`
- L181 — retorno da função: `<anônima>()`
- L185 — variável: `conhecimento`
- L186 — parâmetro: `t`
- L186 — retorno da função: `<anônima>()`
- L187 — parâmetro: `x`
- L187 — retorno da função: `<anônima>()`
- L200 — parâmetro: `t`
- L200 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/deriveExecutionIdentity.ts](../src/modules/sla/engine/domain/deriveExecutionIdentity.ts)

- L9 — variável: `TIPOS`
- L19 — variável: `ESTADO`
- L39 — retorno da função: `<anônima>()`
- L39 — variável: `mudaEstado`
- L47 — parâmetro: `a`
- L47 — retorno da função: `<anônima>()`
- L47 — variável: `ids`
- L48 — parâmetro: `[x, y]`
- L48 — retorno da função: `<anônima>()`
- L48 — variável: `arestas`
- L49 — variável: `restantes`
- L52 — variável: `livres`
- L53 — parâmetro: `a`
- L53 — retorno da função: `<anônima>()`
- L55 — parâmetro: `[x, y]`
- L55 — parâmetro: `r`
- L55 — retorno da função: `<anônima>()`
- L55 — retorno da função: `<anônima>()`
- L59 — variável: `escolhido`
- L86 — parâmetro: `p`
- L86 — retorno da função: `<anônima>()`
- L91 — variável: `vistas`
- L92 — variável: `a`
- L99 — variável: `exclusao`
- L100 — parâmetro: `a`
- L100 — retorno da função: `<anônima>()`
- L102 — parâmetro: `a`
- L102 — retorno da função: `<anônima>()`
- L102 — variável: `excluidas`
- L103 — parâmetro: `a`
- L103 — retorno da função: `<anônima>()`
- L103 — variável: `excluidasSet`
- L104 — parâmetro: `a`
- L104 — retorno da função: `<anônima>()`
- L104 — variável: `disponiveis`
- L105 — variável: `ordenados`
- L106 — parâmetro: `a`
- L106 — parâmetro: `b`
- L106 — retorno da função: `<anônima>()`
- L113 — variável: `indices`
- L114 — variável: `criado`
- L115 — variável: `aberta`
- L116 — variável: `cicloAtual`
- L127 — variável: `divergente`
- L128 — variável: `insuficiente`
- L130 — retorno da função: `<anônima>()`
- L130 — variável: `abrir`
- L131 — variável: `ciclo`
- L132 — variável: `execucao`
- L154 — retorno da função: `<anônima>()`
- L154 — variável: `fechar`
- L156 — variável: `fim`
- L157 — variável: `provas`
- L158 — variável: `refs`
- L163 — variável: `pos`
- L176 — retorno da função: `<anônima>()`
- L176 — variável: `anexar`
- L181 — variável: `pos`
- L190 — retorno da função: `<anônima>()`
- L190 — variável: `tratarEstado`
- L234 — variável: `i`
- L235 — variável: `instanteAtual`
- L239 — variável: `estaduais`
- L240 — parâmetro: `a`
- L240 — retorno da função: `<anônima>()`
- L240 — variável: `continuidades`
- L241 — variável: `a`
- L262 — variável: `ordem`
- L270 — parâmetro: `a`
- L270 — retorno da função: `<anônima>()`
- L276 — variável: `a`
- L292 — variável: `conhecimento`

### [src/modules/sla/engine/domain/diagnoseIdentity.ts](../src/modules/sla/engine/domain/diagnoseIdentity.ts)

- L35 — retorno da função: `<anônima>()`
- L35 — variável: `chaveRevisao`
- L38 — retorno da função: `<anônima>()`
- L38 — variável: `chaveRepresentacao`
- L40 — retorno da função: `par()`
- L44 — retorno da função: `acrescentar()`
- L45 — variável: `usos`
- L65 — variável: `r`
- L70 — variável: `excluidas`
- L71 — parâmetro: `r`
- L71 — retorno da função: `<anônima>()`
- L72 — parâmetro: `r`
- L72 — retorno da função: `<anônima>()`
- L74 — variável: `representacoes`
- L75 — parâmetro: `r`
- L75 — retorno da função: `<anônima>()`
- L79 — variável: `i`
- L80 — variável: `j`
- L81 — variável: `[a, b]`
- L82 — variável: `registros`
- L119 — variável: `porRegistro`
- L120 — variável: `porRepresentacao`
- L121 — variável: `porAcontecimento`
- L122 — variável: `r`
- L129 — variável: `[identificador, usos]`
- L132 — variável: `[identificador, usos]`
- L135 — variável: `[identificador, usos]`
- L138 — variável: `identificador`
- L144 — retorno da função: `<anônima>()`
- L144 — variável: `chaveAchado`
- L148 — parâmetro: `x`
- L148 — parâmetro: `y`
- L148 — retorno da função: `<anônima>()`
- L152 — parâmetro: `a`
- L152 — retorno da função: `<anônima>()`
- L152 — variável: `tipos`
- L155 — parâmetro: `t`
- L155 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/evaluateSla.ts](../src/modules/sla/engine/domain/evaluateSla.ts)

- L27 — variável: `saldo`
- L29 — variável: `s`
- L36 — variável: `estado`
- L53 — variável: `compat`
- L71 — variável: `estado`
- L86 — variável: `percentual`
- L87 — variável: `classificacao`

### [src/modules/sla/engine/domain/interpretStatus.ts](../src/modules/sla/engine/domain/interpretStatus.ts)

- L14 — variável: `externos`
- L47 — variável: `m`
- L48 — variável: `n`
- L54 — variável: `x`
- L55 — variável: `y`
- L62 — variável: `{ inicio, fim }`
- L63 — variável: `a`
- L64 — variável: `b`
- L82 — retorno da função: `<anônima>()`
- L82 — variável: `assinatura`
- L95 — variável: `pontos`
- L96 — variável: `indeterminados`
- L97 — parâmetro: `x`
- L97 — parâmetro: `y`
- L97 — retorno da função: `<anônima>()`
- L97 — variável: `ordenadas`
- L100 — variável: `l`
- L102 — variável: `{ inicio, fim }`
- L113 — variável: `iv`
- L119 — parâmetro: `x`
- L119 — parâmetro: `y`
- L119 — retorno da função: `<anônima>()`
- L119 — variável: `cortes`
- L121 — variável: `i`
- L122 — variável: `inicio`
- L123 — variável: `fim`
- L125 — variável: `ativos`
- L126 — parâmetro: `r`
- L126 — retorno da função: `<anônima>()`
- L127 — parâmetro: `r`
- L127 — retorno da função: `<anônima>()`
- L128 — parâmetro: `x`
- L128 — parâmetro: `y`
- L128 — retorno da função: `<anônima>()`
- L129 — parâmetro: `l`
- L129 — retorno da função: `<anônima>()`
- L129 — variável: `provas`
- L134 — parâmetro: `l`
- L134 — retorno da função: `<anônima>()`
- L136 — parâmetro: `l`
- L136 — retorno da função: `<anônima>()`
- L136 — variável: `classes`
- L137 — parâmetro: `c`
- L137 — retorno da função: `<anônima>()`
- L139 — variável: `contraditorio`
- L140 — variável: `x`
- L141 — variável: `y`
- L153 — variável: `c`
- L155 — variável: `ultima`
- L159 — variável: `atual`
- L160 — variável: `ultimoUniforme`
- L172 — variável: `c`
- L174 — variável: `ultimo`
- L196 — variável: `c`
- L198 — variável: `ultimo`
- L209 — variável: `normal`
- L210 — variável: `extensao`
- L212 — parâmetro: `j`
- L212 — retorno da função: `<anônima>()`
- L212 — variável: `componente`
- L213 — parâmetro: `j`
- L213 — retorno da função: `<anônima>()`
- L213 — variável: `suporte`
- L225 — variável: `{ observacao, corte, catalogo }`
- L227 — variável: `saida`
- L231 — retorno da função: `<anônima>()`
- L231 — variável: `falta`
- L232 — retorno da função: `<anônima>()`
- L232 — variável: `disponivel`
- L238 — variável: `conhecida`
- L239 — variável: `linhas`
- L240 — variável: `{ instante, status }`
- L249 — variável: `fronteira`
- L250 — variável: `l`
- L251 — variável: `x`
- L253 — variável: `pertence`
- L258 — parâmetro: `a`
- L258 — parâmetro: `b`
- L258 — retorno da função: `<anônima>()`
- L259 — variável: `a`
- L260 — parâmetro: `l`
- L260 — retorno da função: `<anônima>()`
- L260 — variável: `b`
- L264 — variável: `primeira`
- L268 — parâmetro: `{ conteudo: x }`
- L268 — retorno da função: `<anônima>()`
- L273 — variável: `modo`
- L275 — variável: `classe`
- L276 — parâmetro: `l`
- L276 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/intervals.ts](../src/modules/sla/engine/domain/intervals.ts)

- L13 — variável: `posicao`
- L14 — variável: `item`
- L18 — parâmetro: `a`
- L18 — parâmetro: `b`
- L18 — retorno da função: `<anônima>()`
- L20 — variável: `atual`
- L22 — variável: `ultima`
- L26 — variável: `fusao`
- L39 — variável: `a`
- L41 — variável: `b`
- L47 — parâmetro: `a`
- L47 — parâmetro: `b`
- L47 — retorno da função: `<anônima>()`
- L51 — parâmetro: `a`
- L51 — parâmetro: `b`
- L51 — retorno da função: `<anônima>()`
- L53 — variável: `i`
- L54 — variável: `j`
- L56 — variável: `x`
- L57 — variável: `y`
- L59 — variável: `inicio`
- L60 — variável: `fim`
- L70 — parâmetro: `a`
- L70 — parâmetro: `b`
- L70 — retorno da função: `<anônima>()`
- L72 — variável: `j`
- L73 — variável: `x`
- L74 — variável: `inicio`
- L76 — variável: `corte`

### [src/modules/sla/engine/domain/measure.ts](../src/modules/sla/engine/domain/measure.ts)

- L21 — variável: `papeis`
- L30 — parâmetro: `x`
- L30 — retorno da função: `<anônima>()`
- L45 — variável: `{ grupo, procedencia, partes }`
- L46 — parâmetro: `p`
- L46 — retorno da função: `<anônima>()`
- L46 — variável: `ids`
- L62 — parâmetro: `p`
- L62 — retorno da função: `<anônima>()`
- L62 — variável: `uniao`
- L64 — variável: `regiao`
- L67 — variável: `parte`
- L68 — variável: `falta`
- L72 — parâmetro: `p`
- L72 — parâmetro: `p`
- L72 — retorno da função: `<anônima>()`
- L72 — retorno da função: `<anônima>()`
- L72 — variável: `outras`
- L73 — variável: `exclusiva`
- L83 — variável: `grupos`
- L85 — variável: `v`
- L88 — variável: `recorte`
- L96 — variável: `chave`
- L107 — variável: `g`
- L108 — variável: `prova`
- L114 — variável: `candidata`
- L115 — variável: `suficiente`
- L117 — variável: `outra`
- L119 — variável: `fora`
- L134 — variável: `erro`
- L136 — variável: `w`
- L138 — variável: `pontual`
- L139 — variável: `corte`
- L140 — variável: `ids`
- L145 — variável: `pontoCoberto`
- L148 — variável: `papel`
- L149 — variável: `estado`
- L153 — variável: `f`
- L157 — variável: `s`
- L158 — variável: `fora`
- L165 — variável: `interna`
- L166 — variável: `externa`
- L172 — parâmetro: `i`
- L172 — parâmetro: `j`
- L172 — retorno da função: `<anônima>()`
- L180 — variável: `comum`
- L185 — variável: `ativos`
- L186 — variável: `uteis`
- L187 — variável: `suspensos`
- L190 — variável: `v`
- L193 — variável: `trecho`
- L222 — parâmetro: `a`
- L222 — parâmetro: `b`
- L222 — retorno da função: `<anônima>()`
- L223 — variável: `trilha`
- L226 — variável: `prova`
- L228 — variável: `cobertura`
- L229 — variável: `l`
- L231 — variável: `a`
- L233 — variável: `u`
- L235 — variável: `e`
- L237 — variável: `total`
- L238 — variável: `[posicao, segmento]`
- L239 — variável: `soma`
- L254 — variável: `[primeira, ...resto]`

### [src/modules/sla/engine/domain/normalizeFacts.ts](../src/modules/sla/engine/domain/normalizeFacts.ts)

- L13 — retorno da função: `<anônima>()`
- L13 — variável: `comparar`
- L14 — retorno da função: `<anônima>()`
- L14 — variável: `ref`
- L18 — variável: `c`
- L19 — variável: `dados`
- L41 — retorno da função: `ordem()`
- L42 — parâmetro: `id`
- L42 — retorno da função: `<anônima>()`
- L42 — variável: `sucessores`
- L43 — variável: `p`
- L44 — variável: `alcance`
- L47 — variável: `origem`
- L48 — variável: `vistos`
- L49 — variável: `pilha`
- L51 — variável: `atual`
- L54 — variável: `proximo`
- L59 — variável: `a`
- L60 — variável: `b`
- L69 — variável: `{ janela, corte, solicitacao }`
- L70 — variável: `janelaAlvo`
- L89 — variável: `observacoes`
- L90 — parâmetro: `a`
- L90 — parâmetro: `b`
- L90 — retorno da função: `<anônima>()`
- L92 — parâmetro: `a`
- L92 — parâmetro: `b`
- L92 — retorno da função: `<anônima>()`
- L92 — variável: `precedencias`
- L93 — variável: `lote`
- L94 — variável: `c`
- L95 — variável: `conhecida`
- L97 — variável: `completa`
- L99 — variável: `excesso`
- L102 — variável: `disponivel`
- L104 — variável: `limite`
- L109 — variável: `alcance`
- L110 — variável: `vista`
- L112 — variável: `prova`
- L114 — variável: `falta`
- L122 — variável: `trilha`
- L140 — variável: `representantes`
- L141 — variável: `conflitos`
- L142 — variável: `fora`
- L143 — variável: `registrosExternos`
- L144 — variável: `o`
- L145 — variável: `{ identidade, referencia, conteudo }`
- L146 — variável: `t`
- L158 — variável: `anterior`
- L165 — variável: `o`
- L166 — variável: `id`
- L173 — variável: `ids`
- L174 — variável: `o`
- L175 — variável: `id`
- L177 — variável: `c`
- L186 — variável: `p`
- L191 — variável: `conflito`
- L195 — variável: `relacoes`
- L202 — variável: `valor`
- L209 — variável: `[primeira, ...resto]`

### [src/modules/sla/engine/domain/qualifyEvaluationPublication.ts](../src/modules/sla/engine/domain/qualifyEvaluationPublication.ts)

- L43 — variável: `doEscopo`
- L45 — parâmetro: `a`
- L45 — retorno da função: `<anônima>()`
- L50 — parâmetro: `x`
- L50 — parâmetro: `y`
- L50 — retorno da função: `<anônima>()`
- L65 — parâmetro: `a`
- L65 — retorno da função: `<anônima>()`
- L65 — variável: `correntes`
- L75 — parâmetro: `a`
- L75 — retorno da função: `<anônima>()`
- L79 — variável: `atual`
- L80 — variável: `base`
- L103 — variável: `reutilizavel`

### [src/modules/sla/engine/domain/qualifyEvaluationTriggers.ts](../src/modules/sla/engine/domain/qualifyEvaluationTriggers.ts)

- L43 — variável: `motivosDoEvento`
- L81 — variável: `p`
- L92 — variável: `e`
- L99 — variável: `unicos`
- L100 — variável: `e`
- L104 — variável: `eventosPorSolicitacao`
- L105 — variável: `e`
- L118 — variável: `lista`
- L123 — variável: `porSolicitacao`
- L124 — variável: `c`
- L125 — variável: `lista`
- L131 — parâmetro: `x`
- L131 — parâmetro: `y`
- L131 — retorno da função: `<anônima>()`
- L131 — variável: `[solicitacao, candidaturas]`
- L134 — variável: `eventos`
- L135 — parâmetro: `x`
- L135 — parâmetro: `y`
- L135 — retorno da função: `<anônima>()`
- L137 — variável: `avaliacao`
- L138 — variável: `modificadorPosterior`
- L139 — parâmetro: `e`
- L139 — retorno da função: `<anônima>()`
- L141 — variável: `motivos`
- L142 — variável: `c`
- L147 — variável: `e`
- L147 — variável: `m`
- L148 — parâmetro: `c`
- L148 — retorno da função: `<anônima>()`
- L148 — variável: `conhecimentos`
- L149 — variável: `conhecimento`
- L156 — variável: `modalidade`
- L157 — parâmetro: `c`
- L157 — retorno da função: `<anônima>()`
- L159 — parâmetro: `c`
- L159 — retorno da função: `<anônima>()`
- L162 — variável: `instantes`
- L163 — parâmetro: `c`
- L163 — retorno da função: `<anônima>()`
- L164 — parâmetro: `e`
- L164 — retorno da função: `<anônima>()`
- L166 — variável: `instanteDeterminante`
- L167 — parâmetro: `x`
- L167 — parâmetro: `y`
- L167 — retorno da função: `<anônima>()`
- L167 — variável: `motivosOrdenados`
- L168 — variável: `identidade`
- L174 — parâmetro: `e`
- L174 — retorno da função: `<anônima>()`
- L182 — parâmetro: `x`
- L182 — parâmetro: `y`
- L182 — retorno da função: `<anônima>()`
- L185 — parâmetro: `x`
- L185 — parâmetro: `y`
- L185 — retorno da função: `<anônima>()`
- L186 — parâmetro: `c`
- L186 — retorno da função: `<anônima>()`
- L188 — parâmetro: `a`
- L188 — retorno da função: `<anônima>()`
- L188 — variável: `necessitaReconciliacao`

### [src/modules/sla/engine/domain/reconstructStatusTrajectory.ts](../src/modules/sla/engine/domain/reconstructStatusTrajectory.ts)

- L17 — variável: `{ solicitacao, janela, corte }`
- L18 — variável: `{ inicio, fim }`
- L19 — retorno da função: `<anônima>()`
- L19 — variável: `dentro`
- L21 — variável: `disponiveis`
- L22 — parâmetro: `e`
- L22 — retorno da função: `<anônima>()`
- L29 — parâmetro: `a`
- L29 — parâmetro: `b`
- L29 — retorno da função: `<anônima>()`
- L31 — retorno da função: `de()`
- L32 — parâmetro: `e`
- L34 — variável: `saida`
- L38 — retorno da função: `<anônima>()`
- L38 — variável: `falta`
- L39 — retorno da função: `<anônima>()`
- L39 — variável: `conflito`
- L43 — variável: `iniciais`
- L44 — parâmetro: `e`
- L44 — retorno da função: `<anônima>()`
- L46 — variável: `inicial`
- L48 — parâmetro: `e`
- L48 — retorno da função: `<anônima>()`
- L48 — variável: `oposta`
- L51 — variável: `historicos`
- L52 — parâmetro: `e`
- L52 — retorno da função: `<anônima>()`
- L57 — parâmetro: `e`
- L57 — retorno da função: `<anônima>()`
- L57 — variável: `h`
- L59 — parâmetro: `e`
- L59 — retorno da função: `<anônima>()`
- L59 — variável: `parcial`
- L62 — variável: `todas`
- L63 — variável: `mudancas`
- L64 — parâmetro: `e`
- L64 — retorno da função: `<anônima>()`
- L65 — parâmetro: `a`
- L65 — parâmetro: `b`
- L65 — retorno da função: `<anônima>()`
- L66 — parâmetro: `e`
- L66 — retorno da função: `<anônima>()`
- L66 — variável: `sustentacao`
- L67 — variável: `tempos`
- L68 — variável: `e`
- L69 — variável: `x`
- L71 — parâmetro: `p`
- L71 — retorno da função: `<anônima>()`
- L71 — variável: `outra`
- L73 — variável: `y`
- L81 — parâmetro: `e`
- L81 — retorno da função: `<anônima>()`
- L84 — parâmetro: `e`
- L84 — parâmetro: `i`
- L84 — retorno da função: `<anônima>()`
- L88 — variável: `sucessores`
- L89 — variável: `e`
- L90 — variável: `{ antes, depois }`
- L91 — variável: `a`
- L92 — variável: `b`
- L99 — parâmetro: `m`
- L99 — retorno da função: `<anônima>()`
- L101 — variável: `proximos`
- L108 — variável: `metadados`
- L109 — variável: `fotos`
- L110 — variável: `status`
- L111 — variável: `cursor`
- L112 — variável: `entradaPor`
- L116 — variável: `e`
- L117 — variável: `x`
- L123 — variável: `aplicaveis`
- L124 — parâmetro: `{ conteudo: x }`
- L124 — retorno da função: `<anônima>()`
- L127 — variável: `primeira`
- L129 — variável: `e`
- L130 — variável: `v`
- L133 — variável: `a`
- L134 — variável: `b`
- L135 — variável: `x`
- L136 — variável: `y`
- L144 — variável: `u`
- L145 — variável: `v`
- L155 — parâmetro: `e`
- L155 — retorno da função: `<anônima>()`
- L157 — variável: `valor`
- L158 — variável: `e`
- L159 — variável: `x`
- L160 — variável: `v`
- L173 — parâmetro: `{ conteudo: x }`
- L173 — retorno da função: `<anônima>()`
- L185 — parâmetro: `e`
- L185 — retorno da função: `<anônima>()`
- L190 — variável: `e`
- L191 — variável: `x`
- L197 — variável: `erro`
- L204 — variável: `erro`
- L213 — parâmetro: `e`
- L213 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/resolvePolicyBinding.ts](../src/modules/sla/engine/domain/resolvePolicyBinding.ts)

- L21 — retorno da função: `comparar()`
- L25 — retorno da função: `situacao()`
- L26 — variável: `{ ativadaEm, vigenciaDesde, corteAplicacao, limite }`
- L36 — retorno da função: `incompativeis()`
- L37 — variável: `x`
- L38 — variável: `y`
- L39 — variável: `fimA`
- L40 — variável: `fimB`
- L50 — variável: `p`
- L51 — variável: `q`
- L61 — variável: `{ corte, criacao, solicitacao, historico: h }`
- L63 — variável: `saida`
- L67 — retorno da função: `<anônima>()`
- L67 — variável: `insuficiente`
- L68 — retorno da função: `<anônima>()`
- L68 — variável: `conflito`
- L69 — retorno da função: `<anônima>()`
- L69 — variável: `disponivel`
- L75 — variável: `conhecida`
- L76 — variável: `versoes`
- L77 — variável: `provas`
- L78 — variável: `t`
- L90 — variável: `atestados`
- L91 — parâmetro: `a`
- L91 — retorno da função: `<anônima>()`
- L97 — parâmetro: `a`
- L97 — retorno da função: `<anônima>()`
- L97 — variável: `integral`
- L98 — parâmetro: `a`
- L98 — retorno da função: `<anônima>()`
- L98 — variável: `incompleto`
- L101 — variável: `porId`
- L102 — variável: `porNumero`
- L104 — variável: `incerta`
- L105 — variável: `fronteira`
- L106 — variável: `v`
- L107 — variável: `x`
- L108 — variável: `anterior`
- L109 — variável: `mesmoNumero`
- L126 — variável: `outra`
- L132 — variável: `s`
- L137 — parâmetro: `v`
- L137 — retorno da função: `<anônima>()`
- L137 — variável: `aplicaveis`
- L138 — variável: `primeira`
- L140 — parâmetro: `v`
- L140 — retorno da função: `<anônima>()`
- L140 — variável: `outra`

### [src/modules/sla/engine/domain/resolveStatusMode.ts](../src/modules/sla/engine/domain/resolveStatusMode.ts)

- L40 — retorno da função: `<anônima>()`
- L40 — variável: `chaveLinha`
- L60 — variável: `l`
- L63 — parâmetro: `l`
- L63 — retorno da função: `<anônima>()`
- L63 — variável: `daIdentidade`
- L64 — parâmetro: `l`
- L64 — retorno da função: `<anônima>()`
- L64 — variável: `daReferencia`
- L65 — parâmetro: `l`
- L65 — retorno da função: `<anônima>()`
- L65 — variável: `disponiveis`
- L66 — variável: `aplicaveis`
- L67 — parâmetro: `l`
- L67 — retorno da função: `<anônima>()`
- L69 — variável: `candidatas`
- L72 — parâmetro: `l`
- L72 — retorno da função: `<anônima>()`
- L73 — parâmetro: `l`
- L73 — retorno da função: `<anônima>()`
- L78 — variável: `saida`
- L84 — variável: `assinaturas`
- L85 — parâmetro: `l`
- L85 — retorno da função: `<anônima>()`
- L93 — variável: `primeira`

### [src/modules/sla/engine/domain/resolveTarget.ts](../src/modules/sla/engine/domain/resolveTarget.ts)

- L13 — variável: `MS_POR_MINUTO`
- L86 — variável: `m`
- L87 — variável: `s`
- L91 — variável: `s`
- L113 — variável: `correspondentes`
- L114 — parâmetro: `m`
- L114 — retorno da função: `<anônima>()`
- L120 — parâmetro: `m`
- L120 — retorno da função: `<anônima>()`
- L120 — variável: `candidatas`
- L122 — variável: `porIdentidade`
- L123 — variável: `m`
- L124 — variável: `anterior`
- L138 — variável: `unicas`
- L139 — parâmetro: `m`
- L139 — retorno da função: `<anônima>()`
- L139 — variável: `aplicaveis`
- L140 — parâmetro: `m`
- L140 — retorno da função: `<anônima>()`
- L140 — variável: `desconhecidas`
- L159 — variável: `m`
- L160 — variável: `alvoEmMs`
- L227 — variável: `alvo`
- L236 — variável: `alvoDeterminado`
- L238 — variável: `proveniencia`
- L260 — variável: `alvoValor`
- L267 — variável: `estado`
- L275 — variável: `declaradas`
- L286 — parâmetro: `x`
- L286 — retorno da função: `<anônima>()`
- L291 — variável: `consumoEmMs`
- L292 — variável: `saldoEmMs`
- L352 — variável: `c`
- L357 — parâmetro: `s`
- L357 — retorno da função: `<anônima>()`
- L368 — variável: `c`
- L394 — retorno da função: `<anônima>()`
- L394 — variável: `resultado`
- L397 — variável: `tipo`
- L398 — parâmetro: `c`
- L398 — retorno da função: `<anônima>()`
- L405 — variável: `distribuicao`
- L406 — parâmetro: `c`
- L406 — retorno da função: `<anônima>()`
- L406 — variável: `override`
- L435 — parâmetro: `c`
- L435 — retorno da função: `<anônima>()`
- L435 — variável: `manual`
- L444 — parâmetro: `c`
- L444 — retorno da função: `<anônima>()`
- L444 — variável: `manual`
- L454 — variável: `lim`
- L498 — variável: `matriz`
- L501 — variável: `e`
- L514 — variável: `v`

### [src/modules/sla/engine/domain/selectEvaluationCandidates.ts](../src/modules/sla/engine/domain/selectEvaluationCandidates.ts)

- L41 — variável: `p`
- L47 — parâmetro: `j`
- L47 — retorno da função: `<anônima>()`
- L55 — variável: `protocolos`
- L56 — variável: `s`
- L71 — variável: `a`
- L82 — variável: `e`
- L94 — variável: `visualizadas`
- L95 — variável: `proximaPagina`
- L96 — variável: `dentroDoExpediente`
- L99 — parâmetro: `j`
- L99 — retorno da função: `<anônima>()`
- L100 — variável: `porIdentidade`
- L103 — retorno da função: `<anônima>()`
- L103 — variável: `registrar`
- L104 — variável: `anterior`
- L107 — retorno da função: `<anônima>()`
- L107 — variável: `naoElegivel`
- L112 — variável: `s`
- L113 — variável: `interativa`
- L114 — variável: `anterior`
- L115 — variável: `eventos`
- L117 — parâmetro: `e`
- L117 — retorno da função: `<anônima>()`
- L121 — parâmetro: `x`
- L121 — parâmetro: `y`
- L121 — retorno da função: `<anônima>()`
- L122 — variável: `primeiroEvento`
- L155 — variável: `marco`
- L156 — variável: `condicoes`
- L157 — variável: `previsaoValida`
- L160 — parâmetro: `c`
- L160 — retorno da função: `<anônima>()`
- L191 — variável: `instanteDeterminante`
- L203 — parâmetro: `c`
- L203 — retorno da função: `<anônima>()`
- L246 — variável: `candidaturas`
- L247 — parâmetro: `x`
- L247 — parâmetro: `y`
- L247 — retorno da função: `<anônima>()`
- L252 — parâmetro: `x`
- L252 — parâmetro: `y`
- L252 — retorno da função: `<anônima>()`
- L259 — parâmetro: `c`
- L259 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/temporalCooperation.ts](../src/modules/sla/engine/domain/temporalCooperation.ts)

- L26 — parâmetro: `m`
- L26 — retorno da função: `<anônima>()`
- L28 — variável: `id`
- L29 — parâmetro: `x`
- L29 — retorno da função: `<anônima>()`
- L29 — variável: `s`
- L44 — variável: `porEvidencia`
- L45 — variável: `i`
- L47 — variável: `perdas`
- L55 — variável: `t`
- L56 — parâmetro: `p`
- L56 — parâmetro: `x`
- L56 — retorno da função: `<anônima>()`
- L56 — retorno da função: `<anônima>()`
- L56 — variável: `interpretacao`
- L57 — variável: `identidade`
- L91 — variável: `r`
- L112 — variável: `aplicaveis`
- L113 — parâmetro: `e`
- L113 — retorno da função: `<anônima>()`
- L129 — parâmetro: `e`
- L129 — retorno da função: `<anônima>()`
- L132 — variável: `e`
- L142 — variável: `w`
- L144 — variável: `mapeado`
- L145 — variável: `efeitos`
- L154 — variável: `jornada`
- L158 — variável: `A`
- L160 — variável: `U`
- L162 — variável: `S`
- L164 — variável: `cobA`
- L166 — variável: `cobU`
- L168 — variável: `cobS`
- L218 — variável: `aDentro`
- L220 — variável: `uDentro`
- L222 — variável: `sDentro`
- L225 — variável: `asOf`
- L226 — variável: `referencia`
- L233 — variável: `ciclo`
- L234 — variável: `serie`
- L267 — variável: `medida`
- L269 — variável: `c`
- L270 — variável: `estadoMedida`
- L271 — variável: `valor`
- L281 — variável: `efeitosParciais`

### [src/modules/sla/engine/domain/temporalEffects.ts](../src/modules/sla/engine/domain/temporalEffects.ts)

- L36 — parâmetro: `j`
- L36 — retorno da função: `<anônima>()`
- L51 — variável: `c`
- L95 — variável: `w`
- L109 — variável: `t`
- L111 — variável: `s`
- L118 — retorno da função: `<anônima>()`
- L118 — variável: `assinatura`
- L120 — variável: `interseccao`
- L121 — variável: `inicio`
- L122 — variável: `fim`
- L127 — variável: `i`
- L128 — variável: `j`
- L129 — variável: `[x, y]`
- L133 — variável: `regiao`
- L135 — variável: `registros`
- L168 — parâmetro: `a`
- L168 — parâmetro: `b`
- L168 — retorno da função: `<anônima>()`
- L169 — variável: `ka`
- L170 — variável: `kb`
- L173 — variável: `conflitos`
- L181 — variável: `modos`
- L182 — variável: `cicloId`
- L184 — variável: `t`
- L185 — variável: `rec`
- L190 — variável: `primeiro`
- L237 — variável: `s`
- L248 — variável: `fim`
- L260 — variável: `rec`
- L267 — variável: `atestada`
- L272 — variável: `faltaSuspensao`
- L276 — variável: `ativBruta`
- L278 — variável: `ativ`
- L280 — variável: `susp`
- L282 — variável: `efetiva`
- L284 — variável: `pausBruta`
- L286 — variável: `paus`
- L288 — variável: `espBruta`
- L290 — variável: `esp`
- L292 — variável: `cob`
- L294 — variável: `faltante`
- L297 — parâmetro: `e`
- L297 — retorno da função: `<anônima>()`
- L297 — variável: `encerramentosFinais`
- L298 — variável: `comprometido`
- L299 — parâmetro: `j`
- L299 — retorno da função: `<anônima>()`
- L307 — variável: `c`
- L312 — parâmetro: `x`
- L312 — retorno da função: `<anônima>()`
- L312 — variável: `bloqueioAberto`
- L313 — parâmetro: `x`
- L313 — retorno da função: `<anônima>()`
- L313 — variável: `bloqueioCiclo`
- L314 — parâmetro: `x`
- L314 — retorno da função: `<anônima>()`
- L314 — variável: `bloqueioCobertura`
- L315 — parâmetro: `i`
- L315 — retorno da função: `<anônima>()`
- L315 — variável: `material`
- L316 — parâmetro: `i`
- L316 — retorno da função: `<anônima>()`
- L316 — variável: `identidade`
- L317 — variável: `estado`

### [src/modules/sla/engine/domain/transportProvenance.ts](../src/modules/sla/engine/domain/transportProvenance.ts)

- L25 — variável: `c`
- L64 — parâmetro: `l`
- L64 — retorno da função: `<anônima>()`
- L78 — variável: `ordenados`
- L79 — parâmetro: `s`
- L79 — retorno da função: `<anônima>()`
- L80 — parâmetro: `a`
- L80 — parâmetro: `b`
- L80 — retorno da função: `<anônima>()`
- L81 — variável: `cursor`
- L82 — variável: `j`
- L102 — parâmetro: `s`
- L102 — retorno da função: `<anônima>()`
- L107 — parâmetro: `e`
- L107 — retorno da função: `<anônima>()`
- L120 — variável: `mapa`
- L121 — variável: `[versao, evento]`
- L122 — variável: `anterior`
- L130 — variável: `o`
- L131 — variável: `c`
- L133 — variável: `evento`
- L138 — variável: `r`
- L145 — variável: `p`
- L171 — parâmetro: `m`
- L171 — retorno da função: `<anônima>()`
- L171 — variável: `eventos`
- L172 — variável: `acontecimento`
- L175 — parâmetro: `i`
- L175 — retorno da função: `<anônima>()`
- L175 — variável: `provas`
- L176 — variável: `trecho`
- L177 — variável: `prova`
- L181 — variável: `sustentacoes`
- L182 — variável: `trecho`
- L183 — parâmetro: `x`
- L183 — retorno da função: `<anônima>()`
- L183 — variável: `s`
- L192 — parâmetro: `x`
- L192 — retorno da função: `<anônima>()`
- L200 — parâmetro: `x`
- L200 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/usefulTime.ts](../src/modules/sla/engine/domain/usefulTime.ts)

- L25 — variável: `m`
- L27 — variável: `h`
- L28 — variável: `min`
- L67 — variável: `chaves`
- L68 — variável: `g`
- L70 — variável: `chave`
- L74 — variável: `ids`
- L75 — variável: `f`
- L101 — variável: `data`
- L104 — variável: `p`
- L105 — retorno da função: `<anônima>()`
- L105 — variável: `valor`
- L106 — parâmetro: `x`
- L106 — retorno da função: `<anônima>()`
- L106 — variável: `v`
- L109 — variável: `ano`
- L110 — variável: `mes`
- L111 — variável: `dia`
- L112 — variável: `hora`
- L113 — variável: `minuto`
- L114 — variável: `segundo`
- L144 — variável: `p`
- L154 — variável: `f`
- L156 — variável: `alvo`
- L159 — variável: `antes`
- L160 — variável: `depois`
- L163 — parâmetro: `x`
- L163 — retorno da função: `<anônima>()`
- L163 — variável: `candidatos`
- L165 — variável: `p`
- L208 — variável: `w`
- L215 — variável: `cal`
- L216 — variável: `f`
- L219 — variável: `inicioCivil`
- L220 — variável: `fimCivil`
- L223 — variável: `mapaFeriados`
- L224 — variável: `h`
- L225 — variável: `lista`
- L235 — variável: `limite`
- L236 — retorno da função: `<anônima>()`
- L236 — variável: `pad`
- L239 — variável: `cursor`
- L243 — variável: `d`
- L244 — variável: `a`
- L245 — variável: `m`
- L246 — variável: `dd`
- L247 — variável: `data`
- L248 — variável: `semana`
- L249 — variável: `seguinte`
- L250 — variável: `inicioDia`
- L254 — variável: `fimDia`
- L275 — variável: `noRecorte`
- L279 — variável: `doDia`
- L288 — variável: `daGrade`
- L289 — variável: `falhou`
- L290 — variável: `g`
- L293 — variável: `mi`
- L294 — variável: `mf`
- L300 — variável: `cs`
- L304 — variável: `cf`
- L313 — variável: `recorte`
- L318 — variável: `norm`
- L325 — variável: `uteisFinal`
- L327 — variável: `coberturaFinal`
- L329 — variável: `faltante`
- L331 — variável: `j`
- L333 — variável: `estado`

### [src/modules/sla/engine/domain/validateConsumptionTargetCompatibility.ts](../src/modules/sla/engine/domain/validateConsumptionTargetCompatibility.ts)

- L23 — variável: `ESTADOS`
- L33 — variável: `r`
- L69 — variável: `c`
- L70 — variável: `a`
- L71 — variável: `d`
- L75 — retorno da função: `<anônima>()`
- L75 — variável: `registrar`
- L82 — retorno da função: `<anônima>()`
- L82 — variável: `comparar`
- L86 — parâmetro: `incompativelSeDiferente`
- L89 — variável: `igual`
- L100 — variável: `ec`
- L101 — variável: `ea`
- L132 — variável: `integridade`
- L138 — variável: `ic`
- L139 — variável: `ia`
- L140 — variável: `pior`
- L152 — variável: `provas`
- L160 — variável: `dimensao`
- L161 — variável: `q`
- L163 — parâmetro: `x`
- L163 — retorno da função: `<anônima>()`
- L163 — variável: `pos`
- L164 — variável: `atual`
- L166 — variável: `novo`
- L174 — variável: `novo`
- L188 — parâmetro: `x`
- L188 — retorno da função: `<anônima>()`
- L188 — variável: `incompat`
- L189 — parâmetro: `x`
- L189 — retorno da função: `<anônima>()`
- L189 — variável: `insuf`
- L190 — variável: `estado`
- L193 — parâmetro: `x`
- L193 — retorno da função: `<anônima>()`

### [src/modules/sla/sla.audit.ts](../src/modules/sla/sla.audit.ts)

- L41 — parâmetro: `left`
- L41 — parâmetro: `right`
- L41 — retorno da função: `<anônima>()`
- L52 — parâmetro: `left`
- L52 — parâmetro: `right`
- L52 — retorno da função: `<anônima>()`
- L64 — parâmetro: `holiday`
- L64 — retorno da função: `<anônima>()`
- L71 — retorno da função: `auditFields()`
- L115 — variável: `previous`
- L116 — variável: `next`
- L117 — variável: `keys`
- L119 — variável: `key`
- L120 — variável: `before`
- L121 — variável: `after`

### [src/modules/sla/sla.cache.ts](../src/modules/sla/sla.cache.ts)

- L5 — variável: `ACTIVE_POLICY_KEY`

### [src/modules/sla/sla.controller.ts](../src/modules/sla/sla.controller.ts)

- L19 — variável: `parsed`
- L26 — variável: `getActivePolicy`
- L27 — variável: `response`
- L31 — variável: `listTimezones`
- L35 — variável: `createVersion`
- L36 — variável: `parsed`
- L42 — variável: `created`
- L46 — variável: `listVersions`
- L47 — variável: `parsed`
- L56 — variável: `getVersion`
- L57 — variável: `version`
- L61 — variável: `activateVersion`
- L62 — variável: `parsedBody`
- L67 — variável: `activated`

### [src/modules/sla/sla.mappers.ts](../src/modules/sla/sla.mappers.ts)

- L16 — variável: `CONTEXT_ORDER`
- L17 — parâmetro: `context`
- L17 — parâmetro: `index`
- L17 — retorno da função: `<anônima>()`
- L48 — parâmetro: `left`
- L48 — parâmetro: `right`
- L48 — retorno da função: `<anônima>()`
- L49 — variável: `byStage`
- L52 — variável: `byContext`
- L77 — variável: `{ version }`
- L80 — parâmetro: `left`
- L80 — parâmetro: `right`
- L80 — retorno da função: `<anônima>()`
- L81 — parâmetro: `stage`
- L81 — retorno da função: `<anônima>()`
- L86 — parâmetro: `target`
- L86 — retorno da função: `<anônima>()`
- L106 — parâmetro: `left`
- L106 — parâmetro: `right`
- L106 — retorno da função: `<anônima>()`
- L109 — parâmetro: `interval`
- L109 — retorno da função: `<anônima>()`
- L115 — parâmetro: `left`
- L115 — parâmetro: `right`
- L115 — retorno da função: `<anônima>()`
- L116 — parâmetro: `holiday`
- L116 — retorno da função: `<anônima>()`
- L126 — parâmetro: `left`
- L126 — parâmetro: `right`
- L126 — retorno da função: `<anônima>()`
- L130 — parâmetro: `trigger`
- L130 — retorno da função: `<anônima>()`

### [src/modules/sla/sla.repository.ts](../src/modules/sla/sla.repository.ts)

- L147 — variável: `rows`
- L154 — variável: `row`
- L160 — variável: `occurredAt`
- L169 — variável: `numero`
- L170 — variável: `versionNumber`
- L178 — variável: `versionIdRaw`
- L179 — variável: `versionId`
- L180 — variável: `cutoverRaw`
- L181 — variável: `cutoverAt`
- L182 — variável: `effectiveFrom`
- L186 — variável: `criacao`
- L223 — variável: `rows`
- L224 — variável: `eventos`
- L225 — parâmetro: `r`
- L225 — retorno da função: `<anônima>()`
- L225 — variável: `porNumero`
- L228 — variável: `evento`
- L232 — variável: `numero`
- L234 — parâmetro: `r`
- L234 — retorno da função: `<anônima>()`
- L236 — variável: `linha`
- L261 — variável: `resultado`
- L298 — variável: `row`
- L350 — parâmetro: `trx`
- L350 — retorno da função: `<anônima>()`
- L351 — variável: `version`
- L366 — variável: `snapshot`
- L397 — variável: `version`
- L406 — parâmetro: `trx`
- L406 — retorno da função: `<anônima>()`
- L406 — variável: `snapshot`
- L414 — variável: `filter`
- L416 — variável: `totalRow`
- L417 — variável: `total`
- L419 — variável: `rows`
- L436 — variável: `rows`
- L439 — parâmetro: `row`
- L439 — retorno da função: `<anônima>()`
- L443 — variável: `row`
- L451 — variável: `rows`
- L460 — variável: `row`
- L474 — parâmetro: `stage`
- L474 — retorno da função: `<anônima>()`
- L483 — parâmetro: `target`
- L483 — retorno da função: `<anônima>()`
- L506 — parâmetro: `interval`
- L506 — retorno da função: `<anônima>()`
- L516 — parâmetro: `holiday`
- L516 — retorno da função: `<anônima>()`
- L530 — parâmetro: `trigger`
- L530 — retorno da função: `<anônima>()`
- L547 — variável: `result`
- L551 — variável: `row`
- L566 — variável: `rows`
- L577 — variável: `row`

### [src/modules/sla/sla.router.ts](../src/modules/sla/sla.router.ts)

- L13 — variável: `slaPolicyRoutes`

### [src/modules/sla/sla.schema.ts](../src/modules/sla/sla.schema.ts)

- L4 — variável: `hourMinuteSchema`
- L6 — variável: `isoDateSchema`
- L8 — variável: `requiredText`
- L15 — variável: `createSlaPolicyVersionSchema`
- L70 — variável: `listSlaPolicyVersionsQuerySchema`
- L87 — variável: `slaVersionIdParamSchema`
- L94 — variável: `activateSlaPolicyVersionSchema`

### [src/modules/sla/sla.service.ts](../src/modules/sla/sla.service.ts)

- L40 — variável: `result`
- L64 — variável: `constraint`
- L82 — variável: `snapshot`
- L115 — parâmetro: `trx`
- L115 — retorno da função: `<anônima>()`
- L119 — variável: `write`
- L120 — variável: `previousSnapshot`
- L121 — variável: `versionRow`
- L134 — variável: `snapshot`
- L137 — variável: `response`
- L156 — variável: `error`
- L171 — variável: `{ rows, total }`
- L183 — variável: `snapshot`
- L204 — parâmetro: `trx`
- L204 — retorno da função: `<anônima>()`
- L207 — variável: `version`
- L218 — variável: `previousSnapshot`
- L219 — variável: `versionSnapshot`
- L222 — variável: `clock`
- L225 — variável: `snapshot`
- L228 — variável: `response`
- L249 — variável: `error`

### [src/modules/sla/sla.validation.ts](../src/modules/sla/sla.validation.ts)

- L26 — variável: `MIN_DEVELOPMENT_HOURS`
- L27 — variável: `MAX_DEVELOPMENT_HOURS`
- L28 — variável: `MIN_THRESHOLD_PERCENT`
- L29 — variável: `MAX_THRESHOLD_PERCENT`
- L41 — parâmetro: `statusCode`
- L100 — variável: `uf`
- L114 — variável: `seen`
- L116 — variável: `stage`
- L126 — variável: `stageKey`
- L132 — parâmetro: `stage`
- L132 — retorno da função: `<anônima>()`
- L139 — parâmetro: `stage`
- L139 — parâmetro: `stage`
- L139 — retorno da função: `<anônima>()`
- L139 — retorno da função: `<anônima>()`
- L147 — parâmetro: `target`
- L147 — retorno da função: `<anônima>()`
- L163 — parâmetro: `priorityId`
- L163 — retorno da função: `<anônima>()`
- L175 — parâmetro: `target`
- L175 — retorno da função: `<anônima>()`
- L175 — variável: `conflicts`
- L184 — variável: `stageKey`
- L190 — variável: `context`
- L191 — variável: `priorityId`
- L192 — variável: `present`
- L193 — parâmetro: `target`
- L193 — retorno da função: `<anônima>()`
- L208 — variável: `expectedCount`
- L209 — parâmetro: `stageKey`
- L209 — retorno da função: `<anônima>()`
- L221 — variável: `{ minHours, defaultHours, maxHours }`
- L236 — parâmetro: `interval`
- L236 — retorno da função: `<anônima>()`
- L236 — variável: `intervals`
- L247 — parâmetro: `holiday`
- L247 — retorno da função: `<anônima>()`
- L247 — variável: `holidays`
- L248 — variável: `scope`
- L258 — parâmetro: `interval`
- L258 — retorno da função: `<anônima>()`
- L258 — variável: `slots`
- L263 — parâmetro: `holiday`
- L263 — retorno da função: `<anônima>()`
- L263 — variável: `holidayKeys`
- L271 — variável: `timezone`
- L282 — variável: `seen`
- L284 — parâmetro: `trigger`
- L284 — retorno da função: `<anônima>()`
- L294 — variável: `key`
- L320 — variável: `stages`
- L321 — variável: `enabledStages`

### [src/modules/sla/slaAuditSource.ts](../src/modules/sla/slaAuditSource.ts)

- L37 — variável: `acaoDeSla`
- L51 — variável: `acao`
- L53 — variável: `ocorridoEm`
- L60 — variável: `protocolo`
- L62 — variável: `escritor`
- L63 — variável: `statusAnterior`
- L64 — variável: `statusNovo`
- L85 — retorno da função: `construirConsultaDeAuditoria()`
- L100 — parâmetro: `b`
- L100 — retorno da função: `<anônima>()`
- L125 — variável: `l`
- L126 — variável: `r`
- L133 — variável: `seguro`
- L134 — variável: `cobertura`
- L142 — variável: `observado`
- L143 — variável: `adaptado`
- L151 — variável: `extra`

### [src/modules/sla/slaConfigurationSource.ts](../src/modules/sla/slaConfigurationSource.ts)

- L75 — variável: `r`
- L77 — variável: `{ solicitacao, corte }`
- L78 — parâmetro: `x`
- L78 — retorno da função: `<anônima>()`
- L78 — variável: `exec`
- L83 — variável: `ciclo`
- L84 — parâmetro: `x`
- L84 — retorno da função: `<anônima>()`
- L84 — variável: `primeira`
- L85 — variável: `evento`
- L86 — parâmetro: `a`
- L86 — retorno da função: `<anônima>()`
- L89 — variável: `base`
- L92 — variável: `v`
- L99 — variável: `k`
- L102 — variável: `{ criacao, ativacoes }`
- L105 — variável: `ativacao`
- L113 — variável: `p`
- L125 — variável: `x`
- L133 — variável: `{ ativacao }`
- L154 — variável: `l`
- L174 — variável: `grade`
- L175 — variável: `h`
- L176 — parâmetro: `t`
- L176 — retorno da função: `<anônima>()`
- L184 — variável: `feriados`
- L185 — variável: `f`
- L186 — variável: `criacao`
- L199 — variável: `versao`
- L216 — variável: `corte`
- L218 — variável: `g`
- L222 — variável: `{ catalogo, modos }`
- L229 — parâmetro: `l`
- L229 — retorno da função: `<anônima>()`
- L230 — parâmetro: `l`
- L230 — retorno da função: `<anônima>()`
- L235 — parâmetro: `l`
- L235 — retorno da função: `<anônima>()`
- L271 — variável: `saida`
- L275 — variável: `r`
- L279 — variável: `v`
- L280 — variável: `a`
- L281 — variável: `versao`
- L282 — variável: `numeroVersao`
- L292 — variável: `versaoFisica`
- L306 — variável: `ativadaFisica`
- L307 — variável: `corteFisico`
- L308 — variável: `mesmaAtivacao`
- L312 — variável: `outraAtivacao`
- L323 — variável: `timezone`
- L326 — variável: `data`
- L327 — variável: `inicio`
- L351 — parâmetro: `m`
- L351 — variável: `metas`
- L352 — parâmetro: `x`
- L352 — retorno da função: `<anônima>()`
- L352 — variável: `habilitada`
- L371 — variável: `d`

### [src/modules/sla/slaCurrentProducer.ts](../src/modules/sla/slaCurrentProducer.ts)

- L26 — variável: `DEFAULT_VERIFICATION_INTERVAL_MS`
- L27 — variável: `DEFAULT_FAILURE_BASE_MS`
- L28 — variável: `DEFAULT_FAILURE_MAX_MS`
- L68 — variável: `positivo`
- L83 — variável: `verificationIntervalMs`
- L87 — variável: `failureBaseMs`
- L88 — variável: `failureMaxMs`
- L95 — parâmetro: `x`
- L95 — retorno da função: `<anônima>()`
- L101 — variável: `inicio`
- L102 — variável: `universo`
- L103 — variável: `materiais`
- L104 — parâmetro: `x`
- L104 — retorno da função: `<anônima>()`
- L108 — variável: `checked`
- L109 — variável: `reused`
- L110 — variável: `produced`
- L111 — variável: `indeterminate`
- L112 — variável: `rejected`
- L113 — variável: `failed`
- L115 — variável: `pedido`
- L117 — variável: `material`
- L118 — variável: `lookup`
- L133 — variável: `entrada`
- L154 — variável: `salvo`
- L180 — variável: `erro`
- L195 — variável: `semResultado`
- L218 — variável: `material`
- L236 — variável: `ids`
- L244 — variável: `maisRecente`
- L245 — variável: `linha`
- L246 — variável: `requestId`
- L249 — variável: `testemunhos`
- L250 — variável: `materiais`
- L251 — variável: `requestId`
- L252 — variável: `witness`
- L253 — variável: `linha`
- L261 — variável: `result`
- L262 — variável: `condition`
- L295 — variável: `witness`
- L296 — variável: `politica`
- L299 — variável: `politicaAtiva`
- L300 — variável: `estadoDaSolicitacao`
- L330 — variável: `entrada`
- L335 — variável: `r`
- L337 — variável: `valor`
- L338 — variável: `alvo`
- L340 — variável: `policyVersionId`
- L341 — variável: `determinado`
- L342 — variável: `knowledgeState`

### [src/modules/sla/slaCurrentProgress.repository.ts](../src/modules/sla/slaCurrentProgress.repository.ts)

- L21 — variável: `tabela`
- L22 — variável: `correnteMaisRecente`
- L27 — variável: `ms`
- L29 — variável: `n`
- L50 — variável: `agora`
- L51 — variável: `base`
- L72 — variável: `contagens`
- L79 — variável: `r`
- L98 — variável: `linhas`
- L110 — parâmetro: `l`
- L110 — retorno da função: `<anônima>()`
- L124 — variável: `r`
- L159 — variável: `agora`
- L160 — variável: `gravar`
- L161 — variável: `r`
- L173 — parâmetro: `id`
- L173 — retorno da função: `<anônima>()`
- L173 — variável: `pedidos`
- L174 — parâmetro: `id`
- L174 — retorno da função: `<anônima>()`
- L227 — variável: `falhou`
- L228 — parâmetro: `trx`
- L228 — retorno da função: `<anônima>()`
- L229 — variável: `atual`
- L233 — variável: `falhas`
- L234 — variável: `espera`
- L237 — variável: `dados`
- L247 — variável: `demandaCapturada`

### [src/modules/sla/slaCurrentResult.repository.ts](../src/modules/sla/slaCurrentResult.repository.ts)

- L40 — variável: `ms`
- L42 — variável: `n`
- L45 — variável: `int`
- L46 — variável: `text`
- L47 — variável: `obj`
- L51 — variável: `corte`
- L52 — variável: `evaluatedAt`
- L53 — variável: `validUntil`
- L83 — variável: `WITNESS_CATALOGO`
- L96 — variável: `WITNESS_PROJECTION`
- L140 — variável: `witness`
- L153 — parâmetro: `id`
- L153 — retorno da função: `<anônima>()`
- L155 — variável: `ids`
- L157 — variável: `r`
- L169 — variável: `intervalos`
- L170 — variável: `linhaTempo`
- L171 — variável: `testemunhos`
- L172 — variável: `row`
- L178 — variável: `instante`
- L182 — variável: `candidatos`
- L183 — parâmetro: `x`
- L183 — retorno da função: `<anônima>()`
- L185 — variável: `aplicavel`
- L186 — variável: `policy`
- L208 — variável: `row`
- L212 — variável: `result`
- L213 — variável: `witness`
- L214 — variável: `condition`
- L248 — parâmetro: `trx`
- L248 — retorno da função: `<anônima>()`
- L252 — variável: `witness`
- L255 — variável: `existente`
- L262 — variável: `dados`
- L285 — variável: `row`
- L291 — variável: `salvo`
- L295 — variável: `erro`
- L296 — variável: `code`

### [src/modules/sla/slaCurrentResult.ts](../src/modules/sla/slaCurrentResult.ts)

- L55 — variável: `keys`
- L56 — parâmetro: `k`
- L56 — retorno da função: `<anônima>()`
- L68 — variável: `{ result, now, witness }`
- L111 — variável: `policy`
- L112 — variável: `ttl`
- L114 — variável: `limite`
- L115 — variável: `marco`

### [src/modules/sla/slaCurrentRuntime.ts](../src/modules/sla/slaCurrentRuntime.ts)

- L50 — retorno da função: `startCurrentProducer()`
- L61 — parâmetro: `entrada`
- L61 — retorno da função: `<anônima>()`
- L62 — variável: `batch`
- L64 — parâmetro: `entrada`
- L64 — retorno da função: `<anônima>()`
- L74 — variável: `encerrado`
- L81 — variável: `execucao`
- L82 — variável: `indicadores`
- L89 — retorno da função: `<anônima>()`
- L90 — retorno da função: `<anônima>()`
- L92 — retorno da função: `<anônima>()`
- L98 — retorno da função: `schedule()`
- L100 — retorno da função: `<anônima>()`
- L104 — variável: `erro`
- L116 — retorno da função: `<anônima>()`

### [src/modules/sla/slaFactsAdapter.ts](../src/modules/sla/slaFactsAdapter.ts)

- L82 — variável: `r`
- L85 — variável: `c`
- L91 — parâmetro: `j`
- L91 — retorno da função: `<anônima>()`
- L93 — parâmetro: `j`
- L93 — retorno da função: `<anônima>()`
- L102 — variável: `r`
- L144 — parâmetro: `a`
- L144 — parâmetro: `b`
- L144 — retorno da função: `<anônima>()`

### [src/modules/sla/slaOperationalEvaluation.ts](../src/modules/sla/slaOperationalEvaluation.ts)

- L140 — retorno da função: `normalizar()`
- L141 — variável: `a`
- L152 — parâmetro: `r`
- L152 — retorno da função: `<anônima>()`
- L152 — variável: `provas`
- L154 — parâmetro: `o`
- L154 — retorno da função: `<anônima>()`
- L154 — variável: `observacoes`
- L155 — variável: `c`
- L160 — parâmetro: `a`
- L160 — retorno da função: `<anônima>()`
- L164 — variável: `r`
- L191 — variável: `n`
- L195 — retorno da função: `interpretar()`
- L202 — variável: `{ solicitacao, corte }`
- L203 — variável: `grade`
- L204 — variável: `{ catalogo, modos }`
- L222 — parâmetro: `d`
- L222 — retorno da função: `<anônima>()`
- L228 — variável: `entradas`
- L229 — variável: `f`
- L230 — variável: `c`
- L246 — parâmetro: `a`
- L246 — parâmetro: `b`
- L246 — retorno da função: `<anônima>()`
- L247 — variável: `suporteAte`
- L249 — variável: `[i, { status, inicio }]`
- L250 — variável: `fim`
- L252 — variável: `modo`
- L261 — parâmetro: `l`
- L261 — retorno da função: `<anônima>()`
- L271 — variável: `evidencia`
- L272 — variável: `contexto`
- L291 — variável: `l`
- L309 — variável: `trajeto`
- L317 — retorno da função: `identificar()`
- L318 — variável: `{ solicitacao, corte }`
- L319 — variável: `prova`
- L328 — variável: `p`
- L356 — variável: `derivada`
- L360 — variável: `eventos`
- L361 — parâmetro: `a`
- L361 — retorno da função: `<anônima>()`
- L364 — parâmetro: `a`
- L364 — retorno da função: `<anônima>()`
- L365 — parâmetro: `a`
- L365 — retorno da função: `<anônima>()`
- L368 — parâmetro: `x`
- L368 — retorno da função: `<anônima>()`
- L368 — variável: `exec`
- L370 — variável: `janela`
- L372 — variável: `ids`
- L373 — variável: `fechamento`
- L374 — parâmetro: `a`
- L374 — retorno da função: `<anônima>()`
- L377 — variável: `prioridade`
- L378 — parâmetro: `a`
- L378 — retorno da função: `<anônima>()`
- L384 — parâmetro: `a`
- L384 — retorno da função: `<anônima>()`
- L399 — retorno da função: `associar()`
- L405 — variável: `{ solicitacao, corte, instanteDaAquisicao }`
- L406 — variável: `{ p, exec, janela, execucoes }`
- L407 — parâmetro: `x`
- L407 — retorno da função: `<anônima>()`
- L407 — variável: `ciclos`
- L408 — variável: `pausas`
- L416 — parâmetro: `l`
- L416 — retorno da função: `<anônima>()`
- L418 — variável: `adquiridas`
- L419 — parâmetro: `x`
- L419 — retorno da função: `<anônima>()`
- L419 — variável: `porId`
- L421 — parâmetro: `{ suspensao, evidencias }`
- L421 — retorno da função: `<anônima>()`
- L421 — variável: `suspensoes`
- L422 — parâmetro: `x`
- L422 — retorno da função: `<anônima>()`
- L424 — variável: `prova`
- L445 — variável: `associacao`
- L459 — parâmetro: `a`
- L459 — retorno da função: `<anônima>()`
- L460 — parâmetro: `l`
- L460 — retorno da função: `<anônima>()`
- L468 — variável: `{ solicitacao, corte, instanteDaAquisicao }`
- L469 — variável: `ctx`
- L475 — variável: `escopo`
- L476 — variável: `{ p, identidade, exec, janela, fechamento }`
- L478 — variável: `config`
- L492 — variável: `calendario`
- L493 — variável: `fatos`
- L494 — variável: `{ trajeto, interpretacoes, grade, suporteAte }`
- L495 — variável: `ultimo`
- L499 — variável: `{ etapa, contexto }`
- L502 — parâmetro: `t`
- L502 — retorno da função: `<anônima>()`
- L506 — parâmetro: `s`
- L506 — retorno da função: `<anônima>()`
- L508 — variável: `associacao`
- L509 — variável: `consumo`
- L518 — parâmetro: `s`
- L518 — retorno da função: `<anônima>()`
- L524 — variável: `metas`
- L528 — parâmetro: `x`
- L528 — retorno da função: `<anônima>()`
- L531 — parâmetro: `x`
- L531 — retorno da função: `<anônima>()`
- L552 — variável: `base`
- L561 — variável: `avaliacao`
- L579 — variável: `previsao`
- L634 — variável: `isolamento`
- L637 — parâmetro: `trx`
- L637 — retorno da função: `<anônima>()`
- L639 — parâmetro: `trx`
- L639 — retorno da função: `<anônima>()`
- L643 — variável: `erro`

### [src/modules/sla/slaPause.controller.ts](../src/modules/sla/slaPause.controller.ts)

- L9 — variável: `parsed`
- L16 — variável: `getSlaPauseState`
- L17 — variável: `response`
- L25 — variável: `pauseSla`
- L26 — variável: `parsed`
- L31 — variável: `response`
- L40 — variável: `resumeSla`
- L41 — variável: `parsed`
- L46 — variável: `response`

### [src/modules/sla/slaPause.repository.ts](../src/modules/sla/slaPause.repository.ts)

- L9 — variável: `SYSTEM_RESUME_NOTE`
- L13 — variável: `dbBigIntStringSchema`
- L15 — parâmetro: `value`
- L15 — retorno da função: `<anônima>()`
- L17 — variável: `dbTimestampSchema`
- L19 — variável: `slaRequestRowSchema`
- L42 — variável: `slaPauseRowSchema`
- L101 — variável: `parsed`
- L109 — variável: `parsed`
- L131 — variável: `parsed`
- L133 — variável: `statusAtPause`
- L176 — variável: `row`
- L225 — variável: `locked`
- L235 — retorno da função: `pauseQuery()`
- L236 — variável: `query`
- L270 — variável: `rows`
- L286 — variável: `rows`
- L299 — variável: `row`
- L311 — variável: `row`
- L329 — variável: `rows`
- L343 — variável: `pauseId`
- L348 — variável: `inserted`
- L354 — variável: `error`
- L367 — variável: `rows`
- L410 — variável: `locked`
- L418 — variável: `open`
- L421 — variável: `request`
- L427 — variável: `closed`

### [src/modules/sla/slaPause.router.ts](../src/modules/sla/slaPause.router.ts)

- L7 — variável: `slaRoutes`

### [src/modules/sla/slaPause.schema.ts](../src/modules/sla/slaPause.schema.ts)

- L4 — variável: `slaProtocolParamsSchema`
- L8 — variável: `pauseSlaSchema`
- L36 — parâmetro: `ctx`
- L36 — parâmetro: `data`
- L36 — retorno da função: `<anônima>()`
- L46 — variável: `resumeSlaSchema`

### [src/modules/sla/slaPause.service.ts](../src/modules/sla/slaPause.service.ts)

- L25 — variável: `MINUTE_IN_MILLISECONDS`
- L46 — variável: `durationMinutes`
- L65 — variável: `summary`
- L66 — parâmetro: `pause`
- L66 — retorno da função: `<anônima>()`
- L66 — variável: `current`
- L88 — variável: `normalizedProtocol`
- L89 — variável: `request`
- L95 — variável: `hasCustody`
- L117 — variável: `request`
- L118 — variável: `pauses`
- L129 — variável: `request`
- L131 — parâmetro: `trx`
- L131 — retorno da função: `<anônima>()`
- L132 — variável: `locked`
- L145 — variável: `open`
- L150 — variável: `created`
- L175 — variável: `pauses`
- L187 — variável: `request`
- L189 — parâmetro: `trx`
- L189 — retorno da função: `<anônima>()`
- L190 — variável: `locked`
- L195 — variável: `open`
- L200 — variável: `closed`
- L223 — variável: `pauses`

### [src/modules/sla/slaPause.ts](../src/modules/sla/slaPause.ts)

- L31 — variável: `pause`
- L33 — variável: `startedAt`
- L53 — variável: `nowMillis`
- L56 — parâmetro: `pause`
- L56 — retorno da função: `<anônima>()`
- L57 — variável: `start`
- L58 — variável: `rawEnd`
- L66 — parâmetro: `interval`
- L67 — parâmetro: `left`
- L67 — parâmetro: `right`
- L67 — retorno da função: `<anônima>()`
- L73 — variável: `interval`
- L74 — variável: `last`
- L92 — variável: `merged`
- L93 — variável: `pausedMilliseconds`
- L94 — parâmetro: `interval`
- L94 — parâmetro: `total`
- L94 — retorno da função: `<anônima>()`

### [src/modules/sla/slaPublication.repository.ts](../src/modules/sla/slaPublication.repository.ts)

- L19 — variável: `tabela`
- L30 — variável: `grants`
- L44 — retorno da função: `autorizadas()`
- L45 — variável: `escopo`
- L47 — variável: `q`
- L56 — parâmetro: `r`
- L56 — retorno da função: `<anônima>()`
- L70 — variável: `escopo`
- L74 — variável: `query`
- L84 — parâmetro: `l`
- L84 — retorno da função: `<anônima>()`
- L112 — parâmetro: `i`
- L112 — retorno da função: `<anônima>()`
- L112 — variável: `ids`
- L121 — variável: `testemunhos`
- L122 — variável: `porSolicitacao`
- L123 — variável: `linha`
- L124 — variável: `requestId`
- L125 — variável: `witness`
- L127 — variável: `result`
- L128 — variável: `lista`
- L151 — retorno da função: `comPosicao()`
- L162 — variável: `iniciou`
- L165 — parâmetro: `trx`
- L165 — retorno da função: `<anônima>()`
- L166 — variável: `acesso`
- L176 — variável: `linha`
- L179 — variável: `retorno`
- L185 — variável: `erro`

### [src/modules/sla/slaPublication.ts](../src/modules/sla/slaPublication.ts)

- L56 — parâmetro: `espera`
- L56 — parâmetro: `executar`
- L56 — retorno da função: `<anônima>()`
- L57 — retorno da função: `<anônima>()`
- L57 — variável: `timer`
- L60 — retorno da função: `<anônima>()`
- L63 — retorno da função: `<anônima>()`
- L63 — variável: `hash`
- L78 — retorno da função: `projetarCorrente()`
- L86 — variável: `r`
- L87 — parâmetro: `x`
- L87 — retorno da função: `<anônima>()`
- L91 — variável: `linha`
- L105 — variável: `resultado`
- L128 — retorno da função: `registrar()`
- L138 — variável: `grupos`
- L139 — variável: `l`
- L140 — variável: `id`
- L141 — variável: `grupo`
- L146 — variável: `[id, g]`
- L148 — variável: `id`
- L149 — variável: `a`
- L150 — variável: `b`
- L152 — variável: `impacto`
- L153 — variável: `versao`
- L154 — variável: `ultima`
- L155 — variável: `inicio`
- L175 — retorno da função: `abrirPublicacao()`
- L186 — variável: `id`
- L188 — variável: `encerrada`
- L189 — retorno da função: `programar()`
- L193 — retorno da função: `<anônima>()`
- L197 — retorno da função: `emitir()`
- L199 — parâmetro: `_trx`
- L199 — parâmetro: `acesso`
- L199 — parâmetro: `estado`
- L199 — retorno da função: `<anônima>()`
- L199 — variável: `lote`
- L200 — variável: `agora`
- L202 — parâmetro: `a`
- L202 — retorno da função: `<anônima>()`
- L205 — variável: `resultado`
- L207 — parâmetro: `a`
- L207 — retorno da função: `<anônima>()`
- L209 — parâmetro: `a`
- L209 — retorno da função: `<anônima>()`
- L212 — parâmetro: `a`
- L212 — retorno da função: `<anônima>()`
- L212 — variável: `porId`
- L215 — variável: `c`
- L220 — variável: `recibo`
- L221 — parâmetro: `k`
- L221 — retorno da função: `<anônima>()`
- L223 — variável: `k`
- L228 — variável: `a`
- L230 — retorno da função: `publicar()`
- L242 — parâmetro: `acesso`
- L242 — parâmetro: `estado`
- L242 — parâmetro: `trx`
- L242 — retorno da função: `<anônima>()`
- L242 — variável: `snapshot`
- L243 — variável: `itens`
- L244 — parâmetro: `i`
- L244 — retorno da função: `<anônima>()`
- L244 — variável: `autorizados`
- L245 — variável: `correntes`
- L247 — variável: `vistos`
- L248 — variável: `i`
- L249 — variável: `k`
- L253 — variável: `valor`
- L257 — parâmetro: `a`
- L257 — parâmetro: `b`
- L257 — retorno da função: `<anônima>()`
- L262 — variável: `agora`
- L264 — parâmetro: `x`
- L264 — retorno da função: `<anônima>()`
- L264 — variável: `ids`
- L265 — variável: `pagina`
- L266 — parâmetro: `a`
- L266 — retorno da função: `<anônima>()`
- L266 — variável: `primeira`
- L268 — parâmetro: `l`
- L268 — retorno da função: `<anônima>()`
- L276 — retorno da função: `confirmar()`
- L278 — parâmetro: `_trx`
- L278 — parâmetro: `estado`
- L278 — retorno da função: `<anônima>()`
- L279 — variável: `antes`
- L280 — parâmetro: `a`
- L280 — retorno da função: `<anônima>()`
- L287 — retorno da função: `<anônima>()`
- L288 — retorno da função: `fechar()`

### [src/modules/sla/slaQueueWebSocket.contract.ts](../src/modules/sla/slaQueueWebSocket.contract.ts)

- L4 — variável: `SLA_QUEUE_WS_PATH`
- L6 — variável: `SLA_QUEUE_WS_PROTOCOL`
- L7 — variável: `SLA_QUEUE_CONTRACT_VERSION`
- L65 — variável: `slaQueueClientMessageSchema`

### [src/modules/sla/slaQueueWebSocket.ts](../src/modules/sla/slaQueueWebSocket.ts)

- L31 — variável: `MAX_CLIENT_PAYLOAD_BYTES`
- L32 — variável: `HEARTBEAT_INTERVAL_MS`
- L33 — variável: `WS_CLOSE_SESSION_REVOKED`
- L34 — variável: `WS_CLOSE_ACCESS_REVOKED`
- L83 — parâmetro: `protocol`
- L83 — retorno da função: `<anônima>()`
- L88 — variável: `protocols`
- L89 — variável: `window`
- L90 — variável: `protocol`
- L92 — variável: `sorted`
- L107 — parâmetro: `id`
- L107 — retorno da função: `<anônima>()`
- L115 — variável: `protocols`
- L116 — variável: `id`
- L117 — variável: `protocol`
- L138 — variável: `connection`
- L139 — variável: `agora`
- L140 — variável: `agendar`
- L142 — parâmetro: `error`
- L142 — retorno da função: `<anônima>()`
- L144 — variável: `wss`
- L147 — parâmetro: `protocols`
- L147 — retorno da função: `<anônima>()`
- L150 — variável: `clients`
- L151 — variável: `observers`
- L170 — variável: `state`
- L174 — variável: `observer`
- L185 — variável: `current`
- L188 — variável: `publication`
- L191 — parâmetro: `aviso`
- L191 — retorno da função: `<anônima>()`
- L200 — retorno da função: `<anônima>()`
- L207 — variável: `principal`
- L215 — variável: `permissions`
- L219 — variável: `scope`
- L228 — variável: `error`
- L247 — parâmetro: `trx`
- L247 — retorno da função: `<anônima>()`
- L260 — variável: `requestIds`
- L261 — variável: `pending`
- L262 — variável: `id`
- L265 — variável: `authorized`
- L266 — variável: `changed`
- L273 — variável: `[receipt, pending]`
- L274 — variável: `protocols`
- L296 — variável: `observer`
- L298 — variável: `requestIds`
- L300 — variável: `socket`
- L301 — variável: `state`
- L304 — retorno da função: `<anônima>()`
- L308 — variável: `authorized`
- L314 — variável: `protocols`
- L317 — variável: `existing`
- L374 — variável: `parsed`
- L386 — variável: `observer`
- L396 — retorno da função: `<anônima>()`
- L402 — parâmetro: `candidate`
- L402 — retorno da função: `<anônima>()`
- L402 — variável: `known`
- L416 — variável: `efetivada`
- L418 — variável: `candidate`
- L419 — variável: `other`
- L434 — variável: `candidate`
- L435 — variável: `other`
- L436 — retorno da função: `<anônima>()`
- L455 — variável: `error`
- L460 — variável: `handleUpgrade`
- L463 — variável: `origin`
- L476 — variável: `token`
- L482 — variável: `principal`
- L492 — variável: `permissions`
- L496 — variável: `scope`
- L497 — variável: `ipAddress`
- L508 — parâmetro: `webSocket`
- L508 — retorno da função: `<anônima>()`
- L520 — variável: `observer`
- L523 — retorno da função: `<anônima>()`
- L527 — parâmetro: `isBinary`
- L527 — parâmetro: `raw`
- L527 — retorno da função: `<anônima>()`
- L533 — retorno da função: `<anônima>()`
- L539 — retorno da função: `<anônima>()`
- L540 — retorno da função: `<anônima>()`
- L549 — retorno da função: `<anônima>()`
- L553 — variável: `error`
- L554 — variável: `statusCode`
- L560 — variável: `unregisterUpgrade`
- L562 — retorno da função: `<anônima>()`
- L562 — variável: `heartbeat`
- L563 — variável: `socket`
- L564 — variável: `state`
- L579 — variável: `closed`
- L591 — variável: `pendingObservers`
- L593 — variável: `observer`
- L595 — variável: `socket`
- L598 — variável: `socket`
- L600 — parâmetro: `resolve`
- L600 — retorno da função: `<anônima>()`
- L601 — retorno da função: `<anônima>()`

### [src/modules/sla/slaRequestContext.ts](../src/modules/sla/slaRequestContext.ts)

- L48 — variável: `ms`
- L50 — variável: `t`
- L132 — variável: `criadaEm`

### [src/modules/sla/slaSuspensionSource.ts](../src/modules/sla/slaSuspensionSource.ts)

- L55 — variável: `ms`
- L57 — variável: `t`
- L91 — variável: `inicio`
- L92 — variável: `criacao`
- L96 — variável: `fimOriginal`
- L101 — variável: `fim`
- L103 — variável: `aberta`
- L143 — parâmetro: `j`
- L143 — retorno da função: `<anônima>()`
- L152 — parâmetro: `a`
- L152 — parâmetro: `b`
- L152 — retorno da função: `<anônima>()`
- L162 — variável: `l`
- L163 — variável: `m`
- L171 — parâmetro: `x`
- L171 — retorno da função: `<anônima>()`
- L175 — variável: `semAtestacao`
- L176 — parâmetro: `j`
- L176 — retorno da função: `<anônima>()`

### [src/modules/sla/slaTemporalProjection.ts](../src/modules/sla/slaTemporalProjection.ts)

- L30 — variável: `jornada`
- L33 — variável: `restante`
- L34 — variável: `intervalos`
- L35 — variável: `[indice, j]`
- L36 — variável: `duracao`
- L41 — variável: `marco`
- L44 — variável: `validaAte`

### [src/modules/users/users.controller.ts](../src/modules/users/users.controller.ts)

- L22 — variável: `id`
- L36 — variável: `id`
- L37 — variável: `permissions`
- L41 — variável: `getUserMetrics`
- L42 — variável: `metrics`
- L47 — variável: `listAssignableProfessionals`
- L51 — variável: `parsed`
- L57 — variável: `professionals`
- L64 — variável: `listUsers`
- L65 — variável: `parsed`
- L71 — variável: `users`
- L76 — variável: `createUser`
- L77 — variável: `parsed`
- L80 — variável: `{ message, fields }`
- L84 — variável: `created`
- L89 — variável: `updateUser`
- L90 — variável: `parsed`
- L93 — variável: `{ message, fields }`
- L97 — variável: `updated`
- L107 — variável: `getUser`
- L108 — variável: `user`
- L113 — variável: `changeUserStatus`
- L114 — variável: `parsed`
- L120 — variável: `updated`
- L130 — variável: `resetUserPassword`
- L131 — variável: `reset`
- L140 — variável: `getMyProfile`
- L141 — variável: `profile`
- L152 — variável: `updateMyProfile`
- L153 — variável: `actor`
- L168 — variável: `parsed`
- L174 — variável: `updated`

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

- L41 — variável: `PROFILE_LOOKUP_COLUMNS`
- L67 — variável: `{ queryable = db, shouldLockForShare = false }`
- L68 — variável: `query`
- L105 — variável: `conn`
- L106 — variável: `rows`
- L116 — parâmetro: `row`
- L116 — retorno da função: `<anônima>()`
- L130 — variável: `row`
- L172 — variável: `inserted`
- L182 — variável: `row`
- L216 — variável: `corporateEmail`
- L220 — variável: `hasRequester`
- L285 — variável: `user`
- L302 — variável: `[requester, professional]`
- L334 — retorno da função: `<anônima>()`
- L367 — variável: `updated`
- L378 — variável: `adopted`
- L415 — variável: `specialties`
- L416 — variável: `attendedCategoryIds`
- L419 — variável: `updated`
- L457 — retorno da função: `baseQuery()`
- L460 — parâmetro: `builder`
- L460 — retorno da função: `<anônima>()`
- L465 — variável: `escapedSearch`
- L466 — parâmetro: `inner`
- L466 — retorno da função: `<anônima>()`
- L476 — variável: `countRows`
- L479 — variável: `total`
- L481 — variável: `rows`
- L499 — parâmetro: `row`
- L499 — retorno da função: `<anônima>()`
- L522 — variável: `updated`
- L543 — variável: `updated`
- L559 — variável: `rows`
- L561 — retorno da função: `<anônima>()`
- L573 — parâmetro: `row`
- L573 — retorno da função: `<anônima>()`
- L594 — variável: `updated`
- L623 — variável: `row`
- L633 — variável: `assignableProfileIds`
- L636 — variável: `query`
- L648 — variável: `rows`
- L662 — variável: `categoryMap`
- L663 — variável: `categories`
- L666 — variável: `cat`
- L674 — parâmetro: `row`
- L674 — retorno da função: `<anônima>()`
- L674 — variável: `professionalIds`
- L675 — variável: `counts`
- L680 — variável: `countByProfessional`
- L681 — variável: `c`
- L685 — parâmetro: `row`
- L685 — retorno da função: `<anônima>()`
- L688 — variável: `part`
- L689 — variável: `id`
- L691 — variável: `name`
- L710 — variável: `fetchUserMetrics`
- L711 — variável: `result`
- L745 — variável: `existing`
- L750 — variável: `next`
- L768 — variável: `anon`
- L802 — retorno da função: `findRequesterByUserId()`

### [src/modules/users/users.router.ts](../src/modules/users/users.router.ts)

- L18 — variável: `usersRoutes`

### [src/modules/users/users.schema.ts](../src/modules/users/users.schema.ts)

- L14 — variável: `professionalSchema`
- L23 — variável: `requesterSchema`
- L31 — variável: `profileIdSchema`
- L37 — variável: `createUserSchema`
- L48 — variável: `listUsersQuerySchema`
- L69 — variável: `listAssignableProfessionalsQuerySchema`
- L80 — variável: `requesterPatchSchema`
- L87 — variável: `changeUserStatusSchema`
- L91 — variável: `updateUserSchema`
- L100 — parâmetro: `ctx`
- L100 — parâmetro: `value`
- L100 — retorno da função: `<anônima>()`

### [src/modules/users/users.service.ts](../src/modules/users/users.service.ts)

- L45 — variável: `AVATAR_DIR`
- L47 — variável: `CHANGE_ORIGIN_ADMIN`
- L50 — variável: `CODE_ACCOUNT_OUT_OF_AUTHORITY`
- L51 — variável: `CODE_ROOT_ACCOUNT_PROTECTED`
- L52 — variável: `CODE_SELF_MANAGEMENT_FORBIDDEN`
- L53 — variável: `CODE_PROFILE_INACTIVE`
- L54 — variável: `CODE_USER_MANAGE_REQUIRED`
- L55 — variável: `CODE_PROFESSIONAL_PROFILE_NOT_ASSIGNABLE`
- L56 — variável: `CODE_USER_HAS_OPEN_ASSIGNMENTS`
- L75 — variável: `shouldHaveExtension`
- L101 — variável: `id`
- L110 — variável: `id`
- L119 — variável: `actorUser`
- L134 — variável: `actorUser`
- L166 — variável: `assignedProtocols`
- L201 — variável: `targetGrants`
- L228 — variável: `profileGrants`
- L248 — variável: `profile`
- L270 — variável: `requesterUserId`
- L279 — variável: `getUserMetrics`
- L291 — variável: `profile`
- L298 — variável: `actorAuthority`
- L301 — variável: `profileId`
- L303 — variável: `temporaryPassword`
- L304 — variável: `passwordHash`
- L311 — parâmetro: `trx`
- L311 — retorno da função: `<anônima>()`
- L312 — variável: `currentProfile`
- L326 — variável: `needsProfessionalExtension`
- L331 — variável: `created`
- L360 — variável: `error`
- L389 — variável: `id`
- L393 — variável: `user`
- L398 — variável: `actorAuthority`
- L403 — parâmetro: `trx`
- L403 — retorno da função: `<anônima>()`
- L432 — variável: `id`
- L436 — variável: `user`
- L441 — variável: `actorAuthority`
- L444 — variável: `temporaryPassword`
- L445 — variável: `passwordHash`
- L449 — parâmetro: `trx`
- L449 — retorno da função: `<anônima>()`
- L504 — variável: `row`
- L509 — variável: `isAssignable`
- L545 — variável: `userId`
- L557 — variável: `user`
- L566 — variável: `snapshot`
- L567 — variável: `previousValue`
- L574 — parâmetro: `trx`
- L574 — retorno da função: `<anônima>()`
- L586 — variável: `changesAdministrativeFields`
- L593 — variável: `canManageAccounts`
- L594 — parâmetro: `permission`
- L594 — retorno da função: `<anônima>()`
- L627 — variável: `url`
- L630 — variável: `url`
- L660 — variável: `saved`
- L661 — variável: `attachment`
- L669 — variável: `key`
- L670 — variável: `storagePath`
- L671 — retorno da função: `<anônima>()`
- L688 — variável: `id`
- L692 — variável: `target`
- L697 — variável: `actorAuthority`
- L704 — variável: `profile`
- L715 — variável: `before`
- L718 — parâmetro: `trx`
- L718 — retorno da função: `<anônima>()`
- L719 — variável: `sourceProfile`
- L726 — variável: `destinationProfileId`
- L727 — variável: `destinationProfile`
- L740 — variável: `needsProfessionalExtension`
- L754 — variável: `fullName`
- L755 — variável: `corporateEmail`
- L771 — variável: `fullName`
- L772 — variável: `corporateEmail`
- L792 — variável: `error`
- L801 — variável: `updated`
- L805 — variável: `isUpdatedProfileAssignable`
- L806 — variável: `professional`

### [src/router.ts](../src/router.ts)

- L24 — variável: `router`

### [src/server.ts](../src/server.ts)

- L7 — variável: `PORT`
- L10 — parâmetro: `e`
- L10 — retorno da função: `<anônima>()`
- L12 — variável: `appServer`
- L22 — variável: `stopOperationExecutor`
- L24 — variável: `shutdown`
- L25 — retorno da função: `<anônima>()`
- L29 — retorno da função: `<anônima>()`

### [src/shared/access/accountAuthority.ts](../src/shared/access/accountAuthority.ts)

- L29 — parâmetro: `grant`
- L29 — retorno da função: `<anônima>()`
- L29 — variável: `actorCustodyByKey`
- L31 — parâmetro: `grant`
- L31 — retorno da função: `<anônima>()`
- L32 — variável: `actorCustody`

### [src/shared/access/assignability.ts](../src/shared/access/assignability.ts)

- L12 — variável: `CODE_ASSIGNEE_NOT_ASSIGNABLE`
- L15 — variável: `CODE_ASSIGNEE_IS_REQUESTER`
- L56 — variável: `ASSIGNABILITY_FLAGS`
- L87 — retorno da função: `<anônima>()`
- L87 — variável: `placeholders`
- L98 — parâmetro: `stage`
- L98 — retorno da função: `<anônima>()`
- L98 — variável: `predicates`
- L105 — parâmetro: `{ stage, predicate }`
- L105 — retorno da função: `<anônima>()`
- L109 — parâmetro: `{ predicate }`
- L109 — retorno da função: `<anônima>()`
- L117 — variável: `{ queryable = db, stage }`
- L119 — variável: `predicate`
- L121 — variável: `rows`
- L126 — parâmetro: `row`
- L126 — retorno da função: `<anônima>()`
- L134 — variável: `{ queryable = db }`
- L135 — variável: `predicate`
- L136 — variável: `row`
- L155 — variável: `{ queryable = db, requireFlag = false, requireActive = false }`
- L156 — variável: `keys`
- L157 — variável: `predicate`
- L159 — variável: `query`
- L170 — variável: `row`

### [src/shared/access/currentMapping.ts](../src/shared/access/currentMapping.ts)

- L15 — variável: `CURRENT_MAPPING_ASSIGNEE_JOIN`

### [src/shared/access/custody.ts](../src/shared/access/custody.ts)

- L60 — variável: `custody`
- L63 — variável: `validResponsibleIds`
- L64 — parâmetro: `userId`
- L76 — parâmetro: `permission`
- L76 — retorno da função: `<anônima>()`
- L99 — variável: `custody`

### [src/shared/access/permissionActor.ts](../src/shared/access/permissionActor.ts)

- L20 — variável: `id`
- L41 — variável: `actor`
- L42 — variável: `name`

### [src/shared/access/portalSections.ts](../src/shared/access/portalSections.ts)

- L10 — variável: `PORTAL_SECTION_READ_KEY`

### [src/shared/access/publicIdentity.ts](../src/shared/access/publicIdentity.ts)

- L5 — variável: `PUBLIC_IDENTITY_ERROR`
- L8 — variável: `ANONYMOUS_AUTHOR_ID`
- L22 — variável: `nameOk`
- L23 — variável: `emailOk`

### [src/shared/access/requestAccess.ts](../src/shared/access/requestAccess.ts)

- L35 — variável: `id`
- L51 — parâmetro: `permission`
- L51 — retorno da função: `<anônima>()`
- L60 — variável: `custody`
- L85 — variável: `responsibleIds`
- L86 — parâmetro: `value`
- L86 — retorno da função: `<anônima>()`
- L87 — parâmetro: `value`
- L87 — retorno da função: `<anônima>()`
- L117 — variável: `requesterUserId`
- L139 — parâmetro: `trx`
- L139 — retorno da função: `<anônima>()`

### [src/shared/attachments/attachmentRules.ts](../src/shared/attachments/attachmentRules.ts)

- L13 — variável: `MEGABYTE`
- L15 — variável: `MAX_CONVERSATION_DOCUMENT_BYTES`
- L16 — variável: `MAX_CONVERSATION_IMAGE_BYTES`
- L17 — variável: `MAX_CONVERSATION_MESSAGE_BYTES`
- L18 — variável: `MAX_CONVERSATION_ATTACHMENTS_PER_MESSAGE`
- L19 — variável: `MAX_REQUEST_ATTACHMENTS`
- L22 — variável: `CONVERSATION_MIME_BY_EXTENSION`
- L41 — variável: `IMAGE_ATTACHMENT_MIME_TYPES`
- L48 — variável: `CONVERSATION_ATTACHMENT_FORMATS_MESSAGE`
- L51 — variável: `OLE2_SIGNATURE`
- L52 — variável: `ZIP_SIGNATURE`
- L53 — variável: `PNG_SIGNATURE`
- L54 — variável: `JPEG_SIGNATURE`
- L56 — variável: `ZIP_BASED_EXTENSIONS`
- L57 — variável: `OLE2_EXTENSIONS`
- L77 — variável: `byte`
- L98 — variável: `withoutBom`
- L120 — variável: `header`
- L139 — variável: `extension`
- L140 — variável: `allowedMimes`
- L167 — variável: `totalBytes`
- L169 — variável: `file`
- L170 — variável: `extension`
- L180 — variável: `maxBytes`

### [src/shared/audit/accessDenied.ts](../src/shared/audit/accessDenied.ts)

- L21 — parâmetro: `trx`
- L21 — retorno da função: `<anônima>()`

### [src/shared/audit/auditCatalog.ts](../src/shared/audit/auditCatalog.ts)

- L13 — variável: `auditCatalog`
- L160 — parâmetro: `action`
- L160 — retorno da função: `<anônima>()`

### [src/shared/audit/auditLogger.ts](../src/shared/audit/auditLogger.ts)

- L48 — variável: `row`
- L123 — variável: `isStatusTransition`
- L125 — variável: `[statusId, previousStatusId]`
- L135 — variável: `actorProfile`
- L137 — variável: `rows`
- L161 — variável: `row`

### [src/shared/audit/statusAuditActions.ts](../src/shared/audit/statusAuditActions.ts)

- L7 — variável: `STATUS_AUDIT_ACTIONS`
- L17 — parâmetro: `action`
- L17 — retorno da função: `<anônima>()`

### [src/shared/audit/statusTransition.ts](../src/shared/audit/statusTransition.ts)

- L3 — variável: `requestStatusTransitionActions`
- L12 — variável: `requestStatusTransitionActionSet`

### [src/shared/cache/appCache.ts](../src/shared/cache/appCache.ts)

- L12 — retorno da função: `<anônima>()`

### [src/shared/cache/ttlCache.ts](../src/shared/cache/ttlCache.ts)

- L55 — variável: `now`
- L56 — retorno da função: `<anônima>()`
- L56 — variável: `isEnabled`
- L58 — variável: `entries`
- L59 — variável: `inFlight`
- L63 — variável: `epoch`
- L66 — variável: `removedEntry`
- L67 — variável: `removedInFlight`
- L85 — variável: `currentTime`
- L86 — variável: `entry`
- L96 — variável: `pending`
- L102 — variável: `startEpoch`
- L104 — parâmetro: `value`
- L104 — retorno da função: `<anônima>()`
- L105 — variável: `shouldCache`
- L113 — retorno da função: `<anônima>()`
- L129 — variável: `keys`
- L131 — variável: `key`

### [src/shared/catalog/baseProfiles.ts](../src/shared/catalog/baseProfiles.ts)

- L33 — variável: `entry`
- L47 — parâmetro: `key`
- L47 — retorno da função: `<anônima>()`
- L52 — parâmetro: `entry`
- L52 — retorno da função: `<anônima>()`
- L154 — parâmetro: `profile`
- L154 — retorno da função: `<anônima>()`
- L154 — variável: `rootProfiles`
- L160 — variável: `seenNames`
- L162 — variável: `profile`
- L168 — variável: `seenKeys`
- L170 — variável: `grant`

### [src/shared/catalog/fieldCatalog.ts](../src/shared/catalog/fieldCatalog.ts)

- L6 — variável: `FIELD_KEYS`
- L162 — variável: `value`
- L164 — variável: `date`

### [src/shared/catalog/permissionCatalog.ts](../src/shared/catalog/permissionCatalog.ts)

- L12 — variável: `CUSTODIES`
- L37 — variável: `PERMISSION_CATALOG`
- L320 — variável: `ASSIGNABILITY_PREDICATES`
- L325 — variável: `DEFINITION_BY_KEY`
- L326 — parâmetro: `entry`
- L326 — retorno da função: `<anônima>()`
- L329 — variável: `ORDER_BY_KEY`
- L330 — parâmetro: `entry`
- L330 — parâmetro: `index`
- L330 — retorno da função: `<anônima>()`
- L334 — variável: `entry`
- L377 — variável: `seen`
- L380 — variável: `grant`
- L381 — variável: `entry`
- L409 — variável: `permission`
- L410 — variável: `dependency`
- L417 — parâmetro: `left`
- L417 — parâmetro: `right`
- L417 — retorno da função: `<anônima>()`
- L419 — parâmetro: `{ key, custody }`
- L419 — retorno da função: `<anônima>()`
- L427 — variável: `keys`
- L429 — variável: `entry`
- L439 — variável: `acceptsGlobal`
- L450 — variável: `entry`
- L451 — variável: `dependency`

### [src/shared/crypto/credentialCipher.ts](../src/shared/crypto/credentialCipher.ts)

- L14 — variável: `IV_BYTES`
- L15 — variável: `TAG_BYTES`
- L16 — variável: `DEFAULT_PURPOSE`
- L17 — variável: `subtle`
- L26 — variável: `key`
- L50 — variável: `cryptoKey`
- L51 — variável: `purpose`
- L52 — variável: `iv`
- L54 — variável: `encrypted`
- L86 — variável: `iv`
- L87 — variável: `tag`
- L91 — variável: `cryptoKey`
- L94 — variável: `combined`
- L100 — variável: `plain`

### [src/shared/datetime/businessDay.ts](../src/shared/datetime/businessDay.ts)

- L4 — variável: `BUSINESS_TIME_ZONE`
- L6 — variável: `UTC_TIME_ZONE`

### [src/shared/datetime/timezones.ts](../src/shared/datetime/timezones.ts)

- L8 — parâmetro: `timeZone`
- L8 — retorno da função: `<anônima>()`
- L11 — variável: `IANA_TIMEZONE_SET`

### [src/shared/email/emailTemplate.ts](../src/shared/email/emailTemplate.ts)

- L48 — parâmetro: `char`
- L48 — retorno da função: `<anônima>()`
- L57 — variável: `url`
- L69 — variável: `lines`
- L104 — variável: `brand`
- L107 — parâmetro: `line`
- L107 — retorno da função: `<anônima>()`
- L107 — variável: `body`
- L125 — variável: `heading`
- L126 — variável: `rendered`

### [src/shared/email/smtpClient.ts](../src/shared/email/smtpClient.ts)

- L8 — variável: `COMMAND_TIMEOUT_MS`
- L9 — variável: `MAX_LINE_BYTES`
- L10 — variável: `IMPLICIT_TLS_PORT`
- L11 — variável: `DATA_LINE_BYTES`
- L12 — variável: `SMTP_REPLY`
- L21 — variável: `TRANSIENT_CODE_MIN`
- L22 — variável: `TRANSIENT_CODE_MAX`
- L23 — variável: `DATA_TERMINATOR`
- L24 — variável: `SMTP_MESSAGE_ID_DOMAIN`
- L25 — variável: `TRANSIENT_SOCKET_CODES`
- L84 — parâmetro: `afterData`
- L100 — variável: `octets`
- L103 — parâmetro: `value`
- L103 — retorno da função: `<anônima>()`
- L107 — parâmetro: `octet`
- L107 — parâmetro: `result`
- L107 — retorno da função: `<anônima>()`
- L107 — variável: `value`
- L108 — parâmetro: `[network, prefix]`
- L108 — retorno da função: `<anônima>()`
- L109 — variável: `mask`
- L116 — variável: `normalized`
- L117 — variável: `halves`
- L119 — variável: `left`
- L120 — variável: `right`
- L121 — variável: `missing`
- L123 — variável: `groups`
- L125 — parâmetro: `group`
- L125 — retorno da função: `<anônima>()`
- L129 — variável: `normalized`
- L131 — variável: `mapped`
- L134 — variável: `groups`
- L135 — parâmetro: `value`
- L135 — retorno da função: `<anônima>()`
- L136 — variável: `[first, second, third]`
- L155 — variável: `family`
- L156 — variável: `blocked`
- L176 — variável: `family`
- L190 — parâmetro: `reject`
- L190 — parâmetro: `resolve`
- L190 — retorno da função: `<anônima>()`
- L191 — parâmetro: `error`
- L191 — parâmetro: `records`
- L191 — retorno da função: `<anônima>()`
- L196 — variável: `error`
- L202 — variável: `address`
- L203 — parâmetro: `address`
- L203 — retorno da função: `<anônima>()`
- L207 — variável: `code`
- L231 — variável: `chunk`
- L232 — variável: `character`
- L233 — variável: `candidate`
- L243 — parâmetro: `part`
- L243 — retorno da função: `<anônima>()`
- L255 — parâmetro: `line`
- L255 — retorno da função: `<anônima>()`
- L259 — variável: `encoded`
- L261 — variável: `index`
- L287 — variável: `subjectLines`
- L289 — parâmetro: `index`
- L289 — parâmetro: `line`
- L289 — retorno da função: `<anônima>()`
- L290 — variável: `headers`
- L305 — parâmetro: `reject`
- L305 — parâmetro: `resolve`
- L305 — retorno da função: `<anônima>()`
- L306 — variável: `isSettled`
- L307 — retorno da função: `<anônima>()`
- L307 — variável: `cleanup`
- L311 — retorno da função: `<anônima>()`
- L311 — variável: `onTimeout`
- L320 — parâmetro: `error`
- L320 — retorno da função: `<anônima>()`
- L340 — parâmetro: `reject`
- L340 — parâmetro: `resolve`
- L340 — retorno da função: `<anônima>()`
- L341 — variável: `pending`
- L343 — variável: `isSettled`
- L344 — retorno da função: `<anônima>()`
- L344 — variável: `onTimeout`
- L346 — retorno da função: `<anônima>()`
- L346 — variável: `cleanup`
- L353 — retorno da função: `<anônima>()`
- L353 — variável: `fail`
- L359 — retorno da função: `<anônima>()`
- L359 — variável: `onData`
- L366 — variável: `end`
- L368 — variável: `line`
- L372 — variável: `code`
- L381 — variável: `isTransient`
- L389 — retorno da função: `<anônima>()`
- L389 — variável: `onError`
- L390 — retorno da função: `<anônima>()`
- L390 — variável: `onClose`
- L401 — parâmetro: `afterData`
- L401 — retorno da função: `<anônima>()`
- L401 — variável: `abortError`
- L410 — variável: `isImplicitTls`
- L411 — parâmetro: `reject`
- L411 — parâmetro: `resolve`
- L411 — retorno da função: `<anônima>()`
- L412 — variável: `socket`
- L415 — variável: `readyEvent`
- L416 — retorno da função: `<anônima>()`
- L416 — variável: `onError`
- L417 — retorno da função: `<anônima>()`
- L417 — variável: `onTimeout`
- L419 — retorno da função: `<anônima>()`
- L419 — variável: `onClose`
- L421 — retorno da função: `<anônima>()`
- L421 — variável: `onAbort`
- L422 — retorno da função: `<anônima>()`
- L422 — variável: `cleanup`
- L428 — retorno da função: `<anônima>()`
- L428 — variável: `fail`
- L434 — retorno da função: `<anônima>()`
- L434 — variável: `onReady`
- L459 — parâmetro: `reject`
- L459 — parâmetro: `resolve`
- L459 — retorno da função: `<anônima>()`
- L462 — variável: `secure`
- L463 — retorno da função: `<anônima>()`
- L463 — variável: `onError`
- L464 — retorno da função: `<anônima>()`
- L464 — variável: `onTimeout`
- L465 — retorno da função: `<anônima>()`
- L465 — variável: `onClose`
- L467 — retorno da função: `<anônima>()`
- L467 — variável: `onAbort`
- L468 — retorno da função: `<anônima>()`
- L468 — variável: `cleanup`
- L474 — retorno da função: `<anônima>()`
- L474 — variável: `fail`
- L480 — retorno da função: `<anônima>()`
- L480 — variável: `onReady`
- L500 — parâmetro: `line`
- L500 — retorno da função: `<anônima>()`
- L504 — parâmetro: `capability`
- L504 — retorno da função: `<anônima>()`
- L504 — variável: `auth`
- L523 — variável: `provider`
- L539 — variável: `signal`
- L541 — variável: `resolution`
- L542 — variável: `addresses`
- L543 — parâmetro: `reject`
- L543 — parâmetro: `resolve`
- L543 — retorno da função: `<anônima>()`
- L544 — retorno da função: `<anônima>()`
- L544 — variável: `cleanup`
- L545 — retorno da função: `<anônima>()`
- L545 — variável: `onAbort`
- L551 — parâmetro: `resolved`
- L551 — retorno da função: `<anônima>()`
- L555 — retorno da função: `<anônima>()`
- L586 — variável: `signal`
- L588 — variável: `address`
- L592 — variável: `error`
- L598 — variável: `deliveryError`
- L617 — variável: `dataPhase`
- L618 — retorno da função: `<anônima>()`
- L618 — variável: `currentAbortError`
- L619 — retorno da função: `<anônima>()`
- L619 — variável: `assertNotAborted`
- L623 — retorno da função: `<anônima>()`
- L623 — variável: `onAbort`
- L631 — variável: `domain`
- L633 — variável: `capabilities`
- L635 — variável: `isImplicitTls`
- L651 — variável: `auth`
- L678 — variável: `trackingId`
- L679 — variável: `data`
- L702 — variável: `error`
- L704 — variável: `deliveryError`

### [src/shared/errors/AppError.ts](../src/shared/errors/AppError.ts)

- L5 — parâmetro: `statusCode`

### [src/shared/export/exportPolicy.ts](../src/shared/export/exportPolicy.ts)

- L4 — variável: `EXPORT_RESOURCES`
- L27 — variável: `queueExportFields`
- L28 — parâmetro: `r`
- L28 — retorno da função: `<anônima>()`
- L29 — parâmetro: `r`
- L29 — retorno da função: `<anônima>()`
- L30 — parâmetro: `r`
- L30 — retorno da função: `<anônima>()`
- L31 — parâmetro: `r`
- L31 — retorno da função: `<anônima>()`
- L32 — parâmetro: `r`
- L32 — retorno da função: `<anônima>()`
- L33 — parâmetro: `r`
- L33 — retorno da função: `<anônima>()`
- L34 — parâmetro: `r`
- L34 — retorno da função: `<anônima>()`
- L35 — parâmetro: `r`
- L35 — retorno da função: `<anônima>()`
- L40 — parâmetro: `r`
- L40 — retorno da função: `<anônima>()`
- L46 — parâmetro: `r`
- L46 — retorno da função: `<anônima>()`
- L48 — parâmetro: `r`
- L48 — retorno da função: `<anônima>()`
- L49 — parâmetro: `r`
- L49 — retorno da função: `<anônima>()`
- L68 — variável: `auditLogExportFields`
- L69 — parâmetro: `r`
- L69 — retorno da função: `<anônima>()`
- L70 — parâmetro: `r`
- L70 — retorno da função: `<anônima>()`
- L71 — parâmetro: `r`
- L71 — retorno da função: `<anônima>()`
- L72 — parâmetro: `r`
- L72 — retorno da função: `<anônima>()`
- L73 — parâmetro: `r`
- L73 — retorno da função: `<anônima>()`
- L74 — parâmetro: `r`
- L74 — retorno da função: `<anônima>()`
- L81 — parâmetro: `r`
- L81 — retorno da função: `<anônima>()`
- L88 — parâmetro: `r`
- L88 — retorno da função: `<anônima>()`
- L90 — parâmetro: `r`
- L90 — retorno da função: `<anônima>()`
- L96 — parâmetro: `r`
- L96 — retorno da função: `<anônima>()`
- L98 — parâmetro: `r`
- L98 — retorno da função: `<anônima>()`
- L99 — parâmetro: `r`
- L99 — retorno da função: `<anônima>()`
- L121 — parâmetro: `permission`
- L121 — retorno da função: `<anônima>()`
- L128 — parâmetro: `field`
- L128 — retorno da função: `<anônima>()`
- L136 — variável: `fields`
- L139 — variável: `allowed`
- L140 — parâmetro: `field`
- L140 — retorno da função: `<anônima>()`
- L140 — variável: `unknown`
- L156 — parâmetro: `field`
- L156 — retorno da função: `<anônima>()`
- L156 — variável: `allowed`
- L159 — variável: `wanted`
- L160 — parâmetro: `field`
- L160 — retorno da função: `<anônima>()`
- L166 — variável: `raw`
- L167 — parâmetro: `item`
- L167 — parâmetro: `item`
- L167 — retorno da função: `<anônima>()`
- L167 — retorno da função: `<anônima>()`
- L167 — variável: `fields`

### [src/shared/middleware/accessMode.ts](../src/shared/middleware/accessMode.ts)

- L7 — variável: `COOKIE_NAME`
- L24 — retorno da função: `requireAccessMode()`
- L32 — variável: `error`
- L39 — variável: `hasSessionCookie`

### [src/shared/middleware/auth.ts](../src/shared/middleware/auth.ts)

- L11 — variável: `COOKIE_NAME`
- L41 — variável: `shouldRenewSessionActivity`
- L55 — variável: `path`
- L56 — variável: `isPendingChangeAllowedRoute`
- L59 — variável: `principal`
- L65 — variável: `sessionInfo`
- L95 — variável: `error`
- L101 — variável: `authMiddleware`
- L104 — variável: `nonRenewingAuthMiddleware`

### [src/shared/middleware/dualAuth.ts](../src/shared/middleware/dualAuth.ts)

- L25 — variável: `hasCookie`
- L32 — variável: `identity`

### [src/shared/middleware/errorHandler.ts](../src/shared/middleware/errorHandler.ts)

- L30 — variável: `fields`
- L52 — variável: `maybeHttp`
- L53 — variável: `statusCode`
- L55 — variável: `{ name, message, stack }`

### [src/shared/middleware/publicIdentityRateLimit.ts](../src/shared/middleware/publicIdentityRateLimit.ts)

- L9 — variável: `limiter`
- L11 — variável: `PUBLIC_IDENTITY_RATE_LIMIT_ERROR`
- L36 — variável: `key`
- L44 — variável: `error`

### [src/shared/middleware/rateLimit.ts](../src/shared/middleware/rateLimit.ts)

- L7 — retorno da função: `createRateLimiter()`
- L8 — variável: `{ windowMs, limit, keyGenerator }`
- L9 — variável: `buckets`
- L16 — parâmetro: `t`
- L16 — retorno da função: `<anônima>()`
- L16 — variável: `recent`
- L28 — variável: `normalized`
- L29 — variável: `now`
- L30 — variável: `recent`
- L47 — variável: `now`
- L48 — variável: `[key, attempts]`
- L49 — parâmetro: `time`
- L49 — retorno da função: `<anônima>()`
- L49 — variável: `recent`

### [src/shared/middleware/requirePermission.ts](../src/shared/middleware/requirePermission.ts)

- L27 — variável: `protocol`
- L28 — variável: `note`
- L41 — variável: `resource`
- L44 — variável: `routePath`
- L72 — retorno da função: `requireAnyPermission()`
- L73 — variável: `requiredKeys`
- L90 — variável: `permissions`
- L93 — parâmetro: `permission`
- L93 — retorno da função: `<anônima>()`
- L105 — retorno da função: `requirePermission()`
- L113 — retorno da função: `requirePermissionIfSession()`
- L114 — variável: `gate`

### [src/shared/middleware/upload.ts](../src/shared/middleware/upload.ts)

- L15 — variável: `ALLOWED_MIMES`
- L23 — variável: `ALLOWED_EXTENSIONS`
- L25 — variável: `MAX_FILE_SIZE_BYTES`
- L26 — variável: `MAX_ATTACHMENT_COUNT`
- L27 — variável: `MAX_FIELD_SIZE_BYTES`
- L29 — variável: `upload`
- L36 — parâmetro: `_req`
- L36 — parâmetro: `cb`
- L36 — parâmetro: `file`
- L36 — retorno da função: `<anônima>()`
- L37 — variável: `extension`
- L52 — variável: `multerFields`
- L66 — parâmetro: `err`
- L66 — retorno da função: `<anônima>()`
- L84 — variável: `MAX_CONVERSATION_TEXT_FIELD_BYTES`
- L93 — variável: `totalBytes`
- L96 — parâmetro: `_req`
- L96 — parâmetro: `callback`
- L96 — parâmetro: `file`
- L98 — variável: `fileBytes`
- L99 — variável: `finished`
- L101 — variável: `fail`
- L109 — retorno da função: `<anônima>()`
- L112 — variável: `buffer`
- L137 — retorno da função: `<anônima>()`
- L149 — parâmetro: `error`
- L149 — retorno da função: `<anônima>()`
- L156 — parâmetro: `_file`
- L156 — parâmetro: `_req`
- L156 — parâmetro: `callback`
- L184 — variável: `upload`
- L191 — parâmetro: `_req`
- L191 — parâmetro: `cb`
- L191 — parâmetro: `file`
- L191 — retorno da função: `<anônima>()`
- L206 — variável: `fields`
- L212 — parâmetro: `err`
- L212 — retorno da função: `<anônima>()`
- L218 — variável: `mapped`
- L233 — variável: `files`

### [src/shared/middleware/uploadAssets.ts](../src/shared/middleware/uploadAssets.ts)

- L58 — parâmetro: `r`
- L58 — retorno da função: `<anônima>()`
- L58 — variável: `MAX_FILE_SIZE`
- L59 — variável: `MAX_FIELD_SIZE`
- L61 — variável: `upload`
- L69 — parâmetro: `_req`
- L69 — parâmetro: `cb`
- L69 — parâmetro: `file`
- L69 — retorno da função: `<anônima>()`
- L70 — variável: `rules`
- L76 — variável: `ext`
- L101 — variável: `multerFields`
- L125 — parâmetro: `err`
- L125 — retorno da função: `<anônima>()`
- L132 — variável: `message`
- L133 — variável: `statusCode`
- L148 — variável: `files`
- L154 — variável: `[fieldName, fileArray]`
- L155 — variável: `rules`
- L158 — variável: `file`
- L160 — variável: `maxMb`

### [src/shared/middleware/uploadAvatar.ts](../src/shared/middleware/uploadAvatar.ts)

- L14 — variável: `avatarRules`
- L20 — variável: `MAX_FIELD_SIZE`
- L22 — variável: `upload`
- L30 — parâmetro: `_req`
- L30 — parâmetro: `cb`
- L30 — parâmetro: `file`
- L30 — retorno da função: `<anônima>()`
- L36 — variável: `ext`
- L61 — variável: `single`
- L70 — parâmetro: `err`
- L70 — retorno da função: `<anônima>()`
- L77 — variável: `message`
- L78 — variável: `statusCode`

### [src/shared/notifications/conversationNotification.ts](../src/shared/notifications/conversationNotification.ts)

- L62 — variável: `MESSAGE_EVENT_BUILDERS`
- L63 — parâmetro: `actor`
- L63 — parâmetro: `base`
- L63 — parâmetro: `requestPointer`
- L63 — retorno da função: `<anônima>()`
- L72 — parâmetro: `actor`
- L72 — parâmetro: `base`
- L72 — parâmetro: `requestPointer`
- L72 — retorno da função: `<anônima>()`
- L83 — variável: `RESPONSE_EVENT_BUILDERS`
- L84 — parâmetro: `actor`
- L84 — parâmetro: `base`
- L84 — parâmetro: `requestPointer`
- L84 — retorno da função: `<anônima>()`
- L89 — parâmetro: `actor`
- L89 — parâmetro: `base`
- L89 — parâmetro: `requestPointer`
- L89 — retorno da função: `<anônima>()`
- L142 — variável: `eventKey`
- L143 — variável: `base`
- L152 — variável: `event`
- L179 — variável: `action`
- L180 — variável: `base`

### [src/shared/notifications/emailNotificationChannel.ts](../src/shared/notifications/emailNotificationChannel.ts)

- L25 — parâmetro: `notification`
- L25 — retorno da função: `<anônima>()`
- L25 — variável: `payloads`
- L30 — variável: `emails`
- L32 — parâmetro: `item`
- L32 — retorno da função: `<anônima>()`
- L37 — parâmetro: `{ notification, payload }`
- L37 — retorno da função: `<anônima>()`
- L38 — variável: `recipientEmail`

### [src/shared/notifications/emailOperationPort.ts](../src/shared/notifications/emailOperationPort.ts)

- L59 — variável: `payload`
- L60 — variável: `invalidEvent`
- L61 — parâmetro: `type`
- L61 — retorno da função: `<anônima>()`
- L124 — variável: `parsed`

### [src/shared/notifications/emitNotification.ts](../src/shared/notifications/emitNotification.ts)

- L39 — variável: `parsed`
- L45 — variável: `data`
- L46 — variável: `recipients`
- L47 — parâmetro: `userId`
- L47 — retorno da função: `<anônima>()`
- L50 — parâmetro: `recipientUserId`
- L50 — retorno da função: `<anônima>()`
- L60 — variável: `channel`

### [src/shared/notifications/inAppNotificationChannel.ts](../src/shared/notifications/inAppNotificationChannel.ts)

- L20 — parâmetro: `notification`
- L20 — retorno da função: `<anônima>()`

### [src/shared/notifications/mappingScheduledNotification.ts](../src/shared/notifications/mappingScheduledNotification.ts)

- L41 — variável: `eventKey`
- L42 — variável: `payload`
- L61 — variável: `recipientUserIds`
- L62 — parâmetro: `userId`

### [src/shared/notifications/notificationEmitter.ts](../src/shared/notifications/notificationEmitter.ts)

- L4 — variável: `NOTIFICATIONS_COMMITTED`
- L15 — variável: `emitter`
- L23 — retorno da função: `<anônima>()`
- L27 — variável: `idsByUser`
- L29 — variável: `notification`
- L30 — variável: `ids`
- L39 — variável: `[userId, notificationIds]`

### [src/shared/notifications/notificationEvents.ts](../src/shared/notifications/notificationEvents.ts)

- L13 — variável: `PENDING_ITEM_RESPONDED_UNASSIGNED_NOTICE`
- L16 — variável: `requestPointerPayloadSchema`
- L24 — retorno da função: `pendingItemPayloadSchema()`
- L32 — variável: `pendingItemCreatedPayloadSchema`
- L33 — variável: `pendingItemReopenedPayloadSchema`
- L34 — variável: `pendingItemValidatedPayloadSchema`
- L36 — variável: `statusChangedPayloadSchema`
- L44 — variável: `mappingScheduledPayloadSchema`
- L51 — variável: `pendingItemRespondedPayloadSchema`
- L57 — variável: `pendingItemRespondedUnassignedPayloadSchema`
- L64 — variável: `responsibleAssignedPayloadSchema`
- L75 — variável: `conversationActorPayloadSchema`
- L83 — retorno da função: `conversationPayloadSchema()`
- L92 — variável: `conversationUnlockedPayloadSchema`
- L93 — variável: `conversationLockedPayloadSchema`
- L94 — variável: `conversationMessageFromResponsiblePayloadSchema`
- L97 — variável: `conversationMessageFromRequesterPayloadSchema`
- L105 — variável: `connectorFailedPayloadSchema`
- L116 — variável: `notificationPayloadSchema`
- L159 — variável: `notificationEventFields`
- L167 — variável: `notificationEventBaseSchema`
- L181 — retorno da função: `notificationEventSchemaFor()`
- L190 — variável: `statusChangedEventSchema`
- L198 — variável: `mappingScheduledEventSchema`
- L203 — variável: `pendingItemCreatedEventSchema`
- L208 — variável: `pendingItemReopenedEventSchema`
- L213 — variável: `pendingItemValidatedEventSchema`
- L222 — variável: `pendingItemEventBaseSchema`
- L229 — variável: `pendingItemRespondedEventSchema`
- L236 — variável: `pendingItemRespondedUnassignedEventSchema`
- L243 — variável: `responsibleAssignedEventSchema`
- L254 — variável: `conversationUnlockedEventSchema`
- L259 — variável: `conversationLockedEventSchema`
- L268 — retorno da função: `conversationMessageEventSchemaFor()`
- L282 — variável: `conversationMessageFromResponsibleEventSchema`
- L287 — variável: `conversationMessageFromRequesterEventSchema`
- L293 — variável: `connectorFailedEventSchema`
- L304 — variável: `notificationEventSchema`
- L332 — variável: `PENDING_ITEM_EVENT_TYPES`
- L346 — variável: `NOTIFICATION_CONVERSATION_EVENT_TYPES`
- L357 — variável: `NOTIFICATION_EVENT_TYPES`

### [src/shared/notifications/pendingItemNotification.ts](../src/shared/notifications/pendingItemNotification.ts)

- L47 — variável: `PENDING_ITEM_EVENT_BY_ACTION`
- L50 — parâmetro: `eventBase`
- L50 — parâmetro: `requestPointer`
- L50 — retorno da função: `<anônima>()`
- L58 — parâmetro: `eventBase`
- L58 — parâmetro: `requestPointer`
- L58 — retorno da função: `<anônima>()`
- L66 — parâmetro: `eventBase`
- L66 — parâmetro: `requestPointer`
- L66 — retorno da função: `<anônima>()`
- L79 — variável: `{ request, actorUserId }`
- L80 — variável: `eventBuilder`
- L81 — variável: `eventKey`
- L86 — variável: `event`
- L128 — variável: `eventInput`

### [src/shared/notifications/pendingItemRespondedNotification.ts](../src/shared/notifications/pendingItemRespondedNotification.ts)

- L11 — variável: `EVENT_KEY_PREFIX`
- L62 — variável: `recipientUserIds`
- L93 — variável: `event`

### [src/shared/notifications/statusChangedNotification.ts](../src/shared/notifications/statusChangedNotification.ts)

- L54 — variável: `eventKey`

### [src/shared/protocol/generateProtocol.ts](../src/shared/protocol/generateProtocol.ts)

- L4 — variável: `ALPHABET`
- L5 — variável: `CODE_LENGTH`
- L6 — variável: `CODE_BITS`
- L7 — variável: `HALF_BITS`
- L8 — variável: `HALF_MASK`
- L9 — variável: `DOMAIN`
- L10 — variável: `ROUNDS`
- L15 — variável: `digest`
- L18 — variável: `chunk`
- L23 — variável: `left`
- L24 — variável: `right`
- L26 — variável: `round`
- L27 — variável: `nextLeft`
- L28 — variável: `nextRight`
- L37 — variável: `code`
- L38 — variável: `index`
- L39 — variável: `shift`
- L40 — variável: `charIndex`
- L50 — variável: `value`
- L56 — variável: `code`

### [src/shared/requestMonitoring.repository.ts](../src/shared/requestMonitoring.repository.ts)

- L17 — parâmetro: `connection`
- L18 — variável: `row`
- L26 — variável: `threshold`
- L49 — variável: `protocolRef`
- L50 — variável: `requestIdRef`
- L97 — variável: `createdAtRef`

### [src/shared/requestMonitoring.ts](../src/shared/requestMonitoring.ts)

- L48 — variável: `timestamp`
- L66 — variável: `nowMs`
- L67 — variável: `createdAtMs`
- L68 — variável: `lastActivityAtMs`
- L69 — variável: `idleMilliseconds`
- L70 — variável: `isStopped`
- L87 — retorno da função: `queueSignal()`
- L92 — parâmetro: `slaAvailable`
- L94 — variável: `activity`

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

- L19 — variável: `digest`
- L37 — variável: `dir`
- L42 — variável: `i`
- L43 — variável: `file`
- L45 — variável: `prefix`
- L46 — variável: `filename`
- L47 — variável: `storagePath`
- L58 — variável: `err`
- L61 — variável: `cleanupError`
- L75 — variável: `LEGACY_PUBLIC_PREFIX`
- L89 — variável: `root`
- L90 — variável: `relativeKey`
- L93 — variável: `resolved`
- L98 — variável: `results`
- L99 — parâmetro: `attachment`
- L99 — retorno da função: `<anônima>()`
- L101 — variável: `failures`
- L102 — parâmetro: `result`
- L106 — parâmetro: `failure`
- L106 — retorno da função: `<anônima>()`
- L121 — variável: `resolved`

### [src/shared/storage/storagePaths.ts](../src/shared/storage/storagePaths.ts)

- L23 — variável: `privateRoot`
- L24 — variável: `normalizedKey`
- L25 — variável: `resolved`
- L26 — variável: `relative`

### [src/shared/storage/zipArchive.ts](../src/shared/storage/zipArchive.ts)

- L23 — variável: `LOCAL_FILE_HEADER_SIGNATURE`
- L24 — variável: `CENTRAL_DIRECTORY_SIGNATURE`
- L25 — variável: `END_OF_CENTRAL_DIRECTORY_SIGNATURE`
- L26 — variável: `ZIP_VERSION`
- L27 — variável: `UTF8_FILENAME_FLAG`
- L28 — variável: `STORE_METHOD`
- L29 — variável: `LOCAL_FILE_HEADER_SIZE`
- L30 — variável: `CENTRAL_DIRECTORY_HEADER_SIZE`
- L31 — variável: `END_OF_CENTRAL_DIRECTORY_SIZE`
- L32 — variável: `MAX_UINT32`
- L33 — variável: `MAX_ENTRIES`
- L34 — variável: `DOS_EPOCH_YEAR`
- L38 — variável: `year`
- L55 — variável: `offset`
- L57 — variável: `entry`
- L58 — variável: `name`
- L59 — variável: `size`
- L60 — variável: `checksum`
- L61 — variável: `{ time, date }`
- L67 — variável: `local`
- L80 — variável: `central`
- L101 — variável: `centralDirectory`
- L106 — variável: `end`
- L119 — variável: `UNSAFE_ENTRY_CHARACTERS`
- L120 — variável: `FIRST_PRINTABLE_CODE`
- L121 — variável: `DELETE_CODE`
- L122 — variável: `FALLBACK_ENTRY_NAME`
- L125 — variável: `code`
- L130 — parâmetro: `char`
- L130 — retorno da função: `<anônima>()`
- L130 — variável: `safe`
- L140 — variável: `used`
- L142 — parâmetro: `original`
- L142 — retorno da função: `<anônima>()`
- L143 — variável: `safe`
- L144 — variável: `dot`
- L145 — variável: `hasExtension`
- L146 — variável: `stem`
- L147 — variável: `extension`
- L149 — variável: `candidate`
- L150 — variável: `copy`

### [src/shared/transport/websocket.ts](../src/shared/transport/websocket.ts)

- L39 — variável: `handlers`
- L41 — variável: `onUpgrade`
- L42 — variável: `pathname`
- L43 — variável: `handler`
- L56 — parâmetro: `handler`
- L56 — parâmetro: `path`
- L56 — retorno da função: `register()`
- L66 — retorno da função: `<anônima>()`
- L70 — retorno da função: `close()`
- L81 — variável: `part`
- L82 — variável: `separator`
- L85 — variável: `key`

### [src/shared/types/criteria.ts](../src/shared/types/criteria.ts)

- L22 — parâmetro: `[key, id]`
- L22 — retorno da função: `<anônima>()`

### [src/shared/types/portalConfig.ts](../src/shared/types/portalConfig.ts)

- L34 — variável: `ASSET_KEYS`
- L56 — variável: `THEME_TOKEN_KEYS`
- L123 — variável: `STATUS_MODES`
- L158 — variável: `PRIORITIZATION_CRITERIA`

### [src/shared/types/prioritization.ts](../src/shared/types/prioritization.ts)

- L5 — variável: `EVALUATION_JUSTIFICATION_MAX_LENGTH`

### [src/shared/types/queue.types.ts](../src/shared/types/queue.types.ts)

- L62 — variável: `QUEUE_SORT_BY`
- L66 — variável: `QUEUE_SORT_ORDER`

### [src/shared/types/requests.ts](../src/shared/types/requests.ts)

- L10 — variável: `REQUEST_PRIORITIES`
- L21 — variável: `TERMINAL_STATUSES`
- L32 — variável: `OPERATIONAL_IMPACTS`

### [src/shared/types/sla.ts](../src/shared/types/sla.ts)

- L8 — variável: `SLA_STAGES`
- L18 — variável: `SLA_STAGE_RANK`
- L19 — parâmetro: `index`
- L19 — parâmetro: `stageKey`
- L19 — retorno da função: `<anônima>()`
- L28 — variável: `SLA_TARGET_STAGES`
- L33 — variável: `SLA_ASSIGNMENT_CONTEXTS`
- L37 — variável: `SLA_POLICY_STATES`
- L41 — variável: `SLA_HOLIDAY_SCOPES`
- L53 — variável: `SLA_FEDERATION_UNITS`
- L90 — variável: `SLA_TIMEZONE`
- L97 — variável: `SLA_PRIORITY_IDS`
- L103 — variável: `SLA_VERSION_WRITE_ERROR_CODES`
- L120 — variável: `SLA_VERSION_CREATE_CONFLICT_CODES`

### [src/shared/types/status.ts](../src/shared/types/status.ts)

- L10 — variável: `STATUS_IDS`
- L29 — variável: `DUPLICATE_STATUS_ID`
- L37 — variável: `CORE_STATUS_IDS`

### [src/shared/types/systemTheme.ts](../src/shared/types/systemTheme.ts)

- L2 — variável: `STATUS_TONES`
- L6 — variável: `THEME_TOKEN_KEYS`

### [src/shared/utils/contentDisposition.ts](../src/shared/utils/contentDisposition.ts)

- L3 — variável: `NON_ASCII_OR_CONTROL`
- L4 — variável: `QUOTED_STRING_UNSAFE`
- L5 — variável: `COMBINING_MARKS`
- L6 — variável: `RFC5987_RESERVED`
- L16 — variável: `asciiFallback`
- L24 — variável: `encoded`
- L26 — parâmetro: `char`
- L26 — retorno da função: `<anônima>()`

### [src/shared/utils/csv.ts](../src/shared/utils/csv.ts)

- L3 — variável: `raw`
- L4 — variável: `protectedValue`

### [src/shared/utils/date.ts](../src/shared/utils/date.ts)

- L13 — variável: `date`
- L32 — variável: `date`
- L38 — retorno da função: `<anônima>()`
- L38 — variável: `pad`
- L49 — variável: `date`
- L69 — variável: `year`
- L70 — variável: `month`
- L71 — variável: `day`
- L81 — variável: `year`
- L82 — variável: `month`
- L83 — variável: `day`
- L84 — variável: `hours`
- L85 — variável: `minutes`

### [src/shared/utils/describeFailure.ts](../src/shared/utils/describeFailure.ts)

- L9 — variável: `MAX_DESCRIPTION_LENGTH`
- L40 — variável: `{ code }`
- L54 — variável: `record`
- L55 — variável: `message`
- L56 — variável: `name`
- L57 — variável: `code`
- L67 — variável: `sanitized`
- L70 — variável: `separatorIndex`
- L72 — variável: `head`
- L73 — variável: `tail`
- L75 — parâmetro: `pattern`
- L75 — retorno da função: `<anônima>()`
- L80 — variável: `pattern`
- L84 — variável: `[pattern, replacement]`
- L98 — variável: `details`
- L108 — variável: `name`
- L109 — variável: `code`
- L110 — variável: `message`
- L111 — variável: `prefix`

### [src/shared/utils/ensureDefaultAssets.ts](../src/shared/utils/ensureDefaultAssets.ts)

- L19 — variável: `uploadRoot`
- L20 — variável: `assetsRootCandidates`
- L30 — variável: `p`
- L46 — variável: `[srcName, destRel]`
- L47 — variável: `src`
- L48 — variável: `dest`
- L58 — variável: `e`
- L66 — variável: `destToColumn`
- L76 — variável: `[, destRel]`
- L77 — variável: `column`
- L79 — variável: `url`
- L81 — variável: `hasCol`
- L85 — parâmetro: `qb`
- L85 — retorno da função: `<anônima>()`
- L89 — variável: `e`

### [src/shared/utils/json.ts](../src/shared/utils/json.ts)

- L8 — parâmetro: `_`
- L8 — parâmetro: `v`
- L8 — retorno da função: `<anônima>()`
- L11 — parâmetro: `[a]`
- L11 — parâmetro: `[b]`
- L11 — retorno da função: `<anônima>()`

### [src/shared/utils/jwtUtil.ts](../src/shared/utils/jwtUtil.ts)

- L6 — variável: `{ sign, verify }`
- L7 — variável: `{ JsonWebTokenError, NotBeforeError, TokenExpiredError }`
- L24 — variável: `secret`
- L25 — variável: `expiresIn`
- L35 — variável: `secret`
- L45 — variável: `error`
- L61 — variável: `payload`
- L75 — variável: `scope`

### [src/shared/utils/passwordHandler.ts](../src/shared/utils/passwordHandler.ts)

- L7 — variável: `salt`
- L9 — variável: `hashedPassword`
- L19 — variável: `match`
- L31 — parâmetro: `length`

### [src/shared/utils/requesterIdentity.ts](../src/shared/utils/requesterIdentity.ts)

- L1 — variável: `EMAIL_PATTERN`
- L9 — variável: `obj`
- L12 — variável: `name`
- L13 — variável: `email`

### [src/shared/utils/xlsx.ts](../src/shared/utils/xlsx.ts)

- L25 — variável: `BRAND_BLUE`
- L26 — variável: `BRAND_BLUE_DARK`
- L27 — variável: `ZEBRA_FILL`
- L28 — variável: `MUTED_TEXT`
- L29 — variável: `BORDER_LIGHT`
- L32 — variável: `BRANDING_ROWS`
- L33 — variável: `HEADER_ROW`
- L35 — variável: `LOGO_HEIGHT`
- L36 — variável: `LOGO_MAX_WIDTH`
- L41 — variável: `width`
- L42 — variável: `height`
- L49 — variável: `size`
- L52 — variável: `height`
- L53 — variável: `width`
- L78 — parâmetro: `column`
- L78 — parâmetro: `row`
- L78 — retorno da função: `<anônima>()`
- L78 — retorno da função: `<anônima>()`
- L82 — variável: `now`
- L83 — variável: `date`
- L106 — variável: `workbook`
- L110 — variável: `effectiveColumns`
- L111 — variável: `hasTable`
- L112 — variável: `layoutColumnCount`
- L114 — variável: `worksheet`
- L129 — parâmetro: `_`
- L129 — parâmetro: `index`
- L129 — retorno da função: `<anônima>()`
- L130 — variável: `column`
- L138 — variável: `logo`
- L140 — variável: `imageId`
- L149 — variável: `titleColumn`
- L150 — variável: `titleEndColumn`
- L151 — variável: `title`
- L153 — variável: `titleCell`
- L158 — variável: `subtitleCell`
- L174 — variável: `headerRow`
- L175 — parâmetro: `column`
- L175 — parâmetro: `index`
- L175 — retorno da função: `<anônima>()`
- L180 — parâmetro: `cell`
- L180 — retorno da função: `<anônima>()`
- L187 — parâmetro: `row`
- L187 — parâmetro: `rowIndex`
- L187 — retorno da função: `<anônima>()`
- L188 — parâmetro: `column`
- L188 — retorno da função: `<anônima>()`
- L188 — variável: `values`
- L189 — variável: `value`
- L193 — variável: `excelRow`
- L196 — parâmetro: `cell`
- L196 — retorno da função: `<anônima>()`
- L213 — variável: `messageRow`
- L216 — variável: `messageCell`
- L224 — variável: `out`

### [src/shared/validation/fieldSchemas.ts](../src/shared/validation/fieldSchemas.ts)

- L3 — retorno da função: `<anônima>()`
- L3 — variável: `ptNumber`
- L5 — retorno da função: `<anônima>()`
- L5 — variável: `requiredString`
- L12 — retorno da função: `<anônima>()`
- L12 — variável: `optionalString`
- L17 — parâmetro: `value`
- L17 — retorno da função: `<anônima>()`
- L20 — variável: `emailSchema`
- L27 — variável: `passwordSchema`
- L30 — parâmetro: `value`
- L30 — retorno da função: `<anônima>()`
- L32 — variável: `TEXT_PATTERN`
- L38 — variável: `PROFILE_AREA_MAX_LENGTH`
- L39 — variável: `PROFILE_DEPARTMENT_MAX_LENGTH`
- L40 — variável: `PROFILE_MANAGER_MAX_LENGTH`
- L41 — variável: `PROFILE_ADDITIONAL_CONTACT_MAX_LENGTH`
- L43 — retorno da função: `<anônima>()`
- L43 — variável: `requiredText`
- L44 — parâmetro: `value`
- L44 — retorno da função: `<anônima>()`
- L48 — retorno da função: `<anônima>()`
- L48 — variável: `optionalText`
- L53 — parâmetro: `value`
- L53 — retorno da função: `<anônima>()`
- L56 — parâmetro: `value`
- L56 — retorno da função: `<anônima>()`
- L59 — retorno da função: `<anônima>()`
- L59 — variável: `nullableOptionalString`
- L66 — parâmetro: `value`
- L66 — retorno da função: `<anônima>()`

### [src/shared/validation/zodErrors.ts](../src/shared/validation/zodErrors.ts)

- L11 — variável: `MAX_PATH_LENGTH`
- L28 — variável: `isMissing`
- L34 — variável: `match`
- L35 — variável: `translated`
- L41 — variável: `raw`
- L46 — variável: `key`
- L53 — parâmetro: `issue`
- L53 — retorno da função: `<anônima>()`
- L62 — variável: `seen`
- L66 — variável: `missingFields`
- L67 — parâmetro: `issue`
- L67 — retorno da função: `<anônima>()`
- L72 — variável: `details`
- L73 — parâmetro: `issue`
- L73 — retorno da função: `<anônima>()`
- L77 — parâmetro: `detail`
- L77 — retorno da função: `<anônima>()`
- L82 — parâmetro: `detail`
- L82 — retorno da função: `<anônima>()`
- L89 — parâmetro: `rootLabel`
- L102 — parâmetro: `rootLabel`
- L104 — variável: `grouped`
- L107 — variável: `issue`
- L110 — variável: `issue`
- L111 — variável: `key`

## 3. Declarações com tipo efetivo `any`

### [src/modules/auth/auth.repository.ts](../src/modules/auth/auth.repository.ts)

- L126 — variável: `passwordChangedAt`

### [src/modules/connectors/connectors.repository.ts](../src/modules/connectors/connectors.repository.ts)

- L391 — variável: `locked`

### [src/modules/connectors/emailOperationExecutor.ts](../src/modules/connectors/emailOperationExecutor.ts)

- L325 — parâmetro: `error`

### [src/modules/conversations/conversations.repository.ts](../src/modules/conversations/conversations.repository.ts)

- L254 — variável: `[inserted]`
- L324 — variável: `row`

### [src/modules/exportPresets/exportPresets.service.ts](../src/modules/exportPresets/exportPresets.service.ts)

- L44 — parâmetro: `field`

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

- L99 — variável: `row`
- L133 — variável: `row`
- L180 — variável: `status`
- L196 — variável: `custodian`
- L240 — variável: `row`
- L408 — variável: `row`
- L662 — variável: `requiresAttachment`
- L887 — variável: `requesterRow`
- L912 — variável: `category`

### [src/modules/pendingItems/pendingItems.router.ts](../src/modules/pendingItems/pendingItems.router.ts)

- L63 — parâmetro: `err`

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

- L152 — variável: `parsed`
- L164 — variável: `parsed`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L138 — variável: `rawAssets`

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

- L268 — variável: `row`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L57 — variável: `row`
- L136 — variável: `row`

### [src/modules/profiles/profiles.repository.ts](../src/modules/profiles/profiles.repository.ts)

- L89 — variável: `row`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L123 — variável: `row`
- L245 — variável: `row`
- L295 — variável: `row`
- L308 — variável: `row`
- L323 — variável: `row`
- L348 — variável: `row`
- L527 — parâmetro: `r`
- L527 — variável: `row`
- L536 — parâmetro: `row`
- L557 — variável: `[row]`

### [src/modules/queue/queue.repository.ts](../src/modules/queue/queue.repository.ts)

- L49 — variável: `result`

### [src/modules/queue/queueMonitoring.repository.ts](../src/modules/queue/queueMonitoring.repository.ts)

- L128 — variável: `grant`

### [src/modules/queue/queueSlaReasons.ts](../src/modules/queue/queueSlaReasons.ts)

- L43 — parâmetro: `x`

### [src/modules/reports/dashboardIndicators.repository.ts](../src/modules/reports/dashboardIndicators.repository.ts)

- L72 — variável: `result`

### [src/modules/reports/reports.service.ts](../src/modules/reports/reports.service.ts)

- L107 — variável: `lineY`
- L154 — variável: `range`
- L157 — variável: `pageIndex`
- L172 — variável: `footerX`
- L183 — variável: `doc`
- L353 — parâmetro: `doc`
- L461 — parâmetro: `doc`

### [src/modules/requests/requestDuplicates.repository.ts](../src/modules/requests/requestDuplicates.repository.ts)

- L45 — variável: `row`
- L71 — variável: `row`
- L81 — variável: `row`

### [src/modules/requests/requests-requester-update.repository.ts](../src/modules/requests/requests-requester-update.repository.ts)

- L79 — variável: `row`

### [src/modules/requests/requests-requester-update.service.ts](../src/modules/requests/requests-requester-update.service.ts)

- L102 — parâmetro: `value`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L97 — variável: `mapping`
- L212 — variável: `row`
- L441 — variável: `row`
- L552 — variável: `response`
- L799 — variável: `row`
- L939 — variável: `row`
- L1117 — variável: `row`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L250 — parâmetro: `value`

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

- L136 — variável: `row`

### [src/modules/sla/engine/contracts/foundation.ts](../src/modules/sla/engine/contracts/foundation.ts)

- L125 — parâmetro: `item`

### [src/modules/sla/engine/contracts/operationalFacts.ts](../src/modules/sla/engine/contracts/operationalFacts.ts)

- L119 — parâmetro: `j`
- L132 — variável: `o`
- L143 — variável: `p`

### [src/modules/sla/engine/contracts/policyBinding.ts](../src/modules/sla/engine/contracts/policyBinding.ts)

- L147 — variável: `v`
- L151 — variável: `a`

### [src/modules/sla/engine/contracts/statusMetadata.ts](../src/modules/sla/engine/contracts/statusMetadata.ts)

- L142 — variável: `l`

### [src/modules/sla/engine/contracts/statusTrajectory.ts](../src/modules/sla/engine/contracts/statusTrajectory.ts)

- L161 — variável: `e`

### [src/modules/sla/engine/domain/associateExecutionSuspensions.ts](../src/modules/sla/engine/domain/associateExecutionSuspensions.ts)

- L68 — parâmetro: `j`
- L77 — variável: `s`
- L98 — variável: `item`
- L99 — variável: `s`
- L109 — variável: `p`

### [src/modules/sla/engine/domain/consolidateChangeCommunication.ts](../src/modules/sla/engine/domain/consolidateChangeCommunication.ts)

- L63 — variável: `a`
- L70 — variável: `a`

### [src/modules/sla/engine/domain/coordinateEvaluationWork.ts](../src/modules/sla/engine/domain/coordinateEvaluationWork.ts)

- L68 — variável: `t`
- L71 — variável: `e`
- L85 — parâmetro: `t`
- L86 — parâmetro: `t`
- L86 — retorno da função: `<anônima>()`
- L89 — variável: `t`
- L105 — variável: `e`

### [src/modules/sla/engine/domain/deriveExecutionIdentity.ts](../src/modules/sla/engine/domain/deriveExecutionIdentity.ts)

- L86 — parâmetro: `p`
- L92 — variável: `a`
- L100 — parâmetro: `a`
- L102 — parâmetro: `a`
- L102 — retorno da função: `<anônima>()`
- L103 — parâmetro: `a`
- L103 — retorno da função: `<anônima>()`
- L104 — parâmetro: `a`
- L106 — parâmetro: `a`
- L106 — parâmetro: `b`
- L235 — variável: `instanteAtual`

### [src/modules/sla/engine/domain/diagnoseIdentity.ts](../src/modules/sla/engine/domain/diagnoseIdentity.ts)

- L65 — variável: `r`
- L71 — parâmetro: `r`
- L72 — parâmetro: `r`
- L72 — retorno da função: `<anônima>()`
- L75 — parâmetro: `r`
- L122 — variável: `r`

### [src/modules/sla/engine/domain/qualifyEvaluationPublication.ts](../src/modules/sla/engine/domain/qualifyEvaluationPublication.ts)

- L45 — parâmetro: `a`
- L50 — parâmetro: `x`
- L50 — parâmetro: `y`
- L65 — parâmetro: `a`
- L75 — parâmetro: `a`
- L75 — retorno da função: `<anônima>()`
- L79 — variável: `atual`

### [src/modules/sla/engine/domain/qualifyEvaluationTriggers.ts](../src/modules/sla/engine/domain/qualifyEvaluationTriggers.ts)

- L92 — variável: `e`
- L100 — variável: `e`
- L124 — variável: `c`
- L186 — parâmetro: `c`
- L186 — retorno da função: `<anônima>()`

### [src/modules/sla/engine/domain/resolveStatusMode.ts](../src/modules/sla/engine/domain/resolveStatusMode.ts)

- L60 — variável: `l`
- L63 — parâmetro: `l`
- L64 — parâmetro: `l`
- L65 — parâmetro: `l`
- L67 — parâmetro: `l`
- L72 — parâmetro: `l`
- L73 — parâmetro: `l`
- L85 — parâmetro: `l`
- L93 — variável: `primeira`

### [src/modules/sla/engine/domain/resolveTarget.ts](../src/modules/sla/engine/domain/resolveTarget.ts)

- L86 — variável: `m`
- L114 — parâmetro: `m`
- L120 — parâmetro: `m`
- L120 — retorno da função: `<anônima>()`
- L123 — variável: `m`
- L352 — variável: `c`

### [src/modules/sla/engine/domain/selectEvaluationCandidates.ts](../src/modules/sla/engine/domain/selectEvaluationCandidates.ts)

- L47 — parâmetro: `j`
- L56 — variável: `s`
- L82 — variável: `e`
- L99 — parâmetro: `j`
- L112 — variável: `s`
- L117 — parâmetro: `e`
- L121 — parâmetro: `x`
- L121 — parâmetro: `y`
- L122 — variável: `primeiroEvento`
- L155 — variável: `marco`
- L191 — variável: `instanteDeterminante`

### [src/modules/sla/engine/domain/temporalEffects.ts](../src/modules/sla/engine/domain/temporalEffects.ts)

- L36 — parâmetro: `j`
- L109 — variável: `t`
- L129 — variável: `[x, y]`
- L184 — variável: `t`

### [src/modules/sla/engine/domain/usefulTime.ts](../src/modules/sla/engine/domain/usefulTime.ts)

- L68 — variável: `g`
- L75 — variável: `f`

### [src/modules/sla/sla.repository.ts](../src/modules/sla/sla.repository.ts)

- L261 — variável: `resultado`
- L547 — variável: `result`

### [src/modules/sla/slaCurrentProducer.ts](../src/modules/sla/slaCurrentProducer.ts)

- L296 — variável: `politica`
- L300 — variável: `estadoDaSolicitacao`

### [src/modules/sla/slaCurrentProgress.repository.ts](../src/modules/sla/slaCurrentProgress.repository.ts)

- L72 — variável: `contagens`
- L79 — variável: `r`
- L124 — variável: `r`
- L161 — variável: `r`
- L229 — variável: `atual`

### [src/modules/sla/slaCurrentResult.repository.ts](../src/modules/sla/slaCurrentResult.repository.ts)

- L153 — parâmetro: `id`
- L157 — variável: `r`
- L208 — variável: `row`
- L255 — variável: `existente`
- L291 — variável: `salvo`

### [src/modules/sla/slaFactsAdapter.ts](../src/modules/sla/slaFactsAdapter.ts)

- L82 — variável: `r`
- L91 — parâmetro: `j`
- L93 — parâmetro: `j`
- L102 — variável: `r`

### [src/modules/sla/slaOperationalEvaluation.ts](../src/modules/sla/slaOperationalEvaluation.ts)

- L634 — variável: `isolamento`

### [src/modules/sla/slaPause.repository.ts](../src/modules/sla/slaPause.repository.ts)

- L176 — variável: `row`
- L225 — variável: `locked`
- L299 — variável: `row`
- L311 — variável: `row`
- L410 — variável: `locked`

### [src/modules/sla/slaPublication.repository.ts](../src/modules/sla/slaPublication.repository.ts)

- L176 — variável: `linha`

### [src/modules/sla/slaSuspensionSource.ts](../src/modules/sla/slaSuspensionSource.ts)

- L143 — parâmetro: `j`
- L176 — parâmetro: `j`

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

- L285 — variável: `user`
- L302 — variável: `[requester, professional]`
- L711 — variável: `result`
- L745 — variável: `existing`
- L768 — variável: `anon`

### [src/server.ts](../src/server.ts)

- L10 — parâmetro: `e`

### [src/shared/access/assignability.ts](../src/shared/access/assignability.ts)

- L136 — variável: `row`
- L170 — variável: `row`

### [src/shared/export/exportPolicy.ts](../src/shared/export/exportPolicy.ts)

- L167 — parâmetro: `item`

### [src/shared/middleware/upload.ts](../src/shared/middleware/upload.ts)

- L66 — parâmetro: `err`
- L212 — parâmetro: `err`

### [src/shared/middleware/uploadAssets.ts](../src/shared/middleware/uploadAssets.ts)

- L125 — parâmetro: `err`

### [src/shared/middleware/uploadAvatar.ts](../src/shared/middleware/uploadAvatar.ts)

- L70 — parâmetro: `err`

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

- L106 — retorno da função: `<anônima>()`

### [src/shared/utils/json.ts](../src/shared/utils/json.ts)

- L8 — parâmetro: `v`
- L8 — retorno da função: `<anônima>()`
