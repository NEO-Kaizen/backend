# Inventário de tipagens TypeScript

> Arquivo gerado por `npm run docs:types` a partir dos arquivos `src/**/*.ts` e do `tsconfig.json` do projeto. Não edite manualmente: rode o comando para atualizar. Não inclui dependências nem arquivos `.d.ts`.

## Resumo

- Arquivos-fonte analisados: **213**.
- Tipos nomeados: **439** — 306 interfaces, 130 aliases `type`, 3 classes e 0 enums.
- Declarações sem anotação explícita: **2760** — 1998 variáveis, 380 parâmetros e 382 retornos de funções/métodos.
- Declarações com tipo efetivo `any` detectado pelo checker: **51**; ocorrências com a palavra-chave `any` explícita no código-fonte: **0**.
- Arquivos com pelo menos uma declaração sem anotação: **165**; arquivos sem ocorrências são omitidos das seções 2 e 3.
- Erros de typecheck no momento da geração: **0** (mesmo `tsconfig.json`; 0 significa que `npm run typecheck` passa).

## Como interpretar

- **Tipados:** as definições abaixo mostram os tipos nomeados (interfaces, aliases, classes e enums) como estão declarados no código. As anotações de propriedades e membros aparecem nas próprias definições.
- **Sem anotação explícita:** a declaração não traz `: Tipo` no local indicado. Isso **não** significa necessariamente falta de tipo: o compilador pode inferi-lo pelo inicializador, contexto ou assinatura. A lista inclui variáveis (inclusive destructuring, `for...of`/`for...in` e variável de `catch`), parâmetros e retornos de funções, métodos e getters.
- **`any`:** o checker determinou tipo efetivo `any` para os itens listados. Em destructuring, o item é marcado quando o padrão ou qualquer elemento tem tipo `any`. A lista deve ser revisada priorizando as fronteiras com bibliotecas e APIs sem tipo suficientemente específico.
- **Linhas:** referem-se ao estado do código no momento da geração. Como os números mudam a cada alteração em `src/`, valide com `npm run docs:types:check` antes de publicar mudanças de tipagem.

## 1. Tipos nomeados e suas definições

### [src/configs.ts](../src/configs.ts)

#### L32 — interface SessionIdleConfig

```ts
export interface SessionIdleConfig {
  idleTimeoutSeconds: number;
  warningBeforeSeconds: number;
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

### [src/modules/auditHistory/auditHistory.repository.ts](../src/modules/auditHistory/auditHistory.repository.ts)

#### L6 — interface AuditAccessScope

```ts
export interface AuditAccessScope {
  readonly responsibleUserId: number | null;
}
```

#### L10 — interface AuditSummaryRow

```ts
interface AuditSummaryRow {
  audit_id: number;
  entity_type: string;
  action_type: string;
  user_id: number | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
  occurred_at: Date;
}
```

#### L21 — interface AuditCountRow

```ts
interface AuditCountRow {
  total: number | string;
}
```

#### L25 — interface StatusRow

```ts
export interface StatusRow {
  status_id: number;
  name: string;
  is_paused: boolean;
  is_terminal: boolean;
}
```

#### L32 — interface AuditHistoryDetailRow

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

#### L18 — interface SessionActivityEntry

```ts
interface SessionActivityEntry {
  /** Época (ms) da última requisição que contou como atividade. */
  readonly lastActivityAt: number;
}
```

### [src/modules/DTOs/auditHistory/AuditHistory.dto.ts](../src/modules/DTOs/auditHistory/AuditHistory.dto.ts)

#### L5 — interface AuditHistoryQuery

```ts
export interface AuditHistoryQuery {
  page?: number;
  limit?: number;
  entityType?: AuditEntityType;
}
```

#### L11 — interface AuditActor

```ts
export interface AuditActor {
  kind: "system" | "user";
  userId: number | null;
  displayName: string | null;
  /**
   * Snapshot do Perfil do ator no momento do evento. `null` em ações de
   * sistema e em eventos anteriores ao snapshot — nunca inferido do nome.
   */
  profile: ProfileReference | null;
}
```

#### L22 — interface AuditHistorySummary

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

#### L32 — interface AuditHistoryDetail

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

#### L55 — interface AuditHistoryListResponse

```ts
export interface AuditHistoryListResponse {
  items: AuditHistorySummary[];
  total: number;
  page: number;
  limit: number;
}
```

#### L62 — alias StatusTimeResponse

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

#### L10 — interface EvaluationSnapshot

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
  /** As 37 chaves na ordem de referência da matriz. */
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

#### L9 — interface CreateRequestPayload

```ts
export interface CreateRequestPayload {
  requester: RequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
  schedulePreferences?: SchedulePreferences; // até 3 horários
}
```

#### L20 — interface UpdateRequesterBlock

```ts
export interface UpdateRequesterBlock {
  area: string;
  department?: string;
  manager: string;
  additionalContact?: string;
}
```

#### L30 — interface UpdateInternalRequestPayload

```ts
export interface UpdateInternalRequestPayload {
  requester: UpdateRequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
}
```

#### L37 — interface ListRequestsQuery

```ts
export interface ListRequestsQuery {
  email: string;
  status?: string;
  page: number;
  pageSize: number;
}
```

#### L49 — alias ListRequestsInput

```ts
export type ListRequestsInput = Omit<ListRequestsQuery, "email"> & { email?: string };
```

#### L56 — interface UpdateStatusResponse

```ts
export interface UpdateStatusResponse {
  protocol: string;
  status: string;
  previous: string;
  next: string;
  lastUpdate: string;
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
  downloadUrl: string;
  canDownload: boolean;
}
```

#### L57 — interface PublicRequestDetails

```ts
export interface PublicRequestDetails {
  protocol: string;
  status: RequestStatus;
  openedAt: string;
  lastUpdate: string;
  lastTechnicalMessage: string | null;
  meeting: Meeting | null;
  requester: RequesterBlock;
  demand: DemandBlock;
  impacts: PublicOperationalImpacts;
}
```

#### L69 — interface RequesterRequestDetails

```ts
export interface RequesterRequestDetails extends Omit<PublicRequestDetails, "impacts"> {
  canCancel: boolean;
  cancelCycleRef?: string;
  canReopen: boolean;
  closureRef?: string;
  operational: RequesterOperational;
  complementary?: ComplementaryBlock;
  schedulePreferences: string[] | null;
  mappingDate: string | null;
  attachments: RequesterAttachment[];
}
```

#### L81 — alias TrackingDetailsResponse

```ts
export type TrackingDetailsResponse =
  | { mode: "public"; details: PublicRequestDetails }
  | { mode: "authenticated"; details: RequesterRequestDetails };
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

### [src/modules/internalNotes/internalNotes.repository.ts](../src/modules/internalNotes/internalNotes.repository.ts)

#### L14 — interface RequestIdentityRow

```ts
interface RequestIdentityRow {
  request_id: string;
  responsible_user_id: number | null;
  mapping_user_id: number | null;
}
```

#### L182 — alias MappingHistoryBaseRow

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

#### L53 — interface InternalNotesActor

```ts
export interface InternalNotesActor extends PermissionActor {
  readonly profileId: string;
  readonly profileName: string;
}
```

#### L95 — interface TimelineEntry

```ts
interface TimelineEntry {
  item: TimelineItem;
  timeMs: number;
  rank: number;
  id: bigint;
}
```

#### L203 — interface ActorSource

```ts
interface ActorSource {
  actor_user_id: number | null;
  actor_name: string | null;
  actor_profile_id: number | null;
  actor_profile_name: string | null;
}
```

### [src/modules/notifications/notifications.repository.ts](../src/modules/notifications/notifications.repository.ts)

#### L4 — interface NotificationRow

```ts
export interface NotificationRow {
  notification_id: string;
  event_type: string;
  payload: unknown;
  read_at: Date | string | null;
  created_at: Date | string;
}
```

#### L12 — interface NotificationCursor

```ts
export interface NotificationCursor {
  notificationId: string;
}
```

#### L134 — interface MarkReadRow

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

#### L12 — interface RequestRef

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

#### L56 — alias PendingItemRow

```ts
export type PendingItemRow = z.infer<typeof pendingItemRowSchema>;
```

#### L68 — alias PendingAttachmentRow

```ts
export type PendingAttachmentRow = z.infer<typeof pendingAttachmentRowSchema>;
```

#### L412 — alias PendingItemInsert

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

#### L425 — alias RespondFacts

```ts
export type RespondFacts = {
  requestedRemaining: number;
  attachmentSatisfied: boolean;
  currentStatusName: string;
};
```

#### L431 — alias ReviewDecisionInput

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

#### L441 — alias ReviewFacts

```ts
export type ReviewFacts = { hasReopen: boolean };
```

#### L443 — alias SavedPendingAttachment

```ts
export type SavedPendingAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};
```

#### L591 — alias PendingItemResponsePatch

```ts
export type PendingItemResponsePatch = { corrected_value: string } | { response_text: string };
```

#### L593 — interface PendingItemResponseInput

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

#### L606 — interface PendingItemResponseResult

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

#### L299 — alias PendingCaller

```ts
export type PendingCaller = {
  user?: AuthenticatedUser;
  permissions?: readonly EffectivePermission[];
  requesterIdentity?: { name: string; email: string } | null;
};
```

### [src/modules/portalConfig/portalConfig.mappers.ts](../src/modules/portalConfig/portalConfig.mappers.ts)

#### L29 — alias Palette

```ts
type Palette = "light" | "dark";
```

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

#### L67 — interface CriteriaRow

```ts
interface CriteriaRow {
  criterion_id: string;
  weight: number;
}
```

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

#### L16 — interface RequestEvaluationContext

```ts
interface RequestEvaluationContext {
  requestId: string;
  assigneeUserId: number | null;
  reopenRef: string | null;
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

#### L39 — interface ProfileActor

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
  /** Motor de Status v4 (issue #124): flags do status vigente. */
  status_id: number | null;
  is_terminal: boolean;
  is_restricted: boolean;
  /** Título da solicitação — compõe a Allowlist do Evento de Agendamento. */
  title: string;
}
```

#### L94 — interface MappingAssigneeCandidate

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

#### L155 — interface MappingTargetRow

```ts
export interface MappingTargetRow {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

#### L626 — interface MappingAppointmentUpdate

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

### [src/modules/requests/requests-reopen.service.ts](../src/modules/requests/requests-reopen.service.ts)

#### L21 — interface ReopenRequestInput

```ts
interface ReopenRequestInput {
  actor: PermissionActor;
  protocol: string;
  justification: string;
  closureRef: string;
  ipAddress?: string;
}
```

#### L29 — interface ReopenRequestResult

```ts
interface ReopenRequestResult {
  protocol: string;
  statusId: typeof REOPEN_TARGET.status_id;
  status: typeof REOPEN_TARGET.name;
}
```

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

#### L45 — interface LockedRequestClosure

```ts
interface LockedRequestClosure {
  request_id: string;
  status_id: number;
  closure_ref: string | null;
  meeting_scheduled_for: string | null;
  meeting_link: string | null;
}
```

#### L66 — interface RequestWriteState

```ts
interface RequestWriteState {
  status_id: number;
  closure_ref: string | null;
  reopen_ref: string | null;
  professional_id: string | null;
  mapping_professional_id: string | null;
}
```

#### L119 — interface YesNoDetailColumns

```ts
interface YesNoDetailColumns {
  flag: boolean | null;
  detail: string | null;
}
```

#### L234 — interface RequestInsertReturning

```ts
interface RequestInsertReturning {
  request_id: string;
  protocol: string;
  created_at: Date;
}
```

#### L423 — interface RequestSummaryRow

```ts
interface RequestSummaryRow {
  protocol: string;
  process_name: string;
  priority: RequestPriority | null;
  status: RequestStatus;
  assignee: string | null;
  requester_name: string;
  created_at: Date;
}
```

#### L503 — interface RequestWithOwner

```ts
export interface RequestWithOwner {
  detail: RequestDetail;
  requesterEmail: string;
  requesterUserId: number | null;
}
```

#### L578 — interface RequestAttachmentRow

```ts
export interface RequestAttachmentRow {
  attachment_id: string;
  file_name: string;
  content_type: string;
  size_bytes: string; // bigint do pg
}
```

#### L586 — interface SchedulePreferenceRow

```ts
export interface SchedulePreferenceRow {
  scheduled_for: Date | string;
}
```

#### L938 — interface CancellationContext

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

#### L984 — interface RequestStatusContext

```ts
export interface RequestStatusContext {
  request_id: string;
  protocol: string;
  created_at: Date | string;
  title: string;
  requester_user_id: number | null;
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

#### L1003 — interface RequestStatusTarget

```ts
export interface RequestStatusTarget {
  status_id: number;
  name: string;
  is_active: boolean;
  is_restricted: boolean;
  /** Alias camelCase mantido para os guards do serviço (projeção `is_public`). */
  isPublic: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
}
```

### [src/modules/requests/requests.schema.ts](../src/modules/requests/requests.schema.ts)

#### L157 — alias UpdateRequestPayload

```ts
export type UpdateRequestPayload = z.infer<typeof updateRequestPayloadSchema>;
```

#### L188 — alias AssignRequestPayload

```ts
export type AssignRequestPayload = z.infer<typeof assignRequestSchema>;
```

#### L212 — alias AssignAnalystPayload

```ts
export type AssignAnalystPayload = z.infer<typeof assignAnalystSchema>;
```

#### L228 — alias CancelRequestPayload

```ts
export type CancelRequestPayload = z.infer<typeof cancelRequestSchema>;
```

#### L241 — alias UpdateStatusPayload

```ts
export type UpdateStatusPayload = z.infer<typeof updateStatusSchema>;
```

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

#### L92 — interface AuthenticatedIdentity

```ts
interface AuthenticatedIdentity {
  fullName: string;
  email: string;
}
```

#### L97 — alias RequestActor

```ts
type RequestActor = PermissionActor;
```

#### L99 — interface RequestMutationAcknowledgement

```ts
interface RequestMutationAcknowledgement {
  readonly protocol: string;
  readonly updated: true;
}
```

#### L524 — interface TrackingCaller

```ts
export interface TrackingCaller {
  user?: AuthenticatedUser;
  requesterIdentity?: { name: string; email: string } | null;
}
```

#### L832 — interface InternalRequestRow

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

#### L4 — interface StatusTransitionTarget

```ts
export interface StatusTransitionTarget {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

#### L10 — interface StatusTransitionInput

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

#### L7 — interface StatusRow

```ts
export interface StatusRow {
  status_id: number;
  name: string;
  isPublic: boolean;
  isRestricted: boolean;
}
```

#### L14 — interface CategoryRow

```ts
interface CategoryRow {
  category_id: number;
  name: string;
}
```

#### L19 — interface RequestContextRow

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
  title: string;
}
```

#### L60 — interface TriageRow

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

#### L196 — interface ApplyRequestOutcomeInput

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

#### L64 — interface CommitTriageDecisionInput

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

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

#### L19 — interface UserSummaryRow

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

#### L31 — interface ProfileLookupRow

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

#### L56 — interface FindProfileByIdOptions

```ts
export interface FindProfileByIdOptions {
  readonly queryable?: Knex;
  readonly shouldLockForShare?: boolean;
}
```

#### L259 — interface UserProfileRow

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

#### L605 — interface AssignableProfessionalRow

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

#### L82 — alias AuditEntityType

```ts
export type AuditEntityType = keyof typeof auditCatalog;
```

#### L90 — alias ChangeOrigin

```ts
export type ChangeOrigin =
  "user" | "admin" | "system" | "requester" | "manual" | "internal" | "self";
```

#### L94 — alias AuditActionOf

```ts
export type AuditActionOf<E extends AuditEntityType> = (typeof auditCatalog)[E]["actions"][number];
```

#### L97 — alias ComposedAuditAction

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
   * Chaves de Permissão avaliadas na recusa (`*.access_denied`): ausentes no
   * gate ou presentes sem o vínculo suficiente (Custódia ou Posse) na linha.
   * Vazio nas demais ações: a chave que **autorizou** não é registrada.
   */
  deniedPermissionKeys?: readonly PermissionKey[];
}
```

#### L53 — alias AuditEntry

```ts
export type AuditEntry<
  E extends AuditEntityType = AuditEntityType,
  A extends ComposedAuditAction<E> = ComposedAuditAction<E>,
> = AuditEntryBase & { entityType: E; actionType: A };
```

#### L58 — interface ActorProfileRow

```ts
interface ActorProfileRow {
  profile_id: number;
  name: string;
}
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

#### L269 — alias PermissionKey

```ts
export type PermissionKey = (typeof PERMISSION_CATALOG)[number]["key"];
```

#### L271 — alias CatalogEntry

```ts
export type CatalogEntry = (typeof PERMISSION_CATALOG)[number];
```

#### L312 — interface PermissionGrantSource

```ts
export interface PermissionGrantSource {
  readonly permission_key: string;
  readonly custody: string;
}
```

#### L318 — interface EffectivePermission

```ts
export interface EffectivePermission {
  readonly key: PermissionKey;
  readonly custody: Custody;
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

### [src/shared/middleware/auth.ts](../src/shared/middleware/auth.ts)

#### L11 — interface AuthMiddlewareOptions

```ts
interface AuthMiddlewareOptions {
  /**
   * Quando `false`, a requisição apenas consulta a janela de inatividade.
   * Rotas de SSE e polling não representam atividade do usuário.
   */
  readonly shouldRenewSessionActivity?: boolean;
}
```

#### L19 — alias AuthMiddleware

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

### [src/shared/notifications/emitNotification.ts](../src/shared/notifications/emitNotification.ts)

#### L9 — interface CommittedNotification

```ts
export interface CommittedNotification {
  notificationId: string;
  recipientUserId: number;
}
```

### [src/shared/notifications/inAppNotificationChannel.ts](../src/shared/notifications/inAppNotificationChannel.ts)

#### L8 — interface InsertedNotificationRow

```ts
interface InsertedNotificationRow {
  notification_id: string;
  recipient_user_id: number;
}
```

### [src/shared/notifications/mappingScheduledNotification.ts](../src/shared/notifications/mappingScheduledNotification.ts)

#### L5 — interface MappingScheduledNotificationInput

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
  requestId: string;
  payload: NotificationPayload;
  dedupKey: string;
}
```

#### L12 — interface NotificationDelivery

```ts
export interface NotificationDelivery {
  notificationId: string;
  recipientUserId: number;
}
```

#### L23 — interface NotificationChannel

```ts
export interface NotificationChannel {
  readonly name: string;
  deliver(
    trx: Knex.Transaction,
    notification: NotificationToDeliver,
  ): Promise<NotificationDelivery | null>;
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

#### L85 — alias StatusChangedNotificationPayload

```ts
export type StatusChangedNotificationPayload = z.infer<typeof statusChangedPayloadSchema>;
```

#### L86 — alias MappingScheduledNotificationPayload

```ts
export type MappingScheduledNotificationPayload = z.infer<typeof mappingScheduledPayloadSchema>;
```

#### L87 — alias PendingItemRespondedNotificationPayload

```ts
export type PendingItemRespondedNotificationPayload = z.infer<
  typeof pendingItemRespondedPayloadSchema
>;
```

#### L90 — alias PendingItemRespondedUnassignedNotificationPayload

```ts
export type PendingItemRespondedUnassignedNotificationPayload = z.infer<
  typeof pendingItemRespondedUnassignedPayloadSchema
>;
```

#### L93 — alias ResponsibleAssignedNotificationPayload

```ts
export type ResponsibleAssignedNotificationPayload = z.infer<
  typeof responsibleAssignedPayloadSchema
>;
```

#### L96 — alias NotificationPayload

```ts
export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;
```

#### L121 — alias NotificationEventBase

```ts
export type NotificationEventBase = z.infer<typeof notificationEventBaseSchema>;
```

#### L208 — alias StatusChangedNotificationEvent

```ts
export type StatusChangedNotificationEvent = z.infer<typeof statusChangedEventSchema>;
```

#### L209 — alias MappingScheduledNotificationEvent

```ts
export type MappingScheduledNotificationEvent = z.infer<typeof mappingScheduledEventSchema>;
```

#### L210 — alias PendingItemRespondedNotificationEvent

```ts
export type PendingItemRespondedNotificationEvent = z.infer<typeof pendingItemRespondedEventSchema>;
```

#### L211 — alias PendingItemRespondedUnassignedNotificationEvent

```ts
export type PendingItemRespondedUnassignedNotificationEvent = z.infer<
  typeof pendingItemRespondedUnassignedEventSchema
>;
```

#### L214 — alias ResponsibleAssignedNotificationEvent

```ts
export type ResponsibleAssignedNotificationEvent = z.infer<typeof responsibleAssignedEventSchema>;
```

#### L215 — alias NotificationEvent

```ts
export type NotificationEvent = z.infer<typeof notificationEventSchema>;
```

#### L216 — alias NotificationEventType

```ts
export type NotificationEventType = NotificationEvent["type"];
```

#### L225 — alias PendingItemEventType

```ts
export type PendingItemEventType = (typeof PENDING_ITEM_EVENT_TYPES)[number];
```

#### L227 — alias PendingItemNotificationEvent

```ts
export type PendingItemNotificationEvent = Extract<
  NotificationEvent,
  { type: PendingItemEventType }
>;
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
  readonly pointer: RequestPointer;
}
```

#### L21 — interface PendingItemNotificationEventInput

```ts
export interface PendingItemNotificationEventInput {
  readonly action: PendingItemNotificationAction;
  readonly auditId: string;
}
```

#### L26 — interface PendingItemNotificationsInput

```ts
export interface PendingItemNotificationsInput {
  readonly request: PendingItemNotificationRequest;
  readonly actorUserId: number;
  readonly events: readonly PendingItemNotificationEventInput[];
}
```

#### L32 — interface PendingItemEventBuilder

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

#### L6 — alias StatusChangeSource

```ts
export type StatusChangeSource = "status_patch" | "triage_verdict";
```

#### L14 — interface StatusTarget

```ts
export interface StatusTarget {
  statusId: number;
  isPublic: boolean;
  isRestricted: boolean;
}
```

#### L20 — interface StatusChangedNotificationInput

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
  /** Status anterior; igual ao destino significa que não houve mudança. */
  previousStatusId: number | null;
  /** Status de destino; a visibilidade decide a audiência. */
  targetStatus: StatusTarget;
}
```

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

#### L6 — interface SavedAttachment

```ts
export interface SavedAttachment {
  fileName: string; // nome original do arquivo
  mimeType: string; // MIME detectado no upload
  sizeBytes: number; // tamanho em bytes
  storageKey: string; // chave relativa persistida no banco (basename)
  storagePath: string; // caminho absoluto em disco — uso interno, nunca exposto na API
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
  | "mapping.assign";
```

#### L36 — alias AuditTimelineAction

```ts
export type AuditTimelineAction =
  TimelineEventAction | "request.override_status_admin" | "request.status_override";
```

#### L39 — alias TimelineChangeOrigin

```ts
export type TimelineChangeOrigin = "admin" | "system" | "internal" | "requester" | null;
```

#### L41 — interface TimelineCursor

```ts
export interface TimelineCursor {
  t: Date;
  type: "note" | "event";
  id: string;
}
```

#### L47 — interface TimelineEventRow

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

#### L67 — interface TriageHistoryRow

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

#### L88 — interface MappingHistoryParticipant

```ts
export interface MappingHistoryParticipant {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L95 — interface MappingHistoryAssignee

```ts
export interface MappingHistoryAssignee {
  id: string;
  userId: number;
  name: string;
  email: string;
  jobTitle: string | null;
}
```

#### L104 — interface MappingHistoryRow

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

#### L21 — interface InternalAttachment

```ts
export interface InternalAttachment {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** `null` quando o download não é disponibilizado ao chamador. */
  downloadUrl: string | null;
  canDownload: boolean;
}
```

#### L30 — interface UnreadState

```ts
export interface UnreadState {
  count: number;
  hasUnread: boolean;
  lastUnreadAt: string | null;
}
```

#### L36 — interface CorrectionAlert

```ts
export interface CorrectionAlert {
  count: number;
  batchId: string;
}
```

#### L41 — interface PendingSummary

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
}
```

#### L123 — alias StatusMode

```ts
export type StatusMode = (typeof STATUS_MODES)[number];
```

#### L139 — interface PortalStatus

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
}
```

#### L153 — alias PortalStatusPatch

```ts
export type PortalStatusPatch = Omit<PortalStatus, "isPaused">;
```

#### L169 — alias PrioritizationCriterion

```ts
export type PrioritizationCriterion = (typeof PRIORITIZATION_CRITERIA)[number];
```

#### L174 — alias PrioritizationWeights

```ts
export type PrioritizationWeights = Record<PrioritizationCriterion, number>;
```

#### L177 — interface PortalConfig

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

#### L193 — alias PortalSections

```ts
export type PortalSections = Partial<PortalConfig>;
```

#### L195 — alias AccessSection

```ts
export type AccessSection = Pick<PortalConfig, "solicitationMode">;
```

#### L196 — alias IdentitySection

```ts
export type IdentitySection = Pick<PortalConfig, "platformName" | "protocolMask">;
```

#### L197 — alias ThemeSection

```ts
export type ThemeSection = Pick<PortalConfig, "theme">;
```

#### L198 — alias AssetsSection

```ts
export type AssetsSection = Pick<PortalConfig, "assets">;
```

#### L199 — alias CategoriesSection

```ts
export type CategoriesSection = Pick<PortalConfig, "categories">;
```

#### L200 — alias StatusesSection

```ts
export type StatusesSection = Pick<PortalConfig, "statuses">;
```

#### L201 — alias PrioritizationWeightsSection

```ts
export type PrioritizationWeightsSection = Pick<PortalConfig, "prioritizationWeights">;
```

#### L204 — interface CategoryRow

```ts
export interface CategoryRow {
  category_id: number;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  display_order: number | null;
}
```

#### L213 — interface StatusRow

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
}
```

### [src/shared/types/prioritization.ts](../src/shared/types/prioritization.ts)

#### L2 — interface CriterionRow

```ts
export interface CriterionRow {
  criterion_id: string;
  name: string;
  weight: number;
  active: boolean;
  display_order: number;
}
```

#### L17 — alias Classification

```ts
export type Classification = RequestPriority;
```

#### L20 — interface PriorityRangeRow

```ts
export interface PriorityRangeRow {
  priority_id: number;
  level: Classification;
  min_score: number;
  max_score: number;
}
```

#### L28 — interface EvaluationRow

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
  requesterName: string;
}
```

#### L14 — interface QueueMetricsResponse

```ts
export interface QueueMetricsResponse {
  totalRequests: number;
  unassignedRequests: number;
  inProgressRequests: number;
  overdueRequests: number;
}
```

#### L21 — alias QueuePriorityFilter

```ts
export type QueuePriorityFilter = RequestPriority | "nenhum";
```

#### L25 — alias QueueSortBy

```ts
export type QueueSortBy = (typeof QUEUE_SORT_BY)[number];
```

#### L29 — alias QueueSortOrder

```ts
export type QueueSortOrder = (typeof QUEUE_SORT_ORDER)[number];
```

#### L32 — interface QueueFilterQuery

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

#### L47 — interface QueueSortQuery

```ts
export interface QueueSortQuery {
  sortBy?: QueueSortBy;
  sortOrder?: QueueSortOrder;
}
```

#### L53 — alias QueueExportQuery

```ts
export type QueueExportQuery = QueueFilterQuery & QueueSortQuery;
```

#### L56 — interface QueueQuery

```ts
export interface QueueQuery extends QueueFilterQuery, QueueSortQuery {
  page: number;
  pageSize: number;
}
```

#### L61 — interface QueueAssignee

```ts
export interface QueueAssignee {
  id: string;
  name: string;
}
```

#### L66 — interface QueueItem

```ts
export interface QueueItem extends RequestSummary {
  requesterEmail: string;
  assigneeId: string | null;
}
```

#### L71 — interface QueueResponse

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

#### L32 — alias OperationalImpact

```ts
export type OperationalImpact = "Baixo" | "Médio" | "Alto" | "Crítico";
```

#### L34 — alias YesNoDetail

```ts
export type YesNoDetail = false | string;
```

#### L46 — alias RequestCategoryName

```ts
export type RequestCategoryName = string;
```

#### L48 — interface AttachmentMetadata

```ts
export interface AttachmentMetadata {
  fileName: string; // nome original do arquivo — máx. 255
  mimeType: string; // PDF, DOCX, XLSX, PNG ou JPG
  sizeBytes: number; // máximo 10 * 1024 * 1024 (10MB)
}
```

#### L54 — interface RequesterBlock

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

#### L65 — interface DemandBlock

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

#### L78 — interface OperationalBlock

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

#### L96 — interface ComplementaryBlock

```ts
export interface ComplementaryBlock {
  hasProcessDocumentation?: YesNoDetail; // existência de documentação do processo (+ links)
  hasSimilarSolution?: YesNoDetail; // existência de solução semelhante
  dependsOnOtherAreas?: YesNoDetail; // dependência de outras áreas (+ quais)
  handlesRestrictedInfo?: YesNoDetail; // tratamento de informações restritas (LGPD/sigilo)
  additionalNotes?: string; // observações adicionais, máx. 2.000
}
```

#### L104 — alias SchedulePreferences

```ts
export type SchedulePreferences = string[];
```

#### L106 — interface RequesterTable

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

#### L118 — interface AssignmentContextRow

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

#### L138 — interface AssignmentCandidateRow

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

#### L162 — interface InternalRequestRow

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

- L10 — variável: `app`

### [src/configs.ts](../src/configs.ts)

- L1 — variável: `NODE_ENV`
- L4 — variável: `key`
- L19 — variável: `raw`
- L23 — variável: `value`
- L43 — variável: `idleTimeoutSeconds`
- L44 — variável: `warningBeforeSeconds`
- L55 — variável: `sessionIdle`
- L57 — variável: `Config`
- L62 — parâmetro: `s`
- L62 — retorno da função: `<anônima>()`
- L90 — variável: `num`
- L91 — variável: `unit`

### [src/database/conection.ts](../src/database/conection.ts)

- L10 — variável: `db`

### [src/docs/components/parameters.ts](../src/docs/components/parameters.ts)

- L3 — variável: `protocolParam`
- L11 — variável: `appointmentIdParam`
- L19 — variável: `searchParam`
- L32 — variável: `createdFromParam`
- L42 — variável: `createdToParam`
- L51 — variável: `departmentParam`
- L60 — variável: `sortByParam`
- L73 — variável: `sortOrderParam`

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

### [src/docs/paths/auditHistory.ts](../src/docs/paths/auditHistory.ts)

- L5 — variável: `auditEntityTypes`

### [src/docs/paths/index.ts](../src/docs/paths/index.ts)

- L14 — variável: `paths`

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

### [src/docs/paths/users.ts](../src/docs/paths/users.ts)

- L3 — variável: `idParam`

### [src/docs/schemas/audit.ts](../src/docs/schemas/audit.ts)

- L3 — variável: `auditEntityTypes`
- L4 — parâmetro: `[entity, definition]`
- L4 — retorno da função: `<anônima>()`
- L4 — variável: `auditActionTypes`
- L5 — parâmetro: `action`
- L5 — retorno da função: `<anônima>()`
- L8 — variável: `AuditActor`
- L18 — variável: `AuditHistorySummary`
- L35 — variável: `AuditHistoryListResponse`
- L49 — variável: `AuditHistoryDetail`
- L98 — variável: `StatusTimeInterval`
- L148 — variável: `StatusTimeByStatus`
- L177 — variável: `StatusTimeResponse`

### [src/docs/schemas/auditHistory.ts](../src/docs/schemas/auditHistory.ts)

- L7 — variável: `AuditActor`
- L23 — variável: `AuditHistorySummary`
- L45 — variável: `AuditHistoryDetail`
- L99 — variável: `AuditHistoryListResponse`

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

### [src/docs/schemas/index.ts](../src/docs/schemas/index.ts)

- L201 — variável: `schemas`

### [src/docs/schemas/internalNotes.ts](../src/docs/schemas/internalNotes.ts)

- L8 — variável: `TimelineActor`
- L24 — variável: `TimelineNote`
- L36 — variável: `TimelineEvent`
- L73 — variável: `InternalNotesResponse`
- L93 — variável: `CreateInternalNoteRequest`
- L101 — variável: `MarkInternalNotesReadRequest`

### [src/docs/schemas/notifications.ts](../src/docs/schemas/notifications.ts)

- L3 — variável: `NotificationStatusChangedPayload`
- L17 — variável: `NotificationPendingItemRespondedPayload`
- L33 — variável: `NotificationPendingItemRespondedUnassignedPayload`
- L54 — variável: `NotificationResponsibleAssignedPayload`
- L72 — variável: `NotificationMappingScheduledPayload`
- L89 — variável: `NotificationPendingItemLifecyclePayload`
- L106 — variável: `NotificationPayload`
- L120 — variável: `NotificationItem`
- L145 — variável: `NotificationListResponse`
- L162 — variável: `NotificationUnreadCountResponse`
- L170 — variável: `NotificationMarkReadResponse`
- L183 — variável: `NotificationMarkAllReadResponse`

### [src/docs/schemas/pendingItems.ts](../src/docs/schemas/pendingItems.ts)

- L1 — variável: `PendingFieldRef`
- L19 — variável: `PendingAttachment`
- L31 — variável: `PendingItem`
- L90 — variável: `ListPendingItemsResponse`
- L103 — variável: `CreatePendingItemsBody`
- L133 — variável: `CreatePendingItemsResponse`
- L143 — variável: `ReviewPendingItemsBody`
- L169 — variável: `ReviewDecisionValidate`
- L179 — variável: `ReviewDecisionReopen`
- L189 — variável: `ReviewPendingItemsResponse`
- L198 — variável: `RespondPendingItemBody`
- L221 — variável: `PublicVerifyBody`
- L235 — variável: `PublicVerifyResponse`

### [src/docs/schemas/portal.ts](../src/docs/schemas/portal.ts)

- L7 — variável: `StatusMode`
- L17 — variável: `StatusToneTokens`
- L35 — variável: `ThemeGradient`
- L49 — variável: `ThemeTokens`
- L136 — variável: `PortalTheme`
- L149 — variável: `PortalAssets`
- L179 — variável: `PortalCategory`
- L194 — variável: `portalStatusPatchRequired`
- L207 — variável: `portalStatusPatchProperties`
- L224 — variável: `PortalStatus`
- L254 — variável: `PortalStatusPatch`
- L265 — variável: `PrioritizationWeights`
- L297 — variável: `PortalConfig`
- L331 — variável: `PortalSections`
- L359 — variável: `PortalAccessPatchBody`
- L372 — variável: `PortalIdentityPatchBody`
- L386 — variável: `PortalThemePatchBody`
- L395 — variável: `PortalCategoriesPatchBody`
- L409 — variável: `PortalStatusesPatchBody`
- L423 — variável: `PortalPrioritizationWeightsPatchBody`

### [src/docs/schemas/prioritization.ts](../src/docs/schemas/prioritization.ts)

- L1 — variável: `PrioritizationCriterion`
- L11 — variável: `PrioritizationCriteriaList`
- L22 — variável: `EvaluatePrioritizationRequest`
- L39 — variável: `EvaluatePrioritizationResponse`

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
- L12 — variável: `QueueAssignee`
- L21 — variável: `QueueItem`
- L57 — variável: `QueueResponse`
- L81 — variável: `MappingParticipant`
- L95 — variável: `MappingParticipantInput`
- L109 — variável: `MappingAssignee`
- L125 — variável: `MappingResponse`
- L196 — variável: `MappingHistoryResponse`
- L217 — variável: `MappingPayload`
- L270 — variável: `MappingAppointment`
- L324 — variável: `MappingAppointmentHistoryEntry`
- L349 — variável: `MappingAppointmentsResponse`
- L367 — variável: `CreateMappingAppointmentPayload`
- L394 — variável: `CancelMappingAppointmentPayload`
- L407 — variável: `RescheduleMappingAppointmentPayload`

### [src/docs/schemas/reports.ts](../src/docs/schemas/reports.ts)

- L1 — variável: `DashboardSituation`
- L6 — variável: `DashboardSummary`
- L26 — variável: `DashboardStatusMetric`
- L41 — variável: `DashboardPriorityMetric`
- L54 — variável: `DashboardCategoryMetric`
- L64 — variável: `DashboardTrendPoint`
- L73 — variável: `DashboardResponse`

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
- L135 — variável: `CreateRequestPayload`
- L152 — variável: `CreateRequestResponse`
- L162 — variável: `RequestSummary`
- L189 — variável: `PaginatedRequestSummary`
- L201 — variável: `PublicMeeting`
- L210 — variável: `PublicRequestDetail`
- L261 — variável: `Assignee`
- L275 — variável: `PrioritizationBlock`
- L293 — variável: `PendingSummary`
- L304 — variável: `UnreadState`
- L314 — variável: `CorrectionAlert`
- L323 — variável: `InternalAttachment`
- L335 — variável: `InternalRequestDetail`
- L408 — variável: `UpdateRequesterBlock`
- L419 — variável: `UpdateInternalRequestPayload`
- L432 — variável: `PublicOperationalImpacts`
- L453 — variável: `RequesterOperational`
- L486 — variável: `RequesterAttachment`
- L499 — variável: `PublicRequestDetails`
- L529 — variável: `ReopenRequestPayload`
- L549 — variável: `ReopenRequestResponse`
- L559 — variável: `CancelRequestPayload`
- L581 — variável: `CancelRequestResponse`
- L587 — variável: `RequesterRequestDetails`
- L672 — variável: `PublicTrackingResponse`
- L681 — variável: `AuthenticatedTrackingResponse`
- L690 — variável: `TrackingResponse`
- L698 — variável: `AssigneeSummary`
- L710 — variável: `AssignRequestPayload`
- L724 — variável: `AssignRequestResponse`
- L743 — variável: `AssignAnalystPayload`
- L766 — variável: `UpdateStatusPayload`
- L794 — variável: `UpdateStatusResponse`

### [src/docs/schemas/requestsInternal.ts](../src/docs/schemas/requestsInternal.ts)

- L1 — variável: `AssigneeSummary`
- L13 — variável: `RequestMutationAcknowledgement`
- L22 — variável: `RequestInternalDetail`
- L219 — variável: `AssignRequestResponse`
- L238 — variável: `RequestStatusChangeResponse`
- L250 — variável: `InternalRequestUpdate`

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

### [src/modules/auditHistory/auditHistory.controller.ts](../src/modules/auditHistory/auditHistory.controller.ts)

- L14 — variável: `parsed`
- L29 — variável: `id`
- L35 — variável: `detail`
- L47 — variável: `parsedParams`
- L51 — variável: `protocol`
- L53 — variável: `logs`
- L66 — variável: `parsedParams`
- L70 — variável: `protocol`
- L72 — variável: `result`

### [src/modules/auditHistory/auditHistory.repository.ts](../src/modules/auditHistory/auditHistory.repository.ts)

- L55 — retorno da função: `responsibleProtocols()`
- L63 — retorno da função: `responsibleMappingIds()`
- L72 — retorno da função: `responsiblePendingItemIds()`
- L89 — variável: `userId`
- L91 — parâmetro: `where`
- L91 — retorno da função: `<anônima>()`
- L93 — parâmetro: `requestScope`
- L93 — retorno da função: `<anônima>()`
- L98 — parâmetro: `mappingScope`
- L98 — retorno da função: `<anônima>()`
- L103 — parâmetro: `pendingScope`
- L103 — retorno da função: `<anônima>()`
- L104 — parâmetro: `pendingTarget`
- L104 — retorno da função: `<anônima>()`
- L117 — variável: `query`
- L136 — variável: `countQuery`
- L142 — variável: `totalRow`
- L143 — variável: `total`
- L145 — variável: `page`
- L146 — variável: `limit`
- L147 — variável: `offset`
- L148 — variável: `items`
- L197 — variável: `row`
- L205 — variável: `byProtocol`
- L210 — variável: `byItem`
- L257 — parâmetro: `rows`
- L257 — retorno da função: `<anônima>()`
- L263 — parâmetro: `rows`
- L263 — retorno da função: `<anônima>()`

### [src/modules/auditHistory/auditHistory.router.ts](../src/modules/auditHistory/auditHistory.router.ts)

- L11 — variável: `noStore`
- L20 — variável: `auditHistoryRoutes`
- L47 — variável: `auditLogsRouter`

### [src/modules/auditHistory/auditHistory.schema.ts](../src/modules/auditHistory/auditHistory.schema.ts)

- L5 — variável: `optionalPositiveInt`
- L9 — variável: `auditEntityNames`
- L11 — variável: `auditHistoryQuerySchema`
- L18 — parâmetro: `query`
- L18 — retorno da função: `<anônima>()`
- L22 — parâmetro: `query`
- L22 — retorno da função: `<anônima>()`
- L26 — parâmetro: `query`
- L26 — retorno da função: `<anônima>()`
- L30 — parâmetro: `query`
- L30 — retorno da função: `<anônima>()`
- L36 — variável: `auditProtocolParamsSchema`

### [src/modules/auditHistory/auditHistory.service.ts](../src/modules/auditHistory/auditHistory.service.ts)

- L44 — variável: `custody`
- L60 — variável: `{ items, total }`
- L62 — parâmetro: `row`
- L62 — retorno da função: `<anônima>()`
- L86 — variável: `previousMeetingSchema`
- L94 — variável: `occurredAt`
- L96 — variável: `userId`
- L97 — variável: `previousMeeting`
- L133 — variável: `row`
- L144 — variável: `scope`
- L146 — variável: `protocol`
- L147 — variável: `request`
- L148 — variável: `isVisible`
- L176 — variável: `parsedStatusName`
- L179 — variável: `statusId`
- L199 — variável: `[statuses, auditRows]`
- L203 — parâmetro: `status`
- L203 — retorno da função: `<anônima>()`
- L203 — variável: `statusIdByName`
- L204 — parâmetro: `status`
- L204 — retorno da função: `<anônima>()`
- L204 — variável: `statusNameById`
- L205 — variável: `pausedStatusIds`
- L206 — parâmetro: `status`
- L206 — retorno da função: `<anônima>()`
- L207 — parâmetro: `status`
- L207 — retorno da função: `<anônima>()`
- L208 — variável: `terminalStatusIds`
- L209 — parâmetro: `status`
- L209 — retorno da função: `<anônima>()`
- L210 — parâmetro: `status`
- L210 — retorno da função: `<anônima>()`
- L212 — variável: `chronologicalRows`
- L215 — variável: `row`
- L218 — variável: `statusTransition`
- L232 — variável: `occurredAt`
- L249 — variável: `openedAt`
- L255 — parâmetro: `row`
- L255 — retorno da função: `<anônima>()`
- L255 — variável: `earliestAuditRow`
- L258 — variável: `previousStatus`
- L264 — variável: `currentStatus`
- L268 — variável: `initialStatus`
- L290 — variável: `error`
- L346 — variável: `request`
- L348 — variável: `calculatedAt`
- L349 — variável: `summary`
- L371 — variável: `request`
- L373 — variável: `rows`
- L374 — parâmetro: `row`
- L374 — retorno da função: `<anônima>()`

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

- L4 — variável: `IDLE_TIMEOUT_MS`
- L12 — variável: `JWT_LIFETIME_MS`
- L16 — variável: `TOMBSTONE_RETENTION_MS`
- L31 — variável: `activityBySession`
- L47 — variável: `[sessionId, entry]`
- L55 — parâmetro: `now`
- L62 — variável: `entry`
- L63 — variável: `lastActivityAt`
- L72 — parâmetro: `now`
- L85 — parâmetro: `now`
- L86 — variável: `lastActivityAt`

### [src/modules/DTOs/users/UpdateProfileRequest.dto.ts](../src/modules/DTOs/users/UpdateProfileRequest.dto.ts)

- L15 — variável: `updateRequesterSelfSchema`
- L29 — variável: `updateRequesterSchema`
- L47 — variável: `updateProfileSchema`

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

- L33 — variável: `MAPPING_RECORD_ACTIONS`
- L35 — variável: `NOTE_COLUMNS`
- L79 — variável: `query`
- L85 — parâmetro: `builder`
- L85 — retorno da função: `<anônima>()`
- L86 — parâmetro: `nested`
- L86 — retorno da função: `<anônima>()`
- L110 — variável: `query`
- L112 — parâmetro: `scope`
- L112 — retorno da função: `<anônima>()`
- L114 — parâmetro: `requestScope`
- L114 — retorno da função: `<anônima>()`
- L120 — parâmetro: `mappingScope`
- L120 — retorno da função: `<anônima>()`
- L133 — variável: `auditId`
- L134 — parâmetro: `builder`
- L134 — retorno da função: `<anônima>()`
- L135 — parâmetro: `nested`
- L135 — retorno da função: `<anônima>()`
- L169 — variável: `query`
- L177 — variável: `row`
- L184 — variável: `TRIAGE_HISTORY_COLUMNS`
- L231 — variável: `latestAudit`
- L240 — variável: `rows`
- L242 — retorno da função: `<anônima>()`
- L275 — parâmetro: `row`
- L275 — retorno da função: `<anônima>()`
- L275 — variável: `mappingIds`
- L276 — variável: `professionalIds`
- L277 — parâmetro: `id`
- L277 — parâmetro: `row`
- L277 — retorno da função: `<anônima>()`
- L280 — variável: `[participantRows, assigneeRows]`
- L307 — variável: `participantsByMapping`
- L308 — variável: `participant`
- L309 — variável: `list`
- L318 — parâmetro: `assignee`
- L318 — retorno da função: `<anônima>()`
- L318 — variável: `assigneeById`
- L320 — parâmetro: `row`
- L320 — retorno da função: `<anônima>()`
- L337 — parâmetro: `row`
- L337 — retorno da função: `<anônima>()`
- L345 — variável: `rows`
- L349 — parâmetro: `row`
- L349 — retorno da função: `<anônima>()`
- L366 — parâmetro: `row`
- L366 — retorno da função: `<anônima>()`
- L383 — variável: `rows`
- L393 — variável: `row`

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

- L32 — variável: `EVENT_ID_PREFIX`
- L33 — variável: `NOTE_RANK`
- L34 — variável: `EVENT_RANK`
- L64 — variável: `request`
- L88 — variável: `payload`
- L126 — variável: `entries`
- L127 — variável: `page`
- L128 — variável: `oldest`
- L129 — variável: `nextCursor`
- L131 — parâmetro: `entry`
- L131 — retorno da função: `<anônima>()`
- L136 — variável: `parsed`
- L176 — variável: `numericId`
- L177 — variável: `statusName`
- L181 — variável: `userId`
- L182 — variável: `name`
- L186 — variável: `userId`
- L187 — variável: `name`
- L194 — variável: `name`
- L226 — variável: `date`
- L270 — parâmetro: `participant`
- L270 — retorno da função: `<anônima>()`
- L301 — variável: `userIds`
- L302 — variável: `professionalIds`
- L303 — variável: `statusIds`
- L305 — variável: `row`
- L307 — variável: `userId`
- L312 — variável: `statusId`
- L321 — variável: `[userNames, professionalNames, statusNames]`
- L327 — parâmetro: `row`
- L327 — retorno da função: `<anônima>()`
- L350 — variável: `requestId`
- L351 — variável: `cursor`
- L352 — variável: `pageLimit`
- L354 — variável: `readState`
- L356 — variável: `[noteRows, eventRows, unseenCount, triageRows, mappingRows]`
- L364 — variável: `events`
- L365 — variável: `notes`
- L366 — variável: `{ items, nextCursor }`
- L383 — variável: `requestId`
- L384 — variável: `internalNoteId`
- L389 — variável: `note`
- L403 — variável: `requestId`
- L404 — variável: `note`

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

- L16 — variável: `NOTIFICATION_COLUMNS`
- L34 — variável: `row`
- L50 — variável: `query`
- L63 — variável: `anchorCreatedAt`
- L106 — variável: `anchorCreatedAt`
- L125 — variável: `row`
- L143 — variável: `updated`
- L152 — variável: `row`
- L156 — variável: `existing`
- L167 — variável: `updated`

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

- L9 — variável: `{ checkRateLimit }`
- L28 — variável: `p`
- L35 — variável: `protocol`
- L36 — variável: `parsed`
- L38 — variável: `result`
- L48 — variável: `protocol`
- L49 — variável: `result`
- L54 — variável: `protocol`
- L55 — variável: `pendingItemId`
- L58 — variável: `item`
- L69 — variável: `protocol`
- L70 — variável: `pendingItemId`
- L73 — variável: `file`
- L75 — variável: `result`
- L86 — variável: `protocol`
- L87 — variável: `parsed`
- L89 — variável: `result`
- L99 — variável: `protocol`
- L100 — variável: `body`
- L105 — variável: `key`
- L109 — variável: `parsed`

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

- L26 — variável: `pendingFieldValueSchema`
- L29 — variável: `dbBigIntStringSchema`
- L31 — parâmetro: `value`
- L31 — retorno da função: `<anônima>()`
- L33 — variável: `dbTimestampSchema`
- L36 — variável: `pendingItemRowSchema`
- L59 — variável: `pendingAttachmentRowSchema`
- L65 — parâmetro: `value`
- L65 — retorno da função: `<anônima>()`
- L71 — variável: `parsed`
- L94 — variável: `conn`
- L95 — variável: `row`
- L128 — variável: `conn`
- L129 — variável: `row`
- L158 — retorno da função: `currentPendingRows()`
- L165 — parâmetro: `query`
- L165 — retorno da função: `<anônima>()`
- L173 — retorno da função: `lockActiveRequest()`
- L174 — variável: `request`
- L176 — variável: `status`
- L192 — variável: `custodian`
- L222 — variável: `row`
- L235 — variável: `conn`
- L236 — variável: `row`
- L246 — variável: `conn`
- L247 — variável: `rows`
- L257 — variável: `conn`
- L258 — variável: `row`
- L269 — variável: `grouped`
- L272 — variável: `conn`
- L273 — variável: `rows`
- L278 — variável: `row`
- L279 — variável: `attachment`
- L280 — variável: `list`
- L292 — variável: `conn`
- L293 — variável: `row`
- L306 — variável: `conn`
- L307 — variável: `rows`
- L312 — parâmetro: `r`
- L312 — retorno da função: `<anônima>()`
- L312 — variável: `map`
- L313 — variável: `requested`
- L314 — variável: `responded`
- L315 — variável: `validated`
- L328 — variável: `conn`
- L330 — variável: `rows`
- L339 — variável: `byBatch`
- L340 — variável: `row`
- L341 — variável: `entry`
- L342 — variável: `count`
- L349 — variável: `candidates`
- L350 — parâmetro: `[, s]`
- L350 — retorno da função: `<anônima>()`
- L354 — variável: `requiresAttachment`
- L358 — parâmetro: `[batchId]`
- L358 — retorno da função: `<anônima>()`
- L362 — parâmetro: `r`
- L362 — retorno da função: `<anônima>()`
- L362 — variável: `requiresSet`
- L364 — variável: `attachmentCounts`
- L366 — variável: `counts`
- L376 — variável: `c`
- L379 — variável: `[batchId, summary]`
- L390 — variável: `conn`
- L391 — variável: `row`
- L397 — variável: `count`
- L399 — variável: `lastUnreadAt`
- L404 — variável: `row`
- L497 — variável: `conn`
- L498 — variável: `rows`
- L518 — variável: `current`
- L531 — parâmetro: `row`
- L531 — retorno da função: `<anônima>()`
- L531 — variável: `toInsert`
- L547 — variável: `pendingStatusId`
- L582 — variável: `rows`
- L620 — variável: `current`
- L621 — variável: `row`
- L622 — variável: `currentItem`
- L635 — variável: `auditId`
- L646 — variável: `requestedCount`
- L650 — variável: `requestedRemaining`
- L652 — variável: `requiresAttachment`
- L655 — variável: `attachmentSatisfied`
- L659 — variável: `nextStatusName`
- L666 — variável: `statusId`
- L680 — variável: `updated`
- L693 — parâmetro: `trx`
- L693 — retorno da função: `<anônima>()`
- L736 — variável: `current`
- L738 — variável: `currentBatch`
- L743 — parâmetro: `{ id }`
- L743 — retorno da função: `<anônima>()`
- L746 — variável: `currentStatuses`
- L747 — parâmetro: `{ pending_item_id, status }`
- L747 — retorno da função: `<anônima>()`
- L749 — parâmetro: `{ id }`
- L749 — retorno da função: `<anônima>()`
- L755 — variável: `hasReopen`
- L757 — variável: `actionAuditIds`
- L758 — variável: `rememberFirstAudit`
- L762 — variável: `dec`
- L763 — variável: `currentStatus`
- L775 — variável: `validateAuditId`
- L801 — variável: `reopenAuditId`
- L816 — variável: `nextStatusName`
- L818 — variável: `statusId`
- L830 — variável: `rows`
- L833 — parâmetro: `d`
- L833 — retorno da função: `<anônima>()`
- L856 — variável: `col`
- L858 — variável: `v`
- L862 — variável: `requesterRow`
- L884 — variável: `col`
- L887 — variável: `category`
- L930 — variável: `col`
- L957 — variável: `entry`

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

- L43 — variável: `TERMINAL_STATUSES`
- L55 — variável: `request`
- L74 — variável: `{ result, notifications }`
- L100 — parâmetro: `userId`
- L100 — retorno da função: `<anônima>()`
- L108 — variável: `assigneeUserId`
- L126 — parâmetro: `row`
- L126 — retorno da função: `<anônima>()`
- L126 — variável: `bases`
- L127 — variável: `base`
- L131 — parâmetro: `b`
- L131 — retorno da função: `<anônima>()`
- L131 — variável: `attachmentsByItem`
- L134 — variável: `base`
- L135 — variável: `atts`
- L136 — parâmetro: `a`
- L136 — retorno da função: `<anônima>()`
- L136 — variável: `attachments`
- L144 — variável: `currentValue`
- L147 — variável: `parsed`
- L156 — variável: `corrected`
- L159 — variável: `parsed`
- L179 — variável: `request`
- L195 — variável: `observation`
- L196 — variável: `items`
- L197 — variável: `hasObservation`
- L198 — variável: `hasItems`
- L208 — variável: `raw`
- L214 — variável: `item`
- L215 — variável: `fieldKey`
- L237 — variável: `batchId`
- L238 — variável: `requestAttachment`
- L255 — variável: `item`
- L256 — variável: `fieldKey`
- L257 — variável: `snapshot`
- L274 — parâmetro: `trx`
- L274 — retorno da função: `<anônima>()`
- L274 — variável: `createdRows`
- L275 — variável: `{ rows: insertedRows, auditId }`
- L286 — variável: `notifications`
- L295 — variável: `mapped`
- L305 — variável: `TRACKING_INVALID_IDENTITY`
- L322 — variável: `nameOk`
- L323 — variável: `emailOk`
- L340 — variável: `request`
- L343 — variável: `actor`
- L348 — variável: `canReadAssigned`
- L353 — variável: `canRespondOwn`
- L382 — variável: `request`
- L385 — variável: `actor`
- L407 — variável: `request`
- L408 — variável: `rows`
- L409 — variável: `items`
- L418 — variável: `openRow`
- L419 — parâmetro: `row`
- L419 — retorno da função: `<anônima>()`
- L421 — variável: `targetRow`
- L422 — variável: `batchId`
- L423 — variável: `requestAttachment`
- L425 — parâmetro: `row`
- L425 — retorno da função: `<anônima>()`
- L437 — variável: `{ request, actorEmail }`
- L443 — variável: `row`
- L451 — variável: `type`
- L469 — variável: `response`
- L482 — parâmetro: `trx`
- L482 — retorno da função: `<anônima>()`
- L482 — variável: `updated`
- L483 — variável: `result`
- L493 — parâmetro: `facts`
- L493 — retorno da função: `<anônima>()`
- L501 — variável: `actorUserId`
- L502 — variável: `audience`
- L508 — variável: `committedNotifications`
- L522 — variável: `list`
- L539 — variável: `{ request }`
- L545 — variável: `row`
- L561 — variável: `[saved]`
- L571 — variável: `err`
- L611 — variável: `date`
- L633 — variável: `nullableComplement`
- L663 — variável: `request`
- L673 — variável: `batchId`
- L674 — variável: `batchRows`
- L677 — parâmetro: `row`
- L677 — retorno da função: `<anônima>()`
- L677 — variável: `byId`
- L679 — variável: `decision`
- L680 — variável: `row`
- L682 — variável: `status`
- L694 — parâmetro: `decision`
- L694 — retorno da função: `<anônima>()`
- L698 — variável: `row`
- L699 — variável: `fieldKey`
- L708 — parâmetro: `trx`
- L708 — retorno da função: `<anônima>()`
- L708 — variável: `decidedRows`
- L709 — variável: `{ rows: reviewedRows, actionAuditIds }`
- L719 — parâmetro: `facts`
- L719 — retorno da função: `<anônima>()`
- L723 — variável: `notifications`
- L726 — parâmetro: `[action, auditId]`
- L726 — retorno da função: `<anônima>()`
- L732 — variável: `mapped`
- L742 — variável: `mode`
- L747 — variável: `found`
- L749 — variável: `nameOk`
- L750 — variável: `emailOk`

### [src/modules/portalConfig/portalConfig.cache.ts](../src/modules/portalConfig/portalConfig.cache.ts)

- L7 — variável: `PORTAL_MODE_KEY`
- L8 — variável: `PORTAL_CONFIG_KEY`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L28 — variável: `id`
- L39 — variável: `getSections`
- L44 — variável: `response`
- L65 — variável: `getConfig`
- L66 — variável: `response`
- L74 — variável: `updateAccess`
- L75 — variável: `parsed`
- L80 — variável: `response`
- L84 — variável: `updateDashboardInactivityThreshold`
- L88 — variável: `parsed`
- L93 — variável: `response`
- L104 — variável: `updateIdentity`
- L105 — variável: `parsed`
- L110 — variável: `response`
- L118 — variável: `updateTheme`
- L119 — variável: `parsed`
- L124 — variável: `response`
- L132 — variável: `updateAssets`
- L137 — variável: `rawAssets`
- L138 — variável: `filesMap`
- L139 — parâmetro: `list`
- L139 — retorno da função: `<anônima>()`
- L139 — variável: `hasBinary`
- L152 — variável: `validated`
- L160 — variável: `files`
- L168 — variável: `[fieldName, fileArray]`
- L170 — variável: `file`
- L176 — variável: `targetDir`
- L178 — variável: `saved`
- L179 — parâmetro: `[, file]`
- L179 — retorno da função: `<anônima>()`
- L181 — parâmetro: `[fieldName]`
- L181 — retorno da função: `<anônima>()`
- L185 — parâmetro: `attachment`
- L185 — parâmetro: `index`
- L185 — retorno da função: `<anônima>()`
- L186 — variável: `fieldName`
- L196 — variável: `response`
- L198 — variável: `err`
- L211 — variável: `updateCategories`
- L212 — variável: `parsed`
- L217 — variável: `response`
- L225 — variável: `updateStatuses`
- L226 — variável: `parsed`
- L231 — variável: `response`
- L239 — variável: `updatePrioritizationWeights`
- L243 — variável: `parsed`
- L248 — variável: `response`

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

- L22 — variável: `source`
- L23 — variável: `row`
- L46 — variável: `source`
- L54 — variável: `source`
- L60 — variável: `source`
- L73 — variável: `source`
- L141 — variável: `now`
- L159 — variável: `now`
- L187 — variável: `category`
- L205 — parâmetro: `c`
- L205 — retorno da função: `<anônima>()`
- L205 — variável: `keepIds`
- L227 — parâmetro: `index`
- L227 — parâmetro: `status`
- L227 — retorno da função: `<anônima>()`
- L227 — variável: `orderById`
- L229 — variável: `status`
- L230 — variável: `orderNumber`
- L231 — variável: `triageMode`
- L232 — variável: `mappingMode`
- L233 — variável: `isTerminal`
- L234 — variável: `row`
- L255 — parâmetro: `status`
- L255 — retorno da função: `<anônima>()`
- L255 — variável: `keepIds`
- L257 — variável: `omitted`
- L262 — variável: `nextOrder`
- L263 — variável: `row`
- L287 — variável: `[contractKey, weight]`
- L288 — variável: `criterionId`

### [src/modules/portalConfig/portalConfig.router.ts](../src/modules/portalConfig/portalConfig.router.ts)

- L22 — variável: `portalConfigRoutes`

### [src/modules/portalConfig/portalConfig.schema.ts](../src/modules/portalConfig/portalConfig.schema.ts)

- L22 — variável: `hexColorSchema`
- L26 — variável: `ThemeGradientSchema`
- L39 — variável: `StatusToneSchema`
- L47 — variável: `statusTonesShape`
- L48 — parâmetro: `tone`
- L48 — retorno da função: `<anônima>()`
- L51 — variável: `tokenShape`
- L52 — parâmetro: `key`
- L52 — retorno da função: `<anônima>()`
- L55 — variável: `ThemePaletteSchema`
- L63 — variável: `updateThemeSchema`
- L74 — variável: `updateAccessSchema`
- L82 — variável: `updateIdentitySchema`
- L99 — parâmetro: `identity`
- L99 — retorno da função: `<anônima>()`
- L106 — variável: `portalCategorySchema`
- L115 — variável: `updateCategoriesSchema`
- L121 — parâmetro: `categories`
- L121 — parâmetro: `ctx`
- L121 — retorno da função: `<anônima>()`
- L122 — variável: `seen`
- L123 — parâmetro: `category`
- L123 — parâmetro: `index`
- L123 — retorno da função: `<anônima>()`
- L124 — variável: `key`
- L134 — parâmetro: `category`
- L134 — retorno da função: `<anônima>()`
- L145 — variável: `StatusModeSchema`
- L149 — variável: `portalStatusSchema`
- L169 — parâmetro: `ctx`
- L169 — parâmetro: `status`
- L169 — retorno da função: `<anônima>()`
- L179 — variável: `updateStatusesSchema`
- L185 — parâmetro: `ctx`
- L185 — parâmetro: `statuses`
- L185 — retorno da função: `<anônima>()`
- L186 — variável: `seenNames`
- L187 — parâmetro: `index`
- L187 — parâmetro: `status`
- L187 — retorno da função: `<anônima>()`
- L188 — variável: `nameKey`
- L216 — parâmetro: `status`
- L216 — retorno da função: `<anônima>()`
- L232 — variável: `prioritizationWeightSchema`
- L238 — variável: `updatePrioritizationWeightsSchema`
- L246 — parâmetro: `ctx`
- L246 — parâmetro: `{ prioritizationWeights }`
- L246 — retorno da função: `<anônima>()`
- L247 — variável: `missing`
- L248 — parâmetro: `criterion`
- L248 — retorno da função: `<anônima>()`
- L259 — variável: `updateDashboardInactivityThresholdSchema`
- L275 — variável: `assetUrlSchema`
- L281 — parâmetro: `url`
- L281 — retorno da função: `<anônima>()`
- L285 — variável: `portalAssetsPatchSchema`
- L299 — parâmetro: `assets`
- L299 — retorno da função: `<anônima>()`

### [src/modules/portalConfig/portalConfig.service.ts](../src/modules/portalConfig/portalConfig.service.ts)

- L42 — retorno da função: `assetsFromRow()`
- L85 — parâmetro: `permission`
- L85 — retorno da função: `<anônima>()`
- L85 — variável: `readableKeys`
- L86 — variável: `config`
- L126 — variável: `[settings, themeRow, categories, statuses, criteria]`
- L134 — variável: `theme`
- L142 — parâmetro: `cat`
- L142 — retorno da função: `<anônima>()`
- L150 — parâmetro: `c`
- L150 — retorno da função: `<anônima>()`
- L151 — variável: `key`
- L167 — variável: `result`
- L180 — parâmetro: `trx`
- L180 — retorno da função: `<anônima>()`
- L183 — variável: `settings`
- L184 — variável: `previous`
- L205 — parâmetro: `trx`
- L205 — retorno da função: `<anônima>()`
- L208 — variável: `settings`
- L209 — variável: `previous`
- L234 — parâmetro: `trx`
- L234 — retorno da função: `<anônima>()`
- L237 — variável: `settings`
- L238 — variável: `previous`
- L245 — variável: `updated`
- L246 — variável: `newValue`
- L272 — parâmetro: `trx`
- L272 — retorno da função: `<anônima>()`
- L276 — variável: `themeRow`
- L277 — variável: `previousTheme`
- L278 — variável: `columns`
- L303 — parâmetro: `trx`
- L303 — retorno da função: `<anônima>()`
- L306 — variável: `settings`
- L307 — variável: `previous`
- L311 — variável: `updated`
- L312 — variável: `newValue`
- L335 — parâmetro: `trx`
- L335 — retorno da função: `<anônima>()`
- L338 — variável: `prevRows`
- L339 — parâmetro: `cat`
- L339 — retorno da função: `<anônima>()`
- L339 — variável: `previous`
- L369 — parâmetro: `trx`
- L369 — retorno da função: `<anônima>()`
- L372 — variável: `prevRows`
- L373 — variável: `previous`
- L374 — parâmetro: `st`
- L374 — retorno da função: `<anônima>()`
- L374 — variável: `prevById`
- L375 — parâmetro: `s`
- L375 — retorno da função: `<anônima>()`
- L375 — variável: `incomingById`
- L377 — variável: `coreId`
- L378 — variável: `existing`
- L387 — variável: `incoming`
- L445 — parâmetro: `status`
- L445 — retorno da função: `<anônima>()`
- L461 — parâmetro: `trx`
- L461 — retorno da função: `<anônima>()`
- L464 — variável: `prevRows`
- L465 — variável: `previous`
- L466 — parâmetro: `c`
- L466 — retorno da função: `<anônima>()`
- L467 — variável: `key`

### [src/modules/prioritization/prioritization.controller.ts](../src/modules/prioritization/prioritization.controller.ts)

- L10 — variável: `protocolParamsSchema`
- L14 — variável: `listCriteria`
- L15 — variável: `response`
- L20 — variável: `evaluateScore`
- L21 — variável: `parsedParams`
- L26 — variável: `parsed`
- L32 — variável: `response`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L39 — variável: `scoreRounded`
- L58 — variável: `row`
- L73 — variável: `data`
- L83 — variável: `rows`
- L89 — variável: `row`

### [src/modules/prioritization/prioritization.router.ts](../src/modules/prioritization/prioritization.router.ts)

- L9 — variável: `prioritizationRoutes`

### [src/modules/prioritization/prioritization.schema.ts](../src/modules/prioritization/prioritization.schema.ts)

- L5 — variável: `noteSchema`
- L12 — variável: `criterionKeySchema`
- L24 — variável: `evaluateScoreSchema`
- L25 — parâmetro: `notes`
- L25 — retorno da função: `<anônima>()`

### [src/modules/prioritization/prioritization.service.ts](../src/modules/prioritization/prioritization.service.ts)

- L22 — variável: `rows`
- L23 — parâmetro: `row`
- L23 — retorno da função: `<anônima>()`
- L43 — variável: `observed`
- L47 — retorno da função: `<anônima>()`
- L47 — variável: `canEvaluate`
- L67 — variável: `criteria`
- L71 — variável: `score`
- L72 — variável: `classification`
- L80 — parâmetro: `trx`
- L80 — retorno da função: `<anônima>()`
- L80 — variável: `evaluation`
- L82 — variável: `current`
- L95 — variável: `previous`
- L104 — variável: `row`
- L151 — parâmetro: `row`
- L151 — retorno da função: `<anônima>()`
- L151 — variável: `validIds`
- L153 — parâmetro: `row`
- L153 — retorno da função: `<anônima>()`
- L153 — variável: `missing`
- L155 — parâmetro: `row`
- L155 — retorno da função: `<anônima>()`
- L155 — variável: `list`
- L159 — parâmetro: `key`
- L159 — retorno da função: `<anônima>()`
- L159 — variável: `unknown`
- L167 — variável: `shown`
- L173 — variável: `somaPonderada`
- L174 — parâmetro: `acc`
- L174 — parâmetro: `row`
- L174 — retorno da função: `<anônima>()`
- L177 — parâmetro: `acc`
- L177 — parâmetro: `row`
- L177 — retorno da função: `<anônima>()`
- L177 — variável: `somaPesos`
- L188 — variável: `range`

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

- L45 — variável: `id`
- L60 — variável: `PROFILE_NAME_CONSTRAINTS`
- L68 — parâmetro: `conflictMessage`
- L72 — variável: `error`
- L73 — variável: `hasNameConflict`
- L118 — variável: `existing`
- L142 — variável: `loss`
- L161 — variável: `loss`
- L166 — variável: `protocols`
- L181 — variável: `rows`
- L182 — parâmetro: `row`
- L182 — retorno da função: `<anônima>()`
- L182 — variável: `grants`
- L183 — variável: `grantsByProfile`
- L185 — variável: `grant`
- L186 — variável: `list`
- L191 — parâmetro: `row`
- L191 — retorno da função: `<anônima>()`
- L198 — variável: `id`
- L199 — variável: `row`
- L211 — parâmetro: `entry`
- L211 — retorno da função: `<anônima>()`
- L230 — variável: `permissions`
- L231 — variável: `flags`
- L241 — retorno da função: `<anônima>()`
- L241 — variável: `created`
- L242 — parâmetro: `trx`
- L242 — retorno da função: `<anônima>()`
- L243 — variável: `row`
- L273 — variável: `id`
- L274 — variável: `current`
- L280 — variável: `currentPermissions`
- L291 — variável: `nextPermissions`
- L295 — variável: `nextFlags`
- L302 — parâmetro: `permission`
- L302 — retorno da função: `<anônima>()`
- L323 — variável: `currentState`
- L324 — variável: `nextState`
- L343 — retorno da função: `<anônima>()`
- L344 — parâmetro: `trx`
- L344 — retorno da função: `<anônima>()`
- L389 — variável: `id`
- L390 — variável: `current`
- L417 — variável: `currentPermissions`
- L420 — retorno da função: `<anônima>()`
- L421 — parâmetro: `trx`
- L421 — retorno da função: `<anônima>()`
- L457 — variável: `id`
- L458 — variável: `source`
- L464 — variável: `sourcePermissions`
- L465 — variável: `flags`
- L475 — variável: `description`
- L477 — retorno da função: `<anônima>()`
- L477 — variável: `created`
- L478 — parâmetro: `trx`
- L478 — retorno da função: `<anônima>()`
- L479 — variável: `row`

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

- L117 — variável: `findMappingRequestContext`
- L121 — variável: `row`
- L161 — variável: `resolveMappingTarget`
- L171 — retorno da função: `<anônima>()`
- L183 — variável: `findMappingAssigneeCandidate`
- L191 — variável: `row`
- L210 — retorno da função: `currentMappingRows()`
- L217 — parâmetro: `query`
- L217 — retorno da função: `<anônima>()`
- L237 — variável: `findCurrentMapping`
- L241 — variável: `row`
- L250 — variável: `findLatestOpenMapping`
- L254 — variável: `row`
- L264 — variável: `findMappingById`
- L269 — variável: `row`
- L280 — variável: `findLatestActiveAppointment`
- L285 — variável: `query`
- L294 — variável: `row`
- L299 — variável: `findAppointmentById`
- L305 — variável: `query`
- L321 — variável: `listAppointments`
- L332 — variável: `listAppointmentHistory`
- L365 — variável: `findMappingParticipants`
- L385 — variável: `findMappingParticipantsByMappingIds`
- L389 — variável: `result`
- L394 — variável: `rows`
- L406 — variável: `row`
- L407 — variável: `list`
- L419 — variável: `findMappingAssigneesByProfessionalIds`
- L423 — variável: `uniqueIds`
- L428 — variável: `rows`
- L444 — parâmetro: `row`
- L444 — retorno da função: `<anônima>()`
- L453 — variável: `resolveParticipantUsers`
- L461 — variável: `rows`
- L472 — parâmetro: `id`
- L472 — retorno da função: `<anônima>()`
- L472 — variável: `invalid`
- L473 — parâmetro: `r`
- L473 — retorno da função: `<anônima>()`
- L473 — variável: `row`
- L482 — parâmetro: `row`
- L482 — retorno da função: `<anônima>()`
- L489 — variável: `insertMapping`
- L503 — variável: `[row]`
- L533 — variável: `updateMapping`
- L570 — variável: `updateRequestMappingMeeting`
- L591 — variável: `clearRequestMappingAssignee`
- L604 — variável: `replaceMappingParticipants`
- L616 — parâmetro: `participant`
- L616 — retorno da função: `<anônima>()`
- L641 — variável: `updateMappingAppointment`
- L668 — variável: `insertMappingAppointmentEvent`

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
- L1040 — parâmetro: `participant`
- L1040 — retorno da função: `<anônima>()`
- L1047 — variável: `assigneeCandidate`
- L1057 — variável: `scheduledAt`
- L1058 — variável: `committedNotifications`
- L1072 — variável: `response`
- L1099 — variável: `createMappingAppointmentService`
- L1119 — variável: `listMappingAppointmentsService`
- L1124 — variável: `context`
- L1141 — variável: `[appointments, history]`
- L1146 — parâmetro: `appointment`
- L1146 — retorno da função: `<anônima>()`
- L1146 — variável: `professionals`
- L1149 — variável: `[participantsByMapping, assignees]`
- L1152 — parâmetro: `appointment`
- L1152 — retorno da função: `<anônima>()`
- L1159 — parâmetro: `appointment`
- L1159 — retorno da função: `<anônima>()`
- L1181 — variável: `[participants, assigneeCandidate]`
- L1194 — variável: `confirmMappingAppointmentService`
- L1204 — parâmetro: `context`
- L1204 — parâmetro: `trx`
- L1204 — retorno da função: `<anônima>()`
- L1205 — variável: `appointment`
- L1229 — variável: `now`
- L1253 — variável: `updated`
- L1263 — variável: `cancelMappingAppointmentService`
- L1274 — parâmetro: `context`
- L1274 — parâmetro: `trx`
- L1274 — retorno da função: `<anônima>()`
- L1275 — variável: `appointment`
- L1296 — variável: `reason`
- L1297 — variável: `now`
- L1332 — variável: `updated`
- L1343 — variável: `rescheduleMappingAppointmentService`
- L1350 — variável: `result`
- L1353 — parâmetro: `context`
- L1353 — parâmetro: `trx`
- L1353 — retorno da função: `<anônima>()`
- L1354 — variável: `appointment`
- L1375 — variável: `currentValues`
- L1376 — variável: `values`
- L1378 — variável: `missing`
- L1385 — variável: `professionalId`
- L1386 — variável: `designationChanged`
- L1408 — variável: `candidate`
- L1429 — variável: `participants`
- L1433 — parâmetro: `participant`
- L1440 — variável: `now`
- L1441 — variável: `reason`
- L1442 — variável: `changeOrigin`
- L1458 — variável: `newMappingId`
- L1469 — variável: `previousAuditValues`
- L1475 — variável: `nextAuditValues`
- L1497 — variável: `mappingAuditId`
- L1535 — variável: `scheduledAt`
- L1536 — variável: `committed`

### [src/modules/queue/queue.controller.ts](../src/modules/queue/queue.controller.ts)

- L8 — variável: `getMetricsController`
- L9 — variável: `metrics`
- L14 — variável: `centralizedQueue`
- L15 — variável: `parsed`
- L21 — variável: `result`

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
- L27 — variável: `query`
- L42 — variável: `result`
- L49 — retorno da função: `<anônima>()`
- L68 — variável: `findQueueRequests`
- L71 — variável: `{ limit, offset }`
- L73 — variável: `baseQuery`
- L86 — variável: `countQuery`
- L88 — variável: `itemsQuery`
- L104 — variável: `[countResult, items]`
- L105 — variável: `total`
- L116 — variável: `fetchAllDepartments`
- L117 — variável: `rows`
- L125 — variável: `seen`
- L127 — parâmetro: `row`
- L127 — retorno da função: `<anônima>()`
- L128 — parâmetro: `department`
- L128 — retorno da função: `<anônima>()`
- L129 — variável: `key`
- L136 — variável: `fetchAllAssignees`
- L137 — variável: `profileIds`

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

- L21 — variável: `resolveQueueScope`
- L22 — variável: `scope`
- L36 — variável: `resolveNoteCustodianUserId`
- L37 — variável: `custody`
- L45 — variável: `getQueueMetricsService`
- L56 — variável: `listQueueService`
- L60 — variável: `{ page, pageSize, assigneeId, sortBy, sortOrder, ...queueFilters }`
- L61 — variável: `offset`
- L63 — variável: `repoUnassigned`
- L64 — variável: `repoAssigneeId`
- L66 — variável: `scopedUserId`
- L67 — variável: `noteCustodianUserId`
- L69 — variável: `[{ items, total }, assignees, departments]`
- L87 — variável: `totalPages`
- L90 — variável: `effectivePage`
- L92 — parâmetro: `item`
- L92 — retorno da função: `<anônima>()`
- L92 — variável: `formattedData`

### [src/modules/queue/queue.sort.ts](../src/modules/queue/queue.sort.ts)

- L10 — variável: `SORT_COLUMNS`
- L34 — variável: `direction`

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

- L10 — variável: `parsed`
- L13 — variável: `dateIssue`
- L14 — parâmetro: `issue`
- L14 — retorno da função: `<anônima>()`
- L23 — variável: `parsed`
- L29 — variável: `file`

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

- L6 — variável: `reportsRoutes`
- L7 — parâmetro: `_req`
- L7 — parâmetro: `next`
- L7 — parâmetro: `res`
- L7 — retorno da função: `<anônima>()`

### [src/modules/reports/reports.schema.ts](../src/modules/reports/reports.schema.ts)

- L5 — variável: `optionalDate`
- L6 — variável: `optionalId`
- L8 — variável: `dashboardQuerySchema`
- L18 — parâmetro: `query`
- L18 — retorno da função: `<anônima>()`
- L22 — parâmetro: `query`
- L22 — retorno da função: `<anônima>()`

### [src/modules/reports/reports.service.ts](../src/modules/reports/reports.service.ts)

- L17 — variável: `CSV_HEADERS`
- L32 — variável: `dateTimeFormatter`
- L42 — variável: `filenameDateFormatter`
- L50 — variável: `[indicators, summary, byStatus, byPriority, byCategory, openedOverTime, filterOptions]`
- L71 — parâmetro: `item`
- L71 — retorno da função: `<anônima>()`
- L75 — parâmetro: `item`
- L75 — retorno da função: `<anônima>()`
- L79 — parâmetro: `item`
- L79 — retorno da função: `<anônima>()`
- L92 — parâmetro: `item`
- L92 — retorno da função: `<anônima>()`
- L99 — parâmetro: `item`
- L104 — parâmetro: `item`
- L104 — retorno da função: `<anônima>()`
- L109 — parâmetro: `item`
- L109 — retorno da função: `<anônima>()`
- L119 — variável: `date`
- L130 — variável: `record`
- L131 — variável: `assessment`
- L144 — variável: `raw`
- L145 — variável: `protectedValue`
- L174 — variável: `scope`
- L178 — variável: `scopedUserId`
- L179 — variável: `rows`
- L180 — variável: `lines`

### [src/modules/requests/requests-reopen.service.ts](../src/modules/requests/requests-reopen.service.ts)

- L14 — variável: `REOPEN_TARGET`
- L19 — variável: `REOPEN_PUBLIC_MESSAGE`
- L44 — variável: `protocol`
- L49 — variável: `justification`
- L57 — parâmetro: `trx`
- L57 — retorno da função: `<anônima>()`
- L58 — variável: `request`
- L63 — variável: `previousStatusId`
- L83 — variável: `previousMeeting`

### [src/modules/requests/requests.controller.ts](../src/modules/requests/requests.controller.ts)

- L30 — variável: `userId`
- L39 — variável: `getRequestsByProtocol`
- L40 — variável: `protocol`
- L42 — variável: `foundRequest`
- L50 — variável: `getTracking`
- L51 — variável: `protocol`
- L53 — variável: `response`
- L61 — variável: `postReopenRequest`
- L62 — variável: `protocol`
- L63 — variável: `parsed`
- L65 — variável: `{ message, fields }`
- L72 — variável: `response`
- L85 — variável: `getInternalRequestByProtocol`
- L89 — variável: `protocol`
- L91 — variável: `request`
- L98 — variável: `protocol`
- L116 — variável: `id`
- L129 — variável: `patchInternalRequestByProtocol`
- L133 — variável: `protocol`
- L135 — variável: `parsed`
- L137 — variável: `{ message, fields }`
- L141 — variável: `updated`
- L151 — variável: `postRequest`
- L165 — variável: `parsed`
- L169 — variável: `multerFiles`
- L170 — variável: `attachments`
- L172 — variável: `savedAttachments`
- L174 — variável: `response`
- L183 — variável: `getRequestsByEmail`
- L191 — variável: `parsed`
- L197 — variável: `requests`
- L209 — variável: `parsed`
- L215 — variável: `requests`
- L220 — variável: `getAssignees`
- L224 — variável: `patchAssignee`
- L225 — variável: `protocol`
- L227 — variável: `parsed`
- L232 — variável: `response`
- L242 — variável: `patchInternalAssignee`
- L243 — variável: `protocol`
- L245 — variável: `parsed`
- L250 — variável: `response`
- L260 — variável: `patchRequestStatus`
- L261 — variável: `protocol`
- L263 — variável: `parsed`
- L268 — variável: `response`
- L278 — variável: `postCancelRequest`
- L279 — variável: `protocol`
- L280 — variável: `parsed`
- L282 — variável: `{ fields, message }`
- L286 — variável: `response`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L42 — variável: `INITIAL_REQUEST_STATUS`
- L89 — variável: `{ request_id, meeting_scheduled_for, meeting_link }`
- L92 — variável: `mapping`
- L100 — variável: `reopenedAt`
- L157 — variável: `email`
- L204 — variável: `row`
- L218 — variável: `requesterId`
- L241 — variável: `result`
- L245 — variável: `row`
- L262 — variável: `email`
- L263 — variável: `requestId`
- L265 — variável: `manualControls`
- L266 — variável: `processDocumentation`
- L267 — variável: `similarSolution`
- L268 — variável: `otherAreas`
- L269 — variável: `restrictedInfo`
- L271 — variável: `insertedRows`
- L330 — variável: `row`
- L349 — parâmetro: `scheduledFor`
- L349 — retorno da função: `<anônima>()`
- L368 — parâmetro: `attachment`
- L368 — retorno da função: `<anônima>()`
- L385 — parâmetro: `trx`
- L385 — retorno da função: `<anônima>()`
- L386 — variável: `categoryId`
- L392 — variável: `statusId`
- L393 — variável: `requesterId`
- L394 — variável: `saved`
- L403 — variável: `email`
- L418 — variável: `row`
- L433 — variável: `PUBLIC_STATUS_SUMMARY_SQL`
- L436 — retorno da função: `baseSummaryQuery()`
- L453 — parâmetro: `builder`
- L453 — retorno da função: `<anônima>()`
- L463 — variável: `countRows`
- L469 — variável: `total`
- L471 — variável: `rows`
- L486 — parâmetro: `row`
- L486 — retorno da função: `<anônima>()`
- L512 — variável: `response`
- L545 — variável: `meetingScheduledFor`
- L547 — variável: `meeting`
- L551 — variável: `openedAt`
- L593 — variável: `hasMapping`
- L595 — variável: `query`
- L623 — variável: `baseSelect`
- L694 — variável: `mappingSelect`
- L738 — variável: `row`
- L741 — parâmetro: `query`
- L741 — retorno da função: `<anônima>()`
- L766 — variável: `profileIds`
- L792 — variável: `numericId`
- L844 — variável: `hasMapping`
- L866 — variável: `query`
- L878 — variável: `row`
- L926 — variável: `statusId`
- L927 — variável: `expectedStatusId`
- L959 — variável: `triages`
- L1018 — variável: `hasMappingColumn`
- L1037 — variável: `query`
- L1049 — variável: `row`
- L1077 — retorno da função: `<anônima>()`
- L1136 — variável: `manualControls`
- L1137 — variável: `processDocumentation`
- L1138 — variável: `similarSolution`
- L1139 — variável: `otherAreas`
- L1140 — variável: `restrictedInfo`

### [src/modules/requests/requests.router.ts](../src/modules/requests/requests.router.ts)

- L25 — variável: `requestsRoutes`

### [src/modules/requests/requests.schema.ts](../src/modules/requests/requests.schema.ts)

- L15 — variável: `reopenJustificationSchema`
- L17 — variável: `reopenRequestSchema`
- L22 — variável: `yesNoDetailSchema`
- L32 — variável: `requesterSchema`
- L41 — variável: `demandSchema`
- L52 — variável: `operationalSchema`
- L79 — variável: `complementarySchema`
- L87 — variável: `isRealCalendarDateTime`
- L88 — variável: `[datePart, timePart]`
- L89 — variável: `[year, month, day]`
- L90 — variável: `[hour = 0, minute = 0]`
- L93 — variável: `lastDay`
- L97 — variável: `createRequestPayloadSchema`
- L116 — parâmetro: `preferences`
- L116 — retorno da função: `<anônima>()`
- L133 — variável: `todaySaoPauloYmd`
- L135 — variável: `desiredDeadlineUpdateSchema`
- L138 — parâmetro: `value`
- L138 — retorno da função: `<anônima>()`
- L142 — variável: `operationalUpdateSchema`
- L148 — variável: `updateRequesterSchema`
- L150 — variável: `updateRequestPayloadSchema`
- L159 — variável: `listRequestsQuerySchema`
- L180 — variável: `listAuthenticatedRequestsQuerySchema`
- L182 — variável: `assignRequestSchema`
- L193 — variável: `analystIdSchema`
- L195 — variável: `assignAnalystSchema`
- L200 — parâmetro: `ctx`
- L200 — parâmetro: `data`
- L200 — retorno da função: `<anônima>()`
- L201 — variável: `hasAssignee`
- L202 — variável: `hasMapping`
- L221 — variável: `cancelRequestSchema`
- L230 — variável: `updateStatusSchema`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L132 — variável: `user`
- L145 — variável: `normalizedProtocol`
- L147 — variável: `found`
- L157 — variável: `identity`
- L158 — variável: `isOwner`
- L174 — retorno da função: `registerRequest()`
- L182 — variável: `payload`
- L188 — variável: `err`
- L198 — variável: `identity`
- L215 — variável: `email`
- L224 — variável: `normalizedEmail`
- L260 — parâmetro: `value`
- L260 — retorno da função: `<anônima>()`
- L268 — variável: `request`
- L280 — parâmetro: `row`
- L280 — retorno da função: `<anônima>()`
- L290 — variável: `canReadInternalNotes`
- L294 — variável: `canReadPendingItems`
- L300 — variável: `requestId`
- L301 — variável: `[attachments, schedulePreferences, evaluation]`
- L310 — variável: `meeting`
- L320 — retorno da função: `<anônima>()`
- L320 — variável: `pendingSummary`
- L330 — variável: `summary`
- L331 — variável: `correctionAlert`
- L332 — variável: `unreadRaw`
- L371 — variável: `openedAt`
- L372 — variável: `lastUpdate`
- L374 — variável: `assigneeUserId`
- L375 — variável: `mappingUserId`
- L377 — variável: `assignee`
- L386 — variável: `mappingAssignee`
- L450 — parâmetro: `row`
- L450 — retorno da função: `<anônima>()`
- L454 — parâmetro: `attachment`
- L454 — retorno da função: `<anônima>()`
- L493 — variável: `trimmed`
- L500 — variável: `record`
- L504 — variável: `{ __triage: _triage, observations: _obs, ...rest }`
- L529 — variável: `TRACKING_INVALID_IDENTITY`
- L532 — variável: `scheduledFor`
- L598 — variável: `openedAt`
- L616 — variável: `INITIAL_CANCEL_CYCLE`
- L628 — parâmetro: `trx`
- L628 — retorno da função: `<anônima>()`
- L629 — variável: `locked`
- L631 — variável: `request`
- L650 — variável: `lastTechnicalMessage`
- L679 — variável: `requestId`
- L680 — variável: `[attachments, schedulePreferences]`
- L685 — variável: `meeting`
- L686 — variável: `complementary`
- L689 — variável: `{ impacts, ...base }`
- L690 — variável: `closureRef`
- L695 — variável: `canCancel`
- L720 — parâmetro: `preference`
- L720 — retorno da função: `<anônima>()`
- L725 — parâmetro: `attachment`
- L725 — retorno da função: `<anônima>()`
- L757 — variável: `row`
- L774 — variável: `mode`
- L785 — variável: `row`
- L787 — variável: `nameOk`
- L790 — variável: `emailOk`
- L812 — variável: `normalizedProtocol`
- L939 — variável: `request`
- L945 — parâmetro: `row`
- L945 — retorno da função: `<anônima>()`
- L950 — parâmetro: `trx`
- L950 — retorno da função: `<anônima>()`
- L969 — variável: `updatedRequest`
- L991 — variável: `RN010_ELIGIBLE_SCREENING`
- L1028 — variável: `candidate`
- L1029 — variável: `assignable`
- L1043 — variável: `candidate`
- L1044 — variável: `assignable`
- L1061 — variável: `error`
- L1085 — variável: `request`
- L1091 — parâmetro: `row`
- L1091 — retorno da função: `<anônima>()`
- L1101 — variável: `assignee`
- L1104 — retorno da função: `<anônima>()`
- L1108 — variável: `previousId`
- L1109 — variável: `nextId`
- L1111 — variável: `auditNext`
- L1112 — variável: `auditPrev`
- L1115 — variável: `action`
- L1117 — variável: `shouldAdvanceStatus`
- L1125 — variável: `previousMapping`
- L1126 — variável: `auditPrevMapping`
- L1132 — parâmetro: `trx`
- L1132 — retorno da função: `<anônima>()`
- L1136 — variável: `auditId`
- L1220 — variável: `request`
- L1226 — parâmetro: `row`
- L1226 — retorno da função: `<anônima>()`
- L1236 — variável: `hasAssignee`
- L1237 — variável: `hasMapping`
- L1242 — variável: `raw`
- L1244 — variável: `previous`
- L1245 — variável: `auditPrev`
- L1248 — parâmetro: `trx`
- L1248 — retorno da função: `<anônima>()`
- L1266 — retorno da função: `<anônima>()`
- L1266 — variável: `resolved`
- L1269 — variável: `previous`
- L1270 — variável: `auditPrev`
- L1273 — variável: `previousMapping`
- L1274 — variável: `auditPrevMapping`
- L1277 — variável: `action`
- L1278 — variável: `shouldAdvance`
- L1281 — parâmetro: `trx`
- L1281 — retorno da função: `<anônima>()`
- L1289 — variável: `auditId`
- L1352 — variável: `raw`
- L1354 — variável: `previous`
- L1355 — variável: `auditPrev`
- L1358 — parâmetro: `trx`
- L1358 — retorno da função: `<anônima>()`
- L1376 — retorno da função: `<anônima>()`
- L1376 — variável: `resolved`
- L1379 — variável: `previous`
- L1380 — variável: `auditPrev`
- L1383 — variável: `previousAssignee`
- L1384 — variável: `auditPrevAssignee`
- L1387 — variável: `action`
- L1388 — parâmetro: `trx`
- L1388 — retorno da função: `<anônima>()`
- L1396 — variável: `auditId`
- L1444 — variável: `updatedRequest`
- L1514 — variável: `current`
- L1548 — variável: `request`
- L1554 — parâmetro: `row`
- L1554 — retorno da função: `<anônima>()`
- L1562 — variável: `target`
- L1590 — variável: `requiresOverride`
- L1592 — variável: `hasStatusOverride`
- L1615 — variável: `changeOrigin`
- L1617 — parâmetro: `trx`
- L1617 — retorno da função: `<anônima>()`
- L1617 — variável: `{ lastUpdate, committed }`
- L1618 — variável: `locked`
- L1632 — variável: `current`
- L1645 — variável: `persistedAt`
- L1657 — variável: `auditId`
- L1682 — variável: `committedNotifications`

### [src/modules/requests/statusTransition.ts](../src/modules/requests/statusTransition.ts)

- L29 — variável: `lastTechnicalMessage`
- L38 — variável: `query`
- L42 — variável: `rows`
- L43 — variável: `row`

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

- L79 — variável: `TRIAGE_COLUMNS`
- L132 — variável: `row`
- L166 — retorno da função: `<anônima>()`
- L188 — variável: `raw`
- L208 — variável: `{ protocol, categoryId, statusId, isStatusPublic, lastTechnicalMessage, expectedStatusId, updatedBy, trx, }`
- L218 — variável: `source`
- L245 — variável: `updatedRows`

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

- L82 — variável: `{ protocol, request, triage, categoryId, exitStatus, actor, ipAddress }`
- L84 — parâmetro: `trx`
- L84 — retorno da função: `<anônima>()`
- L85 — variável: `current`
- L106 — variável: `triageAuditId`
- L174 — variável: `request`
- L179 — variável: `canAccess`
- L196 — variável: `request`
- L219 — variável: `canAccess`
- L236 — variável: `exitStatus`
- L257 — variável: `categoryName`
- L259 — variável: `newCategory`
- L294 — variável: `committedNotifications`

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

- L40 — variável: `PROFILE_LOOKUP_COLUMNS`
- L66 — variável: `{ queryable = db, shouldLockForShare = false }`
- L67 — variável: `query`
- L104 — variável: `conn`
- L105 — variável: `rows`
- L115 — parâmetro: `row`
- L115 — retorno da função: `<anônima>()`
- L129 — variável: `row`
- L171 — variável: `inserted`
- L181 — variável: `row`
- L215 — variável: `corporateEmail`
- L219 — variável: `hasRequester`
- L284 — variável: `user`
- L301 — variável: `[requester, professional]`
- L333 — retorno da função: `<anônima>()`
- L366 — variável: `updated`
- L377 — variável: `adopted`
- L414 — variável: `specialties`
- L415 — variável: `attendedCategoryIds`
- L418 — variável: `updated`
- L456 — retorno da função: `baseQuery()`
- L459 — parâmetro: `builder`
- L459 — retorno da função: `<anônima>()`
- L464 — variável: `escapedSearch`
- L465 — parâmetro: `inner`
- L465 — retorno da função: `<anônima>()`
- L475 — variável: `countRows`
- L478 — variável: `total`
- L480 — variável: `rows`
- L498 — parâmetro: `row`
- L498 — retorno da função: `<anônima>()`
- L521 — variável: `updated`
- L542 — variável: `updated`
- L558 — variável: `rows`
- L560 — retorno da função: `<anônima>()`
- L572 — parâmetro: `row`
- L572 — retorno da função: `<anônima>()`
- L593 — variável: `updated`
- L622 — variável: `row`
- L632 — variável: `assignableProfileIds`
- L635 — variável: `query`
- L647 — variável: `rows`
- L661 — variável: `categoryMap`
- L662 — variável: `categories`
- L665 — variável: `cat`
- L673 — parâmetro: `row`
- L673 — retorno da função: `<anônima>()`
- L673 — variável: `professionalIds`
- L674 — variável: `counts`
- L679 — variável: `countByProfessional`
- L680 — variável: `c`
- L684 — parâmetro: `row`
- L684 — retorno da função: `<anônima>()`
- L687 — variável: `part`
- L688 — variável: `id`
- L690 — variável: `name`
- L709 — variável: `fetchUserMetrics`
- L710 — variável: `result`
- L744 — variável: `existing`
- L749 — variável: `next`
- L767 — variável: `anon`
- L801 — retorno da função: `findRequesterByUserId()`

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

- L18 — variável: `router`

### [src/server.ts](../src/server.ts)

- L5 — variável: `PORT`
- L8 — parâmetro: `e`
- L8 — retorno da função: `<anônima>()`
- L10 — retorno da função: `<anônima>()`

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
- L103 — variável: `requesterUserId`
- L125 — parâmetro: `trx`
- L125 — retorno da função: `<anônima>()`

### [src/shared/audit/accessDenied.ts](../src/shared/audit/accessDenied.ts)

- L21 — parâmetro: `trx`
- L21 — retorno da função: `<anônima>()`

### [src/shared/audit/auditCatalog.ts](../src/shared/audit/auditCatalog.ts)

- L13 — variável: `auditCatalog`
- L110 — parâmetro: `action`
- L110 — retorno da função: `<anônima>()`

### [src/shared/audit/auditLogger.ts](../src/shared/audit/auditLogger.ts)

- L43 — variável: `row`
- L118 — variável: `isStatusTransition`
- L120 — variável: `[statusId, previousStatusId]`
- L130 — variável: `actorProfile`
- L132 — variável: `rows`
- L155 — variável: `row`

### [src/shared/audit/statusTransition.ts](../src/shared/audit/statusTransition.ts)

- L3 — variável: `requestStatusTransitionActions`
- L11 — variável: `requestStatusTransitionActionSet`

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
- L147 — parâmetro: `profile`
- L147 — retorno da função: `<anônima>()`
- L147 — variável: `rootProfiles`
- L153 — variável: `seenNames`
- L155 — variável: `profile`
- L161 — variável: `seenKeys`
- L163 — variável: `grant`

### [src/shared/catalog/fieldCatalog.ts](../src/shared/catalog/fieldCatalog.ts)

- L6 — variável: `FIELD_KEYS`
- L162 — variável: `value`
- L164 — variável: `date`

### [src/shared/catalog/permissionCatalog.ts](../src/shared/catalog/permissionCatalog.ts)

- L12 — variável: `CUSTODIES`
- L37 — variável: `PERMISSION_CATALOG`
- L274 — variável: `ASSIGNABILITY_PREDICATES`
- L279 — variável: `DEFINITION_BY_KEY`
- L280 — parâmetro: `entry`
- L280 — retorno da função: `<anônima>()`
- L283 — variável: `ORDER_BY_KEY`
- L284 — parâmetro: `entry`
- L284 — parâmetro: `index`
- L284 — retorno da função: `<anônima>()`
- L288 — variável: `entry`
- L331 — variável: `seen`
- L334 — variável: `grant`
- L335 — variável: `entry`
- L363 — variável: `permission`
- L364 — variável: `dependency`
- L371 — parâmetro: `left`
- L371 — parâmetro: `right`
- L371 — retorno da função: `<anônima>()`
- L373 — parâmetro: `{ key, custody }`
- L373 — retorno da função: `<anônima>()`
- L381 — variável: `keys`
- L383 — variável: `entry`
- L393 — variável: `acceptsGlobal`
- L404 — variável: `entry`
- L405 — variável: `dependency`

### [src/shared/datetime/businessDay.ts](../src/shared/datetime/businessDay.ts)

- L4 — variável: `BUSINESS_TIME_ZONE`
- L6 — variável: `UTC_TIME_ZONE`

### [src/shared/errors/AppError.ts](../src/shared/errors/AppError.ts)

- L5 — parâmetro: `statusCode`

### [src/shared/middleware/accessMode.ts](../src/shared/middleware/accessMode.ts)

- L7 — variável: `COOKIE_NAME`
- L24 — retorno da função: `requireAccessMode()`
- L32 — variável: `error`
- L39 — variável: `hasSessionCookie`

### [src/shared/middleware/auth.ts](../src/shared/middleware/auth.ts)

- L9 — variável: `COOKIE_NAME`
- L42 — variável: `shouldRenewSessionActivity`
- L59 — variável: `userState`
- L71 — variável: `scope`
- L78 — variável: `isPendingChangeAllowedRoute`
- L90 — variável: `tokenPasswordChangedAt`
- L91 — variável: `currentPasswordChangedAt`
- L101 — variável: `sessionInfo`
- L131 — variável: `error`
- L137 — variável: `authMiddleware`
- L140 — variável: `nonRenewingAuthMiddleware`

### [src/shared/middleware/dualAuth.ts](../src/shared/middleware/dualAuth.ts)

- L24 — variável: `hasCookie`
- L31 — variável: `identity`

### [src/shared/middleware/errorHandler.ts](../src/shared/middleware/errorHandler.ts)

- L25 — variável: `fields`
- L34 — variável: `maybeHttp`
- L35 — variável: `statusCode`

### [src/shared/middleware/rateLimit.ts](../src/shared/middleware/rateLimit.ts)

- L7 — retorno da função: `createRateLimiter()`
- L8 — variável: `{ windowMs, limit, keyGenerator }`
- L9 — variável: `buckets`
- L12 — variável: `normalized`
- L13 — variável: `now`
- L14 — variável: `arr`
- L15 — parâmetro: `t`
- L15 — retorno da função: `<anônima>()`
- L15 — variável: `recent`

### [src/shared/middleware/requirePermission.ts](../src/shared/middleware/requirePermission.ts)

- L23 — variável: `profileId`
- L37 — variável: `protocol`
- L38 — variável: `note`
- L51 — variável: `resource`
- L54 — variável: `routePath`
- L82 — retorno da função: `requireAnyPermission()`
- L83 — variável: `requiredKeys`
- L100 — variável: `permissions`
- L103 — parâmetro: `permission`
- L103 — retorno da função: `<anônima>()`
- L115 — retorno da função: `requirePermission()`
- L123 — retorno da função: `requirePermissionIfSession()`
- L124 — variável: `gate`

### [src/shared/middleware/upload.ts](../src/shared/middleware/upload.ts)

- L6 — variável: `ALLOWED_MIMES`
- L14 — variável: `ALLOWED_EXTENSIONS`
- L16 — variável: `MAX_FILE_SIZE_BYTES`
- L17 — variável: `MAX_ATTACHMENT_COUNT`
- L18 — variável: `MAX_FIELD_SIZE_BYTES`
- L20 — variável: `upload`
- L27 — parâmetro: `_req`
- L27 — parâmetro: `cb`
- L27 — parâmetro: `file`
- L27 — retorno da função: `<anônima>()`
- L28 — variável: `extension`
- L43 — variável: `multerFields`
- L57 — parâmetro: `err`
- L57 — retorno da função: `<anônima>()`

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

### [src/shared/notifications/emitNotification.ts](../src/shared/notifications/emitNotification.ts)

- L32 — variável: `parsed`
- L38 — variável: `data`
- L39 — variável: `recipients`
- L40 — parâmetro: `userId`
- L40 — retorno da função: `<anônima>()`
- L45 — variável: `recipientUserId`
- L46 — variável: `channel`
- L47 — variável: `delivery`

### [src/shared/notifications/inAppNotificationChannel.ts](../src/shared/notifications/inAppNotificationChannel.ts)

- L25 — variável: `rows`
- L37 — variável: `row`

### [src/shared/notifications/mappingScheduledNotification.ts](../src/shared/notifications/mappingScheduledNotification.ts)

- L38 — variável: `recipientUserIds`
- L39 — parâmetro: `userId`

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
- L74 — variável: `notificationPayloadSchema`
- L102 — variável: `notificationEventFields`
- L110 — variável: `notificationEventBaseSchema`
- L124 — retorno da função: `notificationEventSchemaFor()`
- L133 — variável: `statusChangedEventSchema`
- L141 — variável: `mappingScheduledEventSchema`
- L146 — variável: `pendingItemCreatedEventSchema`
- L151 — variável: `pendingItemReopenedEventSchema`
- L156 — variável: `pendingItemValidatedEventSchema`
- L165 — variável: `pendingItemEventBaseSchema`
- L172 — variável: `pendingItemRespondedEventSchema`
- L179 — variável: `pendingItemRespondedUnassignedEventSchema`
- L186 — variável: `responsibleAssignedEventSchema`
- L197 — variável: `notificationEventSchema`
- L219 — variável: `PENDING_ITEM_EVENT_TYPES`
- L233 — variável: `NOTIFICATION_EVENT_TYPES`

### [src/shared/notifications/pendingItemNotification.ts](../src/shared/notifications/pendingItemNotification.ts)

- L45 — variável: `PENDING_ITEM_EVENT_BY_ACTION`
- L48 — parâmetro: `eventBase`
- L48 — parâmetro: `requestPointer`
- L48 — retorno da função: `<anônima>()`
- L56 — parâmetro: `eventBase`
- L56 — parâmetro: `requestPointer`
- L56 — retorno da função: `<anônima>()`
- L64 — parâmetro: `eventBase`
- L64 — parâmetro: `requestPointer`
- L64 — retorno da função: `<anônima>()`
- L77 — variável: `{ request, actorUserId }`
- L80 — variável: `eventBuilder`
- L108 — variável: `eventInput`

### [src/shared/notifications/pendingItemRespondedNotification.ts](../src/shared/notifications/pendingItemRespondedNotification.ts)

- L11 — variável: `EVENT_KEY_PREFIX`
- L62 — variável: `recipientUserIds`
- L93 — variável: `event`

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

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

- L22 — variável: `dir`
- L27 — variável: `i`
- L28 — variável: `file`
- L30 — variável: `prefix`
- L31 — variável: `filename`
- L32 — variável: `storagePath`
- L42 — variável: `err`
- L52 — parâmetro: `attachment`
- L52 — retorno da função: `<anônima>()`

### [src/shared/types/criteria.ts](../src/shared/types/criteria.ts)

- L22 — parâmetro: `[key, id]`
- L22 — retorno da função: `<anônima>()`

### [src/shared/types/portalConfig.ts](../src/shared/types/portalConfig.ts)

- L34 — variável: `ASSET_KEYS`
- L56 — variável: `THEME_TOKEN_KEYS`
- L122 — variável: `STATUS_MODES`
- L156 — variável: `PRIORITIZATION_CRITERIA`

### [src/shared/types/queue.types.ts](../src/shared/types/queue.types.ts)

- L24 — variável: `QUEUE_SORT_BY`
- L28 — variável: `QUEUE_SORT_ORDER`

### [src/shared/types/requests.ts](../src/shared/types/requests.ts)

- L10 — variável: `REQUEST_PRIORITIES`
- L21 — variável: `TERMINAL_STATUSES`

### [src/shared/types/status.ts](../src/shared/types/status.ts)

- L10 — variável: `STATUS_IDS`
- L23 — variável: `CORE_STATUS_IDS`

### [src/shared/types/systemTheme.ts](../src/shared/types/systemTheme.ts)

- L2 — variável: `STATUS_TONES`
- L6 — variável: `THEME_TOKEN_KEYS`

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

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

- L95 — variável: `row`
- L129 — variável: `row`
- L176 — variável: `status`
- L192 — variável: `custodian`
- L236 — variável: `row`
- L404 — variável: `row`
- L652 — variável: `requiresAttachment`
- L862 — variável: `requesterRow`
- L887 — variável: `category`

### [src/modules/pendingItems/pendingItems.router.ts](../src/modules/pendingItems/pendingItems.router.ts)

- L63 — parâmetro: `err`

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

- L147 — variável: `parsed`
- L159 — variável: `parsed`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L137 — variável: `rawAssets`

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

- L263 — variável: `row`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L58 — variável: `row`

### [src/modules/profiles/profiles.repository.ts](../src/modules/profiles/profiles.repository.ts)

- L89 — variável: `row`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L121 — variável: `row`
- L191 — variável: `row`
- L241 — variável: `row`
- L254 — variável: `row`
- L269 — variável: `row`
- L294 — variável: `row`
- L473 — parâmetro: `r`
- L473 — variável: `row`
- L482 — parâmetro: `row`
- L503 — variável: `[row]`

### [src/modules/queue/queue.repository.ts](../src/modules/queue/queue.repository.ts)

- L42 — variável: `result`

### [src/modules/reports/dashboardIndicators.repository.ts](../src/modules/reports/dashboardIndicators.repository.ts)

- L72 — variável: `result`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L92 — variável: `mapping`
- L204 — variável: `row`
- L418 — variável: `row`
- L512 — variável: `response`
- L738 — variável: `row`
- L878 — variável: `row`
- L1049 — variável: `row`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L260 — parâmetro: `value`

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

- L132 — variável: `row`

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

- L284 — variável: `user`
- L301 — variável: `[requester, professional]`
- L710 — variável: `result`
- L744 — variável: `existing`
- L767 — variável: `anon`

### [src/server.ts](../src/server.ts)

- L8 — parâmetro: `e`

### [src/shared/access/assignability.ts](../src/shared/access/assignability.ts)

- L136 — variável: `row`
- L170 — variável: `row`

### [src/shared/middleware/upload.ts](../src/shared/middleware/upload.ts)

- L57 — parâmetro: `err`

### [src/shared/middleware/uploadAssets.ts](../src/shared/middleware/uploadAssets.ts)

- L125 — parâmetro: `err`

### [src/shared/middleware/uploadAvatar.ts](../src/shared/middleware/uploadAvatar.ts)

- L70 — parâmetro: `err`

### [src/shared/utils/json.ts](../src/shared/utils/json.ts)

- L8 — parâmetro: `v`
- L8 — retorno da função: `<anônima>()`
