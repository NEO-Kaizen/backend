# Inventário de tipagens TypeScript

> Arquivo gerado por `npm run docs:types` a partir dos arquivos `src/**/*.ts` e do `tsconfig.json` do projeto. Não edite manualmente: rode o comando para atualizar. Não inclui dependências nem arquivos `.d.ts`.

## Resumo

- Arquivos-fonte analisados: **255**.
- Tipos nomeados: **504** — 358 interfaces, 142 aliases `type`, 4 classes e 0 enums.
- Declarações sem anotação explícita: **3193** — 2265 variáveis, 466 parâmetros e 462 retornos de funções/métodos.
- Declarações com tipo efetivo `any` detectado pelo checker: **51**; ocorrências com a palavra-chave `any` explícita no código-fonte: **0**.
- Arquivos com pelo menos uma declaração sem anotação: **202**; arquivos sem ocorrências são omitidos das seções 2 e 3.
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
  /** As 39 chaves na ordem de referência da matriz. */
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

#### L16 — interface MappingParticipant

```ts
export interface MappingParticipant {
  id: string | null;
  name: string;
  email: string;
}
```

#### L27 — interface MappingParticipantInput

```ts
export interface MappingParticipantInput {
  id?: string;
  name: string;
  email: string;
}
```

#### L34 — interface MappingValues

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

#### L44 — interface ResolvedParticipant

```ts
export interface ResolvedParticipant {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L60 — interface MappingAssignee

```ts
export interface MappingAssignee {
  id: string;
  userId: string;
  name: string;
  email: string;
  jobTitle: string | null;
}
```

#### L72 — interface MappingResponseDTO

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
}
```

#### L102 — interface MappingPayloadDTO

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

#### L119 — alias MappingActor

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
  readonly scope: SlaHolidayScope;
  readonly scopeValue: string | null;
  readonly description: string;
}
```

#### L40 — interface SlaCalendarDTO

```ts
export interface SlaCalendarDTO {
  readonly timezone: string;
  readonly intervals: SlaCalendarIntervalDTO[];
  readonly holidays: SlaHolidayDTO[];
}
```

#### L46 — interface SlaConsumptionTriggerDTO

```ts
export interface SlaConsumptionTriggerDTO {
  readonly stageKey: SlaStageKey;
  readonly thresholdPercent: number;
}
```

#### L51 — interface SlaPolicyVersionSummaryDTO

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

#### L64 — interface SlaPolicyVersionDTO

```ts
export interface SlaPolicyVersionDTO extends SlaPolicyVersionSummaryDTO {
  readonly stages: SlaStagePolicyDTO[];
  readonly targets: SlaTargetDTO[];
  readonly development: SlaDevelopmentParamsDTO;
  readonly calendar: SlaCalendarDTO;
  readonly consumptionTriggers: SlaConsumptionTriggerDTO[];
}
```

#### L72 — interface SlaPolicyActiveResponseDTO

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

#### L20 — interface CalibrationObservation

```ts
export interface CalibrationObservation {
  /** Hits já ordenados do melhor para o pior (top 20 do motor). */
  readonly hits: readonly SimilarityHit[];
  /** `publicId`s que o conjunto rotulado marca como relevantes. */
  readonly relevantPublicIds: readonly string[];
}
```

#### L27 — interface CalibrationMetrics

```ts
export interface CalibrationMetrics {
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

#### L40 — interface CalibrationCandidate

```ts
export interface CalibrationCandidate {
  readonly config: DuplicateConfidenceConfig;
  readonly high: CalibrationMetrics;
  readonly any: CalibrationMetrics;
  readonly score: number;
}
```

#### L47 — interface CalibrationGrid

```ts
export interface CalibrationGrid {
  readonly floors: readonly number[];
  readonly margins: readonly number[];
}
```

#### L52 — interface CalibrationOptions

```ts
export interface CalibrationOptions {
  /** Versão gravada na configuração adotada, ex.: `calibrated-v1`. */
  readonly version: string;
  readonly grid?: CalibrationGrid;
}
```

#### L58 — interface CalibrationResult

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

#### L12 — interface ConcludedAtReplayEvent

```ts
export interface ConcludedAtReplayEvent {
  occurredAt: Date;
  statusId: number;
}
```

#### L17 — interface ConcludedAtReplayResult

```ts
export interface ConcludedAtReplayResult {
  concludedAt: Date | null;
}
```

#### L34 — interface AuditEventForReplay

```ts
export interface AuditEventForReplay {
  action_type: StatusAuditAction;
  new_value: string | null;
}
```

### [src/modules/duplicates/confidence.ts](../src/modules/duplicates/confidence.ts)

#### L14 — interface DuplicateConfidenceConfig

```ts
export interface DuplicateConfidenceConfig {
  readonly version: string;
  readonly floor: number;
  readonly margin: number;
}
```

### [src/modules/duplicates/duplicates.repository.ts](../src/modules/duplicates/duplicates.repository.ts)

#### L29 — interface PublicProjectionRow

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

#### L46 — interface ProjectionSourceRow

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

#### L69 — interface ExistingProjection

```ts
export interface ExistingProjection {
  public_id: string;
  publication_status: PublicationStatus;
  published_at: Date | null;
  suppressed_at: Date | null;
  version: number;
}
```

#### L379 — interface GetDuplicateCompletedWindowOptions

```ts
export interface GetDuplicateCompletedWindowOptions {
  trx?: Knex.Transaction;
  onFallback: DuplicateCompletedWindowFallbackWarner;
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

#### L26 — interface IndexedDocument

```ts
interface IndexedDocument extends SimilarityDocument {
  id: string;
}
```

#### L47 — class MiniSearchIndex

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
    });
  }

  search(query: string, limit: number): SimilarityHit[] {
    if (!query.trim()) return [];

    const cappedLimit = Math.max(0, Math.min(limit, DUPLICATE_SEARCH_LIMIT));
    if (cappedLimit === 0) return [];

    return this.engine
      .search(query, SEARCH_OPTIONS)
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

  rebuild(documents: readonly SimilarityDocument[]): void {
    this.engine.removeAll();
    this.engine.addAll(documents.map(toIndexedDocument));
  }
}
```

### [src/modules/duplicates/projection.ts](../src/modules/duplicates/projection.ts)

#### L36 — interface ProjectionValues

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

#### L54 — interface ProjectionRow

```ts
export interface ProjectionRow extends ProjectionValues {
  request_id: string;
  version: number;
  updated_at: Date | Knex.Raw;
}
```

#### L61 — interface SuppressionSignals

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

#### L64 — interface CompletedProjectionText

```ts
export interface CompletedProjectionText {
  title: string;
  summary: string;
  redactionVersion: string;
}
```

#### L70 — interface CompletedProjectionTextInput

```ts
export interface CompletedProjectionTextInput {
  title: string;
  description: string;
  problem: string;
  category: string;
  createdAt: Date | string;
}
```

### [src/modules/duplicates/similarityIndex.ts](../src/modules/duplicates/similarityIndex.ts)

#### L11 — interface SimilarityIndex

```ts
export interface SimilarityIndex {
  search(query: string, limit: number): SimilarityHit[];
  upsert(document: SimilarityDocument): void;
  remove(publicId: string): void;
  rebuild(documents: readonly SimilarityDocument[]): void;
}
```

### [src/modules/duplicates/template.ts](../src/modules/duplicates/template.ts)

#### L29 — alias CompletedTemplateField

```ts
export type CompletedTemplateField = keyof typeof COMPLETED_TEMPLATE_COLUMNS;
```

#### L36 — alias CompletedTemplatePart

```ts
export type CompletedTemplatePart =
  { readonly literal: string } | { readonly field: CompletedTemplateField };
```

#### L53 — interface PublicRequestTemplate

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

#### L14 — interface RequestRef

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

#### L58 — alias PendingItemRow

```ts
export type PendingItemRow = z.infer<typeof pendingItemRowSchema>;
```

#### L70 — alias PendingAttachmentRow

```ts
export type PendingAttachmentRow = z.infer<typeof pendingAttachmentRowSchema>;
```

#### L414 — alias PendingItemInsert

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

#### L427 — alias RespondFacts

```ts
export type RespondFacts = {
  requestedRemaining: number;
  attachmentSatisfied: boolean;
  currentStatusName: string;
};
```

#### L433 — alias ReviewDecisionInput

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

#### L443 — alias ReviewFacts

```ts
export type ReviewFacts = { hasReopen: boolean };
```

#### L445 — alias SavedPendingAttachment

```ts
export type SavedPendingAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};
```

#### L599 — alias PendingItemResponsePatch

```ts
export type PendingItemResponsePatch = { corrected_value: string } | { response_text: string };
```

#### L601 — interface PendingItemResponseInput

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

#### L614 — interface PendingItemResponseResult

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

#### L68 — interface CriteriaRow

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

#### L19 — interface MappingRow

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
  created_at: Date | string;
  updated_at: Date | string | null;
}
```

#### L43 — interface MappingParticipantRow

```ts
export interface MappingParticipantRow {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L50 — interface MappingRequestContext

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

#### L70 — interface MappingAssigneeCandidate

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

#### L130 — interface MappingTargetRow

```ts
export interface MappingTargetRow {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

### [src/modules/queue/mapping.schemas.ts](../src/modules/queue/mapping.schemas.ts)

#### L123 — alias MappingPayload

```ts
export type MappingPayload = z.infer<typeof mappingPayloadSchema>;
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

#### L47 — interface LockedRequestClosure

```ts
interface LockedRequestClosure {
  request_id: string;
  status_id: number;
  closure_ref: string | null;
  meeting_scheduled_for: string | null;
  meeting_link: string | null;
}
```

#### L68 — interface RequestWriteState

```ts
interface RequestWriteState {
  status_id: number;
  closure_ref: string | null;
  reopen_ref: string | null;
  professional_id: string | null;
  mapping_professional_id: string | null;
}
```

#### L121 — interface YesNoDetailColumns

```ts
interface YesNoDetailColumns {
  flag: boolean | null;
  detail: string | null;
}
```

#### L236 — interface RequestInsertReturning

```ts
interface RequestInsertReturning {
  request_id: string;
  protocol: string;
  created_at: Date;
}
```

#### L428 — interface RequestSummaryRow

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

#### L508 — interface RequestWithOwner

```ts
export interface RequestWithOwner {
  detail: RequestDetail;
  requesterEmail: string;
  requesterUserId: number | null;
}
```

#### L583 — interface RequestAttachmentRow

```ts
export interface RequestAttachmentRow {
  attachment_id: string;
  file_name: string;
  content_type: string;
  size_bytes: string; // bigint do pg
}
```

#### L591 — interface SchedulePreferenceRow

```ts
export interface SchedulePreferenceRow {
  scheduled_for: Date | string;
}
```

#### L944 — interface CancellationContext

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

#### L990 — interface RequestStatusContext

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

#### L1009 — interface RequestStatusTarget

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

#### L95 — interface AuthenticatedIdentity

```ts
interface AuthenticatedIdentity {
  fullName: string;
  email: string;
}
```

#### L100 — alias RequestActor

```ts
type RequestActor = PermissionActor;
```

#### L102 — interface RequestMutationAcknowledgement

```ts
interface RequestMutationAcknowledgement {
  readonly protocol: string;
  readonly updated: true;
}
```

#### L527 — interface TrackingCaller

```ts
export interface TrackingCaller {
  user?: AuthenticatedUser;
  requesterIdentity?: { name: string; email: string } | null;
}
```

#### L766 — interface TrackingAccess

```ts
interface TrackingAccess {
  mode: TrackingMode;
  row: TrackingRequestRow;
}
```

#### L868 — interface InternalRequestRow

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

#### L6 — interface StatusTransitionTarget

```ts
export interface StatusTransitionTarget {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

#### L12 — interface StatusTransitionInput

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
  title: string;
}
```

#### L61 — interface TriageRow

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

#### L197 — interface ApplyRequestOutcomeInput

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

#### L2 — interface SlaHolidayIdentity

```ts
export interface SlaHolidayIdentity {
  readonly date: string;
  readonly scope: string;
  readonly scopeValue: string | null;
}
```

### [src/modules/sla/sla.repository.ts](../src/modules/sla/sla.repository.ts)

#### L15 — interface SlaVersionRow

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

#### L28 — interface SlaStagePolicyRow

```ts
export interface SlaStagePolicyRow {
  readonly stage_key: SlaStageKey;
  readonly sla_enabled: boolean;
}
```

#### L33 — interface SlaTargetRow

```ts
export interface SlaTargetRow {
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
  readonly holiday_date: string;
  readonly scope: SlaHolidayScope;
  readonly scope_value: string | null;
  readonly description: string;
}
```

#### L63 — interface SlaConsumptionTriggerRow

```ts
export interface SlaConsumptionTriggerRow {
  readonly stage_key: SlaStageKey;
  readonly threshold_percent: number;
}
```

#### L68 — interface SlaPolicySnapshot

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

### [src/modules/sla/sla.schema.ts](../src/modules/sla/sla.schema.ts)

#### L88 — alias CreateSlaPolicyVersionInput

```ts
export type CreateSlaPolicyVersionInput = z.infer<typeof createSlaPolicyVersionSchema>;
```

#### L89 — alias ListSlaPolicyVersionsQuery

```ts
export type ListSlaPolicyVersionsQuery = z.infer<typeof listSlaPolicyVersionsQuerySchema>;
```

### [src/modules/sla/sla.validation.ts](../src/modules/sla/sla.validation.ts)

#### L29 — interface SlaPolicyVersionWrite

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

#### L92 — alias AuditEntityType

```ts
export type AuditEntityType = keyof typeof auditCatalog;
```

#### L100 — alias ChangeOrigin

```ts
export type ChangeOrigin =
  "user" | "admin" | "system" | "requester" | "manual" | "internal" | "self";
```

#### L104 — alias AuditActionOf

```ts
export type AuditActionOf<E extends AuditEntityType> = (typeof auditCatalog)[E]["actions"][number];
```

#### L107 — alias ComposedAuditAction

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

### [src/shared/audit/statusAuditActions.ts](../src/shared/audit/statusAuditActions.ts)

#### L13 — alias StatusAuditAction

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

#### L282 — alias PermissionKey

```ts
export type PermissionKey = (typeof PERMISSION_CATALOG)[number]["key"];
```

#### L284 — alias CatalogEntry

```ts
export type CatalogEntry = (typeof PERMISSION_CATALOG)[number];
```

#### L325 — interface PermissionGrantSource

```ts
export interface PermissionGrantSource {
  readonly permission_key: string;
  readonly custody: string;
}
```

#### L331 — interface EffectivePermission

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

### [src/shared/types/duplicates.ts](../src/shared/types/duplicates.ts)

#### L2 — alias DuplicateConfidence

```ts
export type DuplicateConfidence = "high" | "medium" | "none";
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

#### L28 — interface DuplicateAlertItem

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

#### L38 — interface DuplicateCheckResponse

```ts
export interface DuplicateCheckResponse {
  confidence: DuplicateConfidence;
  items: DuplicateAlertItem[];
}
```

#### L44 — interface SimilarityDocument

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

#### L54 — interface SimilarityHit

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

### [src/shared/types/sla.ts](../src/shared/types/sla.ts)

#### L16 — alias SlaStageKey

```ts
export type SlaStageKey = (typeof SLA_STAGES)[number];
```

#### L21 — alias SlaTargetStageKey

```ts
export type SlaTargetStageKey = (typeof SLA_TARGET_STAGES)[number];
```

#### L26 — alias SlaAssignmentContext

```ts
export type SlaAssignmentContext = (typeof SLA_ASSIGNMENT_CONTEXTS)[number];
```

#### L30 — alias SlaPolicyState

```ts
export type SlaPolicyState = (typeof SLA_POLICY_STATES)[number];
```

#### L34 — alias SlaHolidayScope

```ts
export type SlaHolidayScope = (typeof SLA_HOLIDAY_SCOPES)[number];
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
- L92 — variável: `num`
- L93 — variável: `unit`

### [src/database/conection.ts](../src/database/conection.ts)

- L10 — variável: `db`

### [src/docs/components/parameters.ts](../src/docs/components/parameters.ts)

- L3 — variável: `protocolParam`
- L11 — variável: `requesterIdentityHeaderParam`
- L21 — variável: `searchParam`
- L34 — variável: `createdFromParam`
- L44 — variável: `createdToParam`
- L53 — variável: `departmentParam`
- L62 — variável: `sortByParam`
- L75 — variável: `sortOrderParam`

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

- L15 — variável: `paths`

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

### [src/docs/paths/slaPolicy.ts](../src/docs/paths/slaPolicy.ts)

- L80 — parâmetro: `code`
- L80 — retorno da função: `<anônima>()`
- L98 — parâmetro: `code`
- L98 — retorno da função: `<anônima>()`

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

### [src/docs/schemas/duplicates.ts](../src/docs/schemas/duplicates.ts)

- L12 — variável: `DuplicateCheckDemand`
- L17 — variável: `DuplicateCheckRequest`
- L26 — variável: `DuplicateAlertItem`
- L65 — variável: `DuplicateCheckResponse`
- L85 — variável: `duplicateDetectionSettingsProperties`
- L98 — variável: `DuplicateDetectionSettings`
- L105 — variável: `DuplicateDetectionPatchBody`

### [src/docs/schemas/index.ts](../src/docs/schemas/index.ts)

- L219 — variável: `schemas`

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
- L171 — variável: `MappingHistoryResponse`
- L192 — variável: `MappingPayload`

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

### [src/docs/schemas/slaPolicy.ts](../src/docs/schemas/slaPolicy.ts)

- L3 — variável: `SlaStagePolicy`
- L22 — variável: `SlaTarget`
- L54 — variável: `SlaDevelopmentParams`
- L64 — variável: `SlaCalendarInterval`
- L82 — variável: `SlaHoliday`
- L107 — variável: `SlaCalendar`
- L132 — variável: `SlaConsumptionTrigger`
- L153 — variável: `SlaPolicyActiveResponse`
- L194 — variável: `versionMetadata`
- L207 — variável: `versionBlocks`
- L218 — variável: `SlaPolicyVersionSummary`
- L235 — variável: `SlaPolicyVersion`
- L257 — variável: `CreateSlaPolicyVersionRequest`
- L280 — variável: `SlaPolicyVersionListResponse`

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

- L67 — variável: `HIGH_WEIGHT`
- L68 — variável: `ANY_WEIGHT`
- L70 — variável: `CALIBRATION_FLOOR_MIN`
- L71 — variável: `CALIBRATION_FLOOR_MAX`
- L72 — variável: `CALIBRATION_FLOOR_STEP`
- L73 — variável: `CALIBRATION_MARGIN_MIN`
- L74 — variável: `CALIBRATION_MARGIN_MAX`
- L75 — variável: `CALIBRATION_MARGIN_STEP`
- L77 — variável: `CALIBRATION_FLOOR_COUNT`
- L80 — variável: `CALIBRATION_MARGIN_COUNT`
- L89 — variável: `DEFAULT_CALIBRATION_GRID`
- L90 — parâmetro: `_`
- L90 — parâmetro: `index`
- L90 — retorno da função: `<anônima>()`
- L93 — parâmetro: `_`
- L93 — parâmetro: `index`
- L93 — retorno da função: `<anônima>()`
- L107 — variável: `sum`
- L131 — variável: `predicted`
- L132 — variável: `truePositives`
- L133 — variável: `falsePositives`
- L134 — variável: `actualPositive`
- L135 — variável: `selectedItems`
- L136 — variável: `relevantSelectedItems`
- L138 — variável: `observation`
- L139 — variável: `relevant`
- L140 — variável: `confidence`
- L141 — parâmetro: `hit`
- L141 — retorno da função: `<anônima>()`
- L144 — variável: `inBand`
- L151 — variável: `selected`
- L152 — parâmetro: `hit`
- L152 — retorno da função: `<anônima>()`
- L152 — variável: `relevantSelected`
- L166 — variável: `precision`
- L167 — variável: `recall`
- L188 — variável: `high`
- L189 — variável: `any`
- L204 — variável: `floor`
- L210 — variável: `margin`
- L225 — variável: `grid`
- L230 — variável: `floor`
- L231 — variável: `margin`
- L242 — parâmetro: `left`
- L242 — parâmetro: `right`
- L242 — retorno da função: `<anônima>()`
- L253 — variável: `best`
- L263 — parâmetro: `observation`
- L263 — retorno da função: `<anônima>()`
- L265 — parâmetro: `observation`
- L265 — retorno da função: `<anônima>()`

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

- L26 — variável: `event`
- L70 — variável: `{ exitStatus }`

### [src/modules/duplicates/confidence.ts](../src/modules/duplicates/confidence.ts)

- L26 — variável: `DUPLICATE_CONFIDENCE_CONFIG`
- L36 — variável: `DUPLICATE_CONFIDENCE_ITEM_LIMITS`
- L60 — variável: `top`
- L64 — variável: `normalizedTop`
- L67 — variável: `second`
- L68 — variável: `normalizedSecond`
- L69 — variável: `marginSatisfied`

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

- L77 — variável: `PROJECTION_COLUMNS`
- L94 — variável: `PUBLISHED_PROJECTION_FILTER`
- L118 — variável: `{ request_id, public_id, public_title, public_summary, public_category, public_status, public_period, publication_status, is_publicly_listable, redaction_version, version, public_concluded_at, updated_at, }`
- L177 — variável: `{ request_id, created_at, title, need_description, problem_opportunity, concluded_at, is_within_window, handles_restricted_info, category_name, category_is_publicly_listable, status_id, status_is_active, status_is_terminal, status_is_restricted, status_is_duplicate_corpus_eligible, }`
- L235 — variável: `{ public_id, publication_status, published_at, suppressed_at, version }`
- L299 — variável: `rows`
- L323 — parâmetro: `row`
- L323 — retorno da função: `<anônima>()`
- L324 — variável: `{ request_id }`
- L337 — variável: `rows`
- L353 — variável: `source`
- L393 — variável: `source`
- L398 — variável: `window`
- L417 — variável: `source`
- L418 — variável: `window`
- L425 — parâmetro: `builder`
- L425 — retorno da função: `<anônima>()`
- L447 — variável: `part`
- L472 — variável: `source`
- L500 — variável: `source`
- L511 — parâmetro: `row`
- L511 — retorno da função: `<anônima>()`
- L512 — variável: `{ request_id }`
- L529 — variável: `source`
- L540 — parâmetro: `row`
- L540 — retorno da função: `<anônima>()`
- L541 — variável: `{ request_id }`
- L563 — parâmetro: `builder`
- L563 — retorno da função: `<anônima>()`

### [src/modules/duplicates/duplicates.republish.ts](../src/modules/duplicates/duplicates.republish.ts)

- L25 — variável: `REPUBLISH_BATCH_SIZE`
- L34 — variável: `requestIds`
- L37 — variável: `completedWindow`
- L42 — variável: `start`
- L43 — variável: `batch`
- L44 — variável: `[sources, existing]`
- L49 — parâmetro: `source`
- L49 — retorno da função: `<anônima>()`
- L49 — variável: `rows`

### [src/modules/duplicates/duplicates.schema.ts](../src/modules/duplicates/duplicates.schema.ts)

- L10 — variável: `duplicateCheckPayloadSchema`

### [src/modules/duplicates/duplicates.service.ts](../src/modules/duplicates/duplicates.service.ts)

- L51 — parâmetro: `hit`
- L51 — retorno da função: `<anônima>()`
- L51 — variável: `confidence`
- L73 — variável: `query`
- L95 — variável: `query`
- L101 — variável: `ownPublicId`
- L107 — variável: `hits`
- L108 — parâmetro: `hit`
- L108 — retorno da função: `<anônima>()`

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
- L120 — retorno da função: `<anônima>()`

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

- L16 — variável: `INDEXED_FIELDS`
- L17 — variável: `STORED_FIELDS`
- L19 — variável: `SEARCH_OPTIONS`
- L64 — variável: `cappedLimit`
- L70 — parâmetro: `result`
- L70 — retorno da função: `<anônima>()`
- L71 — variável: `publicId`
- L89 — variável: `indexedDocument`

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

- L117 — variável: `isCompleted`
- L126 — variável: `fallback`
- L135 — variável: `redacted`
- L164 — variável: `suppressionReason`
- L165 — variável: `template`
- L166 — variável: `isPubliclyListable`
- L173 — variável: `now`
- L174 — variável: `publishedAt`
- L178 — variável: `suppressedAt`
- L223 — variável: `resolvedWindow`
- L226 — variável: `source`
- L231 — variável: `existing`
- L232 — variável: `row`

### [src/modules/duplicates/query.ts](../src/modules/duplicates/query.ts)

- L13 — variável: `DUPLICATE_QUERY_TERM_LIMIT`
- L26 — variável: `rawTerm`
- L27 — variável: `processed`
- L30 — variável: `candidates`
- L31 — variável: `candidate`
- L46 — variável: `seen`
- L48 — variável: `field`

### [src/modules/duplicates/redact.ts](../src/modules/duplicates/redact.ts)

- L61 — parâmetro: `pattern`
- L61 — retorno da função: `<anônima>()`
- L86 — variável: `title`
- L87 — variável: `summary`
- L88 — parâmetro: `part`
- L88 — retorno da função: `<anônima>()`
- L97 — variável: `template`

### [src/modules/duplicates/similarityIndex.ts](../src/modules/duplicates/similarityIndex.ts)

- L9 — variável: `DUPLICATE_SEARCH_LIMIT`

### [src/modules/duplicates/template.ts](../src/modules/duplicates/template.ts)

- L11 — variável: `OPEN_REQUEST_PUBLIC_STATUS`
- L12 — variável: `OPEN_REQUEST_REDACTION_VERSION`
- L13 — variável: `COMPLETED_REQUEST_PUBLIC_STATUS`
- L15 — variável: `COMPLETED_REQUEST_REDACTION_VERSION`
- L17 — variável: `COMPLETED_REQUEST_TEMPLATE_VERSION`
- L24 — variável: `COMPLETED_TEMPLATE_COLUMNS`
- L39 — variável: `COMPLETED_TITLE_TEMPLATE`
- L45 — variável: `COMPLETED_SUMMARY_TEMPLATE`
- L66 — parâmetro: `part`
- L66 — retorno da função: `<anônima>()`
- L74 — variável: `dateOnly`
- L80 — variável: `[yearPart, monthPart]`
- L81 — variável: `year`
- L82 — variável: `month`
- L95 — variável: `period`
- L116 — variável: `period`
- L117 — variável: `values`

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
- L268 — parâmetro: `row`
- L268 — retorno da função: `<anônima>()`
- L268 — variável: `mappingIds`
- L269 — variável: `professionalIds`
- L270 — parâmetro: `id`
- L270 — parâmetro: `row`
- L270 — retorno da função: `<anônima>()`
- L273 — variável: `[participantRows, assigneeRows]`
- L300 — variável: `participantsByMapping`
- L301 — variável: `participant`
- L302 — variável: `list`
- L311 — parâmetro: `assignee`
- L311 — retorno da função: `<anônima>()`
- L311 — variável: `assigneeById`
- L313 — parâmetro: `row`
- L313 — retorno da função: `<anônima>()`
- L330 — parâmetro: `row`
- L330 — retorno da função: `<anônima>()`
- L338 — variável: `rows`
- L342 — parâmetro: `row`
- L342 — retorno da função: `<anônima>()`
- L359 — parâmetro: `row`
- L359 — retorno da função: `<anônima>()`
- L376 — variável: `rows`
- L386 — variável: `row`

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
- L294 — variável: `userIds`
- L295 — variável: `professionalIds`
- L296 — variável: `statusIds`
- L298 — variável: `row`
- L300 — variável: `userId`
- L305 — variável: `statusId`
- L314 — variável: `[userNames, professionalNames, statusNames]`
- L320 — parâmetro: `row`
- L320 — retorno da função: `<anônima>()`
- L343 — variável: `requestId`
- L344 — variável: `cursor`
- L345 — variável: `pageLimit`
- L347 — variável: `readState`
- L349 — variável: `[noteRows, eventRows, unseenCount, triageRows, mappingRows]`
- L357 — variável: `events`
- L358 — variável: `notes`
- L359 — variável: `{ items, nextCursor }`
- L376 — variável: `requestId`
- L377 — variável: `internalNoteId`
- L382 — variável: `note`
- L396 — variável: `requestId`
- L397 — variável: `note`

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

- L28 — variável: `pendingFieldValueSchema`
- L31 — variável: `dbBigIntStringSchema`
- L33 — parâmetro: `value`
- L33 — retorno da função: `<anônima>()`
- L35 — variável: `dbTimestampSchema`
- L38 — variável: `pendingItemRowSchema`
- L61 — variável: `pendingAttachmentRowSchema`
- L67 — parâmetro: `value`
- L67 — retorno da função: `<anônima>()`
- L73 — variável: `parsed`
- L96 — variável: `conn`
- L97 — variável: `row`
- L130 — variável: `conn`
- L131 — variável: `row`
- L160 — retorno da função: `currentPendingRows()`
- L167 — parâmetro: `query`
- L167 — retorno da função: `<anônima>()`
- L175 — retorno da função: `lockActiveRequest()`
- L176 — variável: `request`
- L178 — variável: `status`
- L194 — variável: `custodian`
- L224 — variável: `row`
- L237 — variável: `conn`
- L238 — variável: `row`
- L248 — variável: `conn`
- L249 — variável: `rows`
- L259 — variável: `conn`
- L260 — variável: `row`
- L271 — variável: `grouped`
- L274 — variável: `conn`
- L275 — variável: `rows`
- L280 — variável: `row`
- L281 — variável: `attachment`
- L282 — variável: `list`
- L294 — variável: `conn`
- L295 — variável: `row`
- L308 — variável: `conn`
- L309 — variável: `rows`
- L314 — parâmetro: `r`
- L314 — retorno da função: `<anônima>()`
- L314 — variável: `map`
- L315 — variável: `requested`
- L316 — variável: `responded`
- L317 — variável: `validated`
- L330 — variável: `conn`
- L332 — variável: `rows`
- L341 — variável: `byBatch`
- L342 — variável: `row`
- L343 — variável: `entry`
- L344 — variável: `count`
- L351 — variável: `candidates`
- L352 — parâmetro: `[, s]`
- L352 — retorno da função: `<anônima>()`
- L356 — variável: `requiresAttachment`
- L360 — parâmetro: `[batchId]`
- L360 — retorno da função: `<anônima>()`
- L364 — parâmetro: `r`
- L364 — retorno da função: `<anônima>()`
- L364 — variável: `requiresSet`
- L366 — variável: `attachmentCounts`
- L368 — variável: `counts`
- L378 — variável: `c`
- L381 — variável: `[batchId, summary]`
- L392 — variável: `conn`
- L393 — variável: `row`
- L399 — variável: `count`
- L401 — variável: `lastUnreadAt`
- L406 — variável: `row`
- L505 — variável: `conn`
- L506 — variável: `rows`
- L526 — variável: `current`
- L539 — parâmetro: `row`
- L539 — retorno da função: `<anônima>()`
- L539 — variável: `toInsert`
- L555 — variável: `pendingStatusId`
- L590 — variável: `rows`
- L628 — variável: `current`
- L629 — variável: `row`
- L630 — variável: `currentItem`
- L643 — variável: `auditId`
- L654 — variável: `requestedCount`
- L658 — variável: `requestedRemaining`
- L660 — variável: `requiresAttachment`
- L663 — variável: `attachmentSatisfied`
- L667 — variável: `nextStatusName`
- L674 — variável: `statusId`
- L688 — variável: `updated`
- L701 — parâmetro: `trx`
- L701 — retorno da função: `<anônima>()`
- L744 — variável: `current`
- L746 — variável: `currentBatch`
- L751 — parâmetro: `{ id }`
- L751 — retorno da função: `<anônima>()`
- L754 — variável: `currentStatuses`
- L755 — parâmetro: `{ pending_item_id, status }`
- L755 — retorno da função: `<anônima>()`
- L757 — parâmetro: `{ id }`
- L757 — retorno da função: `<anônima>()`
- L763 — variável: `hasReopen`
- L764 — variável: `appliedField`
- L766 — variável: `actionAuditIds`
- L767 — variável: `rememberFirstAudit`
- L771 — variável: `dec`
- L772 — variável: `currentStatus`
- L785 — variável: `validateAuditId`
- L811 — variável: `reopenAuditId`
- L832 — variável: `nextStatusName`
- L834 — variável: `statusId`
- L846 — variável: `rows`
- L849 — parâmetro: `d`
- L849 — retorno da função: `<anônima>()`
- L872 — variável: `col`
- L874 — variável: `v`
- L878 — variável: `requesterRow`
- L900 — variável: `col`
- L903 — variável: `category`
- L946 — variável: `col`
- L973 — variável: `entry`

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

- L13 — variável: `protocol`
- L22 — variável: `getMappingController`
- L23 — variável: `protocol`
- L30 — variável: `putMappingController`
- L31 — variável: `protocol`
- L35 — variável: `actor`
- L42 — variável: `parsed`
- L44 — variável: `{ message, fields }`
- L48 — variável: `response`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L93 — variável: `findMappingRequestContext`
- L97 — variável: `row`
- L136 — variável: `resolveMappingTarget`
- L146 — retorno da função: `<anônima>()`
- L158 — variável: `findMappingAssigneeCandidate`
- L166 — variável: `row`
- L185 — retorno da função: `currentMappingRows()`
- L192 — parâmetro: `query`
- L192 — retorno da função: `<anônima>()`
- L212 — variável: `findCurrentMapping`
- L216 — variável: `row`
- L225 — variável: `findLatestOpenMapping`
- L229 — variável: `row`
- L239 — variável: `findMappingById`
- L244 — variável: `row`
- L258 — variável: `findMappingParticipants`
- L280 — variável: `resolveParticipantUsers`
- L288 — variável: `rows`
- L299 — parâmetro: `id`
- L299 — retorno da função: `<anônima>()`
- L299 — variável: `invalid`
- L300 — parâmetro: `r`
- L300 — retorno da função: `<anônima>()`
- L300 — variável: `row`
- L309 — parâmetro: `row`
- L309 — retorno da função: `<anônima>()`
- L316 — variável: `insertMapping`
- L328 — variável: `[row]`
- L349 — variável: `updateMapping`
- L387 — variável: `clearRequestMappingAssignee`
- L400 — variável: `replaceMappingParticipants`
- L412 — parâmetro: `participant`
- L412 — retorno da função: `<anônima>()`

### [src/modules/queue/mapping.schemas.ts](../src/modules/queue/mapping.schemas.ts)

- L20 — variável: `participantIdSchema`
- L30 — parâmetro: `value`
- L30 — retorno da função: `<anônima>()`
- L33 — parâmetro: `value`
- L33 — retorno da função: `<anônima>()`
- L35 — variável: `mappingParticipantSchema`
- L41 — variável: `noDuplicateParticipants`
- L42 — variável: `seen`
- L44 — variável: `participant`
- L48 — variável: `key`
- L62 — variável: `mappingPayloadSchema`

### [src/modules/queue/mapping.service.ts](../src/modules/queue/mapping.service.ts)

- L122 — variável: `date`
- L185 — parâmetro: `participant`
- L185 — retorno da função: `<anônima>()`
- L217 — parâmetro: `participant`
- L217 — retorno da função: `<anônima>()`
- L248 — variável: `textField`
- L249 — variável: `next`
- L250 — variável: `normalized`
- L297 — parâmetro: `participant`
- L297 — retorno da função: `<anônima>()`
- L297 — variável: `userIds`
- L301 — variável: `usersById`
- L303 — parâmetro: `participant`
- L303 — variável: `resolved`
- L308 — variável: `user`
- L315 — variável: `seenEmails`
- L316 — variável: `seenUserIds`
- L317 — variável: `participant`
- L318 — variável: `emailKey`
- L346 — variável: `getMappingService`
- L351 — variável: `context`
- L368 — variável: `mapping`
- L373 — variável: `[participants, assigneeCandidate]`
- L386 — variável: `upsertMappingService`
- L392 — variável: `result`
- L398 — parâmetro: `trx`
- L398 — retorno da função: `<anônima>()`
- L401 — variável: `context`
- L452 — variável: `mapping`
- L463 — variável: `previousProfessionalId`
- L470 — variável: `explicitDesignation`
- L471 — variável: `isNullOnCreate`
- L472 — variável: `designationAction`
- L476 — variável: `contentAction`
- L513 — variável: `candidate`
- L546 — variável: `currentValues`
- L547 — variável: `values`
- L549 — variável: `concluding`
- L559 — variável: `target`
- L590 — variável: `missing`
- L600 — variável: `resolvedParticipants`
- L607 — variável: `designationChanged`
- L642 — variável: `changeOrigin`
- L646 — variável: `previousAuditValues`
- L653 — variável: `nextAuditValues`
- L665 — variável: `mappingAuditId`
- L750 — parâmetro: `participant`
- L750 — retorno da função: `<anônima>()`
- L757 — variável: `assigneeCandidate`
- L767 — variável: `scheduledAt`
- L768 — variável: `committedNotifications`
- L782 — variável: `response`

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

- L7 — variável: `queueRoutes`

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

- L31 — variável: `userId`
- L45 — variável: `getRequestsByProtocol`
- L46 — variável: `protocol`
- L48 — variável: `foundRequest`
- L56 — variável: `getTracking`
- L57 — variável: `response`
- L65 — variável: `getRequestDuplicates`
- L66 — variável: `response`
- L74 — variável: `postReopenRequest`
- L75 — variável: `protocol`
- L76 — variável: `parsed`
- L78 — variável: `{ message, fields }`
- L85 — variável: `response`
- L98 — variável: `getInternalRequestByProtocol`
- L102 — variável: `protocol`
- L104 — variável: `request`
- L111 — variável: `protocol`
- L129 — variável: `id`
- L142 — variável: `patchInternalRequestByProtocol`
- L146 — variável: `protocol`
- L148 — variável: `parsed`
- L150 — variável: `{ message, fields }`
- L154 — variável: `updated`
- L164 — variável: `postRequest`
- L178 — variável: `parsed`
- L182 — variável: `multerFiles`
- L183 — variável: `attachments`
- L185 — variável: `savedAttachments`
- L187 — variável: `response`
- L196 — variável: `getRequestsByEmail`
- L204 — variável: `parsed`
- L210 — variável: `requests`
- L222 — variável: `parsed`
- L228 — variável: `requests`
- L233 — variável: `getAssignees`
- L237 — variável: `patchAssignee`
- L238 — variável: `protocol`
- L240 — variável: `parsed`
- L245 — variável: `response`
- L255 — variável: `patchInternalAssignee`
- L256 — variável: `protocol`
- L258 — variável: `parsed`
- L263 — variável: `response`
- L273 — variável: `patchRequestStatus`
- L274 — variável: `protocol`
- L276 — variável: `parsed`
- L281 — variável: `response`
- L291 — variável: `postCancelRequest`
- L292 — variável: `protocol`
- L293 — variável: `parsed`
- L295 — variável: `{ fields, message }`
- L299 — variável: `response`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L44 — variável: `INITIAL_REQUEST_STATUS`
- L91 — variável: `{ request_id, meeting_scheduled_for, meeting_link }`
- L94 — variável: `mapping`
- L102 — variável: `reopenedAt`
- L159 — variável: `email`
- L206 — variável: `row`
- L220 — variável: `requesterId`
- L243 — variável: `result`
- L247 — variável: `row`
- L264 — variável: `email`
- L265 — variável: `requestId`
- L267 — variável: `manualControls`
- L268 — variável: `processDocumentation`
- L269 — variável: `similarSolution`
- L270 — variável: `otherAreas`
- L271 — variável: `restrictedInfo`
- L273 — variável: `insertedRows`
- L332 — variável: `row`
- L351 — parâmetro: `scheduledFor`
- L351 — retorno da função: `<anônima>()`
- L370 — parâmetro: `attachment`
- L370 — retorno da função: `<anônima>()`
- L387 — parâmetro: `trx`
- L387 — retorno da função: `<anônima>()`
- L388 — variável: `categoryId`
- L394 — variável: `statusId`
- L395 — variável: `requesterId`
- L396 — variável: `saved`
- L405 — variável: `email`
- L423 — variável: `row`
- L438 — variável: `PUBLIC_STATUS_SUMMARY_SQL`
- L441 — retorno da função: `baseSummaryQuery()`
- L458 — parâmetro: `builder`
- L458 — retorno da função: `<anônima>()`
- L468 — variável: `countRows`
- L474 — variável: `total`
- L476 — variável: `rows`
- L491 — parâmetro: `row`
- L491 — retorno da função: `<anônima>()`
- L517 — variável: `response`
- L550 — variável: `meetingScheduledFor`
- L552 — variável: `meeting`
- L556 — variável: `openedAt`
- L598 — variável: `hasMapping`
- L600 — variável: `query`
- L628 — variável: `baseSelect`
- L699 — variável: `mappingSelect`
- L743 — variável: `row`
- L746 — parâmetro: `query`
- L746 — retorno da função: `<anônima>()`
- L771 — variável: `profileIds`
- L797 — variável: `numericId`
- L849 — variável: `hasMapping`
- L871 — variável: `query`
- L883 — variável: `row`
- L931 — variável: `statusId`
- L932 — variável: `expectedStatusId`
- L965 — variável: `triages`
- L1024 — variável: `hasMappingColumn`
- L1043 — variável: `query`
- L1055 — variável: `row`
- L1083 — retorno da função: `<anônima>()`
- L1148 — variável: `manualControls`
- L1149 — variável: `processDocumentation`
- L1150 — variável: `similarSolution`
- L1151 — variável: `otherAreas`
- L1152 — variável: `restrictedInfo`

### [src/modules/requests/requests.router.ts](../src/modules/requests/requests.router.ts)

- L31 — variável: `requestsRoutes`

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

- L135 — variável: `user`
- L148 — variável: `normalizedProtocol`
- L150 — variável: `found`
- L160 — variável: `identity`
- L161 — variável: `isOwner`
- L177 — retorno da função: `registerRequest()`
- L185 — variável: `payload`
- L191 — variável: `err`
- L201 — variável: `identity`
- L218 — variável: `email`
- L227 — variável: `normalizedEmail`
- L263 — parâmetro: `value`
- L263 — retorno da função: `<anônima>()`
- L271 — variável: `request`
- L283 — parâmetro: `row`
- L283 — retorno da função: `<anônima>()`
- L293 — variável: `canReadInternalNotes`
- L297 — variável: `canReadPendingItems`
- L303 — variável: `requestId`
- L304 — variável: `[attachments, schedulePreferences, evaluation]`
- L313 — variável: `meeting`
- L323 — retorno da função: `<anônima>()`
- L323 — variável: `pendingSummary`
- L333 — variável: `summary`
- L334 — variável: `correctionAlert`
- L335 — variável: `unreadRaw`
- L374 — variável: `openedAt`
- L375 — variável: `lastUpdate`
- L377 — variável: `assigneeUserId`
- L378 — variável: `mappingUserId`
- L380 — variável: `assignee`
- L389 — variável: `mappingAssignee`
- L453 — parâmetro: `row`
- L453 — retorno da função: `<anônima>()`
- L457 — parâmetro: `attachment`
- L457 — retorno da função: `<anônima>()`
- L496 — variável: `trimmed`
- L503 — variável: `record`
- L507 — variável: `{ __triage: _triage, observations: _obs, ...rest }`
- L532 — variável: `TRACKING_INVALID_IDENTITY`
- L535 — variável: `scheduledFor`
- L601 — variável: `openedAt`
- L619 — variável: `INITIAL_CANCEL_CYCLE`
- L631 — parâmetro: `trx`
- L631 — retorno da função: `<anônima>()`
- L632 — variável: `locked`
- L634 — variável: `request`
- L653 — variável: `lastTechnicalMessage`
- L682 — variável: `requestId`
- L683 — variável: `[attachments, schedulePreferences]`
- L688 — variável: `meeting`
- L689 — variável: `complementary`
- L692 — variável: `{ impacts, ...base }`
- L693 — variável: `closureRef`
- L698 — variável: `canCancel`
- L723 — parâmetro: `preference`
- L723 — retorno da função: `<anônima>()`
- L728 — parâmetro: `attachment`
- L728 — retorno da função: `<anônima>()`
- L757 — variável: `normalizedProtocol`
- L782 — variável: `row`
- L795 — variável: `mode`
- L801 — variável: `identity`
- L808 — variável: `row`
- L810 — variável: `nameOk`
- L813 — variável: `emailOk`
- L835 — variável: `access`
- L856 — variável: `access`
- L975 — variável: `request`
- L981 — parâmetro: `row`
- L981 — retorno da função: `<anônima>()`
- L986 — parâmetro: `trx`
- L986 — retorno da função: `<anônima>()`
- L1005 — variável: `updatedRequest`
- L1027 — variável: `RN010_ELIGIBLE_SCREENING`
- L1064 — variável: `candidate`
- L1065 — variável: `assignable`
- L1079 — variável: `candidate`
- L1080 — variável: `assignable`
- L1097 — variável: `error`
- L1121 — variável: `request`
- L1127 — parâmetro: `row`
- L1127 — retorno da função: `<anônima>()`
- L1137 — variável: `assignee`
- L1140 — retorno da função: `<anônima>()`
- L1144 — variável: `previousId`
- L1145 — variável: `nextId`
- L1147 — variável: `auditNext`
- L1148 — variável: `auditPrev`
- L1151 — variável: `action`
- L1153 — variável: `shouldAdvanceStatus`
- L1161 — variável: `previousMapping`
- L1162 — variável: `auditPrevMapping`
- L1168 — parâmetro: `trx`
- L1168 — retorno da função: `<anônima>()`
- L1172 — variável: `auditId`
- L1256 — variável: `request`
- L1262 — parâmetro: `row`
- L1262 — retorno da função: `<anônima>()`
- L1272 — variável: `hasAssignee`
- L1273 — variável: `hasMapping`
- L1278 — variável: `raw`
- L1280 — variável: `previous`
- L1281 — variável: `auditPrev`
- L1284 — parâmetro: `trx`
- L1284 — retorno da função: `<anônima>()`
- L1302 — retorno da função: `<anônima>()`
- L1302 — variável: `resolved`
- L1305 — variável: `previous`
- L1306 — variável: `auditPrev`
- L1309 — variável: `previousMapping`
- L1310 — variável: `auditPrevMapping`
- L1313 — variável: `action`
- L1314 — variável: `shouldAdvance`
- L1317 — parâmetro: `trx`
- L1317 — retorno da função: `<anônima>()`
- L1325 — variável: `auditId`
- L1388 — variável: `raw`
- L1390 — variável: `previous`
- L1391 — variável: `auditPrev`
- L1394 — parâmetro: `trx`
- L1394 — retorno da função: `<anônima>()`
- L1412 — retorno da função: `<anônima>()`
- L1412 — variável: `resolved`
- L1415 — variável: `previous`
- L1416 — variável: `auditPrev`
- L1419 — variável: `previousAssignee`
- L1420 — variável: `auditPrevAssignee`
- L1423 — variável: `action`
- L1424 — parâmetro: `trx`
- L1424 — retorno da função: `<anônima>()`
- L1432 — variável: `auditId`
- L1480 — variável: `updatedRequest`
- L1550 — variável: `current`
- L1584 — variável: `request`
- L1590 — parâmetro: `row`
- L1590 — retorno da função: `<anônima>()`
- L1598 — variável: `target`
- L1626 — variável: `requiresOverride`
- L1628 — variável: `hasStatusOverride`
- L1651 — variável: `changeOrigin`
- L1653 — parâmetro: `trx`
- L1653 — retorno da função: `<anônima>()`
- L1653 — variável: `{ lastUpdate, committed }`
- L1654 — variável: `locked`
- L1668 — variável: `current`
- L1681 — variável: `persistedAt`
- L1693 — variável: `auditId`
- L1718 — variável: `committedNotifications`

### [src/modules/requests/statusTransition.ts](../src/modules/requests/statusTransition.ts)

- L32 — variável: `lastTechnicalMessage`
- L41 — variável: `query`
- L45 — variável: `rows`
- L46 — variável: `row`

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

- L80 — variável: `TRIAGE_COLUMNS`
- L133 — variável: `row`
- L167 — retorno da função: `<anônima>()`
- L189 — variável: `raw`
- L209 — variável: `{ protocol, categoryId, statusId, isStatusPublic, lastTechnicalMessage, expectedStatusId, updatedBy, trx, }`
- L219 — variável: `source`
- L247 — variável: `updatedRows`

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
- L178 — variável: `request`
- L183 — variável: `canAccess`
- L200 — variável: `request`
- L223 — variável: `canAccess`
- L240 — variável: `exitStatus`
- L261 — variável: `categoryName`
- L263 — variável: `newCategory`
- L298 — variável: `committedNotifications`

### [src/modules/sla/sla.audit.ts](../src/modules/sla/sla.audit.ts)

- L39 — parâmetro: `index`
- L39 — parâmetro: `stageKey`
- L39 — retorno da função: `<anônima>()`
- L39 — variável: `STAGE_RANK`
- L43 — parâmetro: `left`
- L43 — parâmetro: `right`
- L43 — retorno da função: `<anônima>()`
- L54 — parâmetro: `left`
- L54 — parâmetro: `right`
- L54 — retorno da função: `<anônima>()`
- L66 — parâmetro: `holiday`
- L66 — retorno da função: `<anônima>()`
- L73 — retorno da função: `auditFields()`
- L117 — variável: `previous`
- L118 — variável: `next`
- L119 — variável: `keys`
- L121 — variável: `key`
- L122 — variável: `before`
- L123 — variável: `after`

### [src/modules/sla/sla.cache.ts](../src/modules/sla/sla.cache.ts)

- L5 — variável: `ACTIVE_POLICY_KEY`

### [src/modules/sla/sla.controller.ts](../src/modules/sla/sla.controller.ts)

- L18 — variável: `parsed`
- L25 — variável: `getActivePolicy`
- L26 — variável: `response`
- L30 — variável: `createVersion`
- L31 — variável: `parsed`
- L37 — variável: `created`
- L41 — variável: `listVersions`
- L42 — variável: `parsed`
- L51 — variável: `getVersion`
- L52 — variável: `version`
- L56 — variável: `activateVersion`
- L57 — variável: `activated`

### [src/modules/sla/sla.mappers.ts](../src/modules/sla/sla.mappers.ts)

- L17 — variável: `STAGE_ORDER`
- L18 — parâmetro: `index`
- L18 — parâmetro: `stageKey`
- L18 — retorno da função: `<anônima>()`
- L21 — variável: `CONTEXT_ORDER`
- L22 — parâmetro: `context`
- L22 — parâmetro: `index`
- L22 — retorno da função: `<anônima>()`
- L57 — parâmetro: `left`
- L57 — parâmetro: `right`
- L57 — retorno da função: `<anônima>()`
- L58 — variável: `byStage`
- L61 — variável: `byContext`
- L86 — variável: `{ version }`
- L89 — parâmetro: `left`
- L89 — parâmetro: `right`
- L89 — retorno da função: `<anônima>()`
- L90 — parâmetro: `stage`
- L90 — retorno da função: `<anônima>()`
- L95 — parâmetro: `target`
- L95 — retorno da função: `<anônima>()`
- L115 — parâmetro: `left`
- L115 — parâmetro: `right`
- L115 — retorno da função: `<anônima>()`
- L118 — parâmetro: `interval`
- L118 — retorno da função: `<anônima>()`
- L124 — parâmetro: `left`
- L124 — parâmetro: `right`
- L124 — retorno da função: `<anônima>()`
- L125 — parâmetro: `holiday`
- L125 — retorno da função: `<anônima>()`
- L134 — parâmetro: `left`
- L134 — parâmetro: `right`
- L134 — retorno da função: `<anônima>()`
- L138 — parâmetro: `trigger`
- L138 — retorno da função: `<anônima>()`

### [src/modules/sla/sla.repository.ts](../src/modules/sla/sla.repository.ts)

- L118 — variável: `stages`
- L122 — variável: `targets`
- L126 — variável: `development`
- L130 — variável: `calendar`
- L134 — variável: `intervals`
- L138 — variável: `holidays`
- L149 — variável: `consumptionTriggers`
- L167 — parâmetro: `trx`
- L167 — retorno da função: `<anônima>()`
- L168 — variável: `version`
- L174 — variável: `blocks`
- L184 — variável: `version`
- L187 — variável: `blocks`
- L195 — variável: `version`
- L204 — parâmetro: `trx`
- L204 — retorno da função: `<anônima>()`
- L204 — variável: `snapshot`
- L212 — variável: `filter`
- L214 — variável: `totalRow`
- L215 — variável: `total`
- L217 — variável: `rows`
- L234 — variável: `rows`
- L237 — parâmetro: `row`
- L237 — retorno da função: `<anônima>()`
- L241 — variável: `row`
- L249 — variável: `rows`
- L258 — variável: `row`
- L272 — parâmetro: `stage`
- L272 — retorno da função: `<anônima>()`
- L281 — parâmetro: `target`
- L281 — retorno da função: `<anônima>()`
- L304 — parâmetro: `interval`
- L304 — retorno da função: `<anônima>()`
- L314 — parâmetro: `holiday`
- L314 — retorno da função: `<anônima>()`
- L327 — parâmetro: `trigger`
- L327 — retorno da função: `<anônima>()`
- L341 — variável: `result`
- L345 — variável: `row`
- L360 — variável: `rows`
- L371 — variável: `row`

### [src/modules/sla/sla.router.ts](../src/modules/sla/sla.router.ts)

- L12 — variável: `slaPolicyRoutes`

### [src/modules/sla/sla.schema.ts](../src/modules/sla/sla.schema.ts)

- L4 — variável: `hourMinuteSchema`
- L6 — variável: `isoDateSchema`
- L8 — variável: `requiredText`
- L15 — variável: `createSlaPolicyVersionSchema`
- L69 — variável: `listSlaPolicyVersionsQuerySchema`
- L86 — variável: `slaVersionIdParamSchema`

### [src/modules/sla/sla.service.ts](../src/modules/sla/sla.service.ts)

- L33 — parâmetro: `invalidateActive`
- L35 — variável: `result`
- L61 — variável: `constraint`
- L79 — variável: `snapshot`
- L102 — parâmetro: `trx`
- L102 — retorno da função: `<anônima>()`
- L106 — variável: `write`
- L107 — variável: `previousSnapshot`
- L108 — variável: `versionRow`
- L121 — variável: `snapshot`
- L124 — variável: `response`
- L143 — variável: `error`
- L158 — variável: `{ rows, total }`
- L170 — variável: `snapshot`
- L185 — parâmetro: `trx`
- L185 — retorno da função: `<anônima>()`
- L188 — variável: `version`
- L207 — variável: `previousSnapshot`
- L208 — variável: `clock`
- L211 — variável: `snapshot`
- L214 — variável: `response`
- L230 — variável: `error`

### [src/modules/sla/sla.validation.ts](../src/modules/sla/sla.validation.ts)

- L23 — variável: `MIN_DEVELOPMENT_HOURS`
- L24 — variável: `MAX_DEVELOPMENT_HOURS`
- L25 — variável: `MIN_THRESHOLD_PERCENT`
- L26 — variável: `MAX_THRESHOLD_PERCENT`
- L38 — parâmetro: `statusCode`
- L59 — variável: `seen`
- L61 — variável: `stage`
- L71 — variável: `stageKey`
- L77 — parâmetro: `stage`
- L77 — retorno da função: `<anônima>()`
- L84 — parâmetro: `stage`
- L84 — parâmetro: `stage`
- L84 — retorno da função: `<anônima>()`
- L84 — retorno da função: `<anônima>()`
- L92 — parâmetro: `target`
- L92 — retorno da função: `<anônima>()`
- L108 — parâmetro: `priorityId`
- L108 — retorno da função: `<anônima>()`
- L120 — parâmetro: `target`
- L120 — retorno da função: `<anônima>()`
- L120 — variável: `conflicts`
- L129 — variável: `stageKey`
- L135 — variável: `context`
- L136 — variável: `priorityId`
- L137 — variável: `present`
- L138 — parâmetro: `target`
- L138 — retorno da função: `<anônima>()`
- L153 — variável: `expectedCount`
- L154 — parâmetro: `stageKey`
- L154 — retorno da função: `<anônima>()`
- L166 — variável: `{ minHours, defaultHours, maxHours }`
- L181 — parâmetro: `interval`
- L181 — retorno da função: `<anônima>()`
- L181 — variável: `intervals`
- L192 — parâmetro: `holiday`
- L192 — retorno da função: `<anônima>()`
- L192 — variável: `holidays`
- L210 — parâmetro: `interval`
- L210 — retorno da função: `<anônima>()`
- L210 — variável: `slots`
- L215 — parâmetro: `holiday`
- L215 — retorno da função: `<anônima>()`
- L215 — variável: `holidayKeys`
- L226 — variável: `seen`
- L228 — parâmetro: `trigger`
- L228 — retorno da função: `<anônima>()`
- L238 — variável: `key`
- L264 — variável: `stages`
- L265 — variável: `enabledStages`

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

- L19 — variável: `router`

### [src/server.ts](../src/server.ts)

- L6 — variável: `PORT`
- L9 — parâmetro: `e`
- L9 — retorno da função: `<anônima>()`
- L11 — retorno da função: `<anônima>()`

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

- L13 — variável: `CURRENT_MAPPING_ASSIGNEE_JOIN`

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
- L120 — parâmetro: `action`
- L120 — retorno da função: `<anônima>()`

### [src/shared/audit/auditLogger.ts](../src/shared/audit/auditLogger.ts)

- L43 — variável: `row`
- L118 — variável: `isStatusTransition`
- L120 — variável: `[statusId, previousStatusId]`
- L130 — variável: `actorProfile`
- L132 — variável: `rows`
- L155 — variável: `row`

### [src/shared/audit/statusAuditActions.ts](../src/shared/audit/statusAuditActions.ts)

- L7 — variável: `STATUS_AUDIT_ACTIONS`
- L16 — parâmetro: `action`
- L16 — retorno da função: `<anônima>()`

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
- L148 — parâmetro: `profile`
- L148 — retorno da função: `<anônima>()`
- L148 — variável: `rootProfiles`
- L154 — variável: `seenNames`
- L156 — variável: `profile`
- L162 — variável: `seenKeys`
- L164 — variável: `grant`

### [src/shared/catalog/fieldCatalog.ts](../src/shared/catalog/fieldCatalog.ts)

- L6 — variável: `FIELD_KEYS`
- L162 — variável: `value`
- L164 — variável: `date`

### [src/shared/catalog/permissionCatalog.ts](../src/shared/catalog/permissionCatalog.ts)

- L12 — variável: `CUSTODIES`
- L37 — variável: `PERMISSION_CATALOG`
- L287 — variável: `ASSIGNABILITY_PREDICATES`
- L292 — variável: `DEFINITION_BY_KEY`
- L293 — parâmetro: `entry`
- L293 — retorno da função: `<anônima>()`
- L296 — variável: `ORDER_BY_KEY`
- L297 — parâmetro: `entry`
- L297 — parâmetro: `index`
- L297 — retorno da função: `<anônima>()`
- L301 — variável: `entry`
- L344 — variável: `seen`
- L347 — variável: `grant`
- L348 — variável: `entry`
- L376 — variável: `permission`
- L377 — variável: `dependency`
- L384 — parâmetro: `left`
- L384 — parâmetro: `right`
- L384 — retorno da função: `<anônima>()`
- L386 — parâmetro: `{ key, custody }`
- L386 — retorno da função: `<anônima>()`
- L394 — variável: `keys`
- L396 — variável: `entry`
- L406 — variável: `acceptsGlobal`
- L417 — variável: `entry`
- L418 — variável: `dependency`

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
- L123 — variável: `STATUS_MODES`
- L158 — variável: `PRIORITIZATION_CRITERIA`

### [src/shared/types/queue.types.ts](../src/shared/types/queue.types.ts)

- L24 — variável: `QUEUE_SORT_BY`
- L28 — variável: `QUEUE_SORT_ORDER`

### [src/shared/types/requests.ts](../src/shared/types/requests.ts)

- L10 — variável: `REQUEST_PRIORITIES`
- L21 — variável: `TERMINAL_STATUSES`

### [src/shared/types/sla.ts](../src/shared/types/sla.ts)

- L8 — variável: `SLA_STAGES`
- L19 — variável: `SLA_TARGET_STAGES`
- L24 — variável: `SLA_ASSIGNMENT_CONTEXTS`
- L28 — variável: `SLA_POLICY_STATES`
- L32 — variável: `SLA_HOLIDAY_SCOPES`
- L37 — variável: `SLA_TIMEZONE`
- L44 — variável: `SLA_PRIORITY_IDS`
- L50 — variável: `SLA_VERSION_WRITE_ERROR_CODES`
- L67 — variável: `SLA_VERSION_CREATE_CONFLICT_CODES`

### [src/shared/types/status.ts](../src/shared/types/status.ts)

- L10 — variável: `STATUS_IDS`
- L28 — variável: `CORE_STATUS_IDS`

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

- L97 — variável: `row`
- L131 — variável: `row`
- L178 — variável: `status`
- L194 — variável: `custodian`
- L238 — variável: `row`
- L406 — variável: `row`
- L660 — variável: `requiresAttachment`
- L878 — variável: `requesterRow`
- L903 — variável: `category`

### [src/modules/pendingItems/pendingItems.router.ts](../src/modules/pendingItems/pendingItems.router.ts)

- L63 — parâmetro: `err`

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

- L147 — variável: `parsed`
- L159 — variável: `parsed`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L138 — variável: `rawAssets`

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

- L268 — variável: `row`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L58 — variável: `row`

### [src/modules/profiles/profiles.repository.ts](../src/modules/profiles/profiles.repository.ts)

- L89 — variável: `row`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L97 — variável: `row`
- L166 — variável: `row`
- L216 — variável: `row`
- L229 — variável: `row`
- L244 — variável: `row`
- L300 — parâmetro: `r`
- L300 — variável: `row`
- L309 — parâmetro: `row`
- L328 — variável: `[row]`

### [src/modules/queue/queue.repository.ts](../src/modules/queue/queue.repository.ts)

- L42 — variável: `result`

### [src/modules/reports/dashboardIndicators.repository.ts](../src/modules/reports/dashboardIndicators.repository.ts)

- L72 — variável: `result`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L94 — variável: `mapping`
- L206 — variável: `row`
- L423 — variável: `row`
- L517 — variável: `response`
- L743 — variável: `row`
- L883 — variável: `row`
- L1055 — variável: `row`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L263 — parâmetro: `value`

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

- L133 — variável: `row`

### [src/modules/sla/sla.repository.ts](../src/modules/sla/sla.repository.ts)

- L341 — variável: `result`

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

- L284 — variável: `user`
- L301 — variável: `[requester, professional]`
- L710 — variável: `result`
- L744 — variável: `existing`
- L767 — variável: `anon`

### [src/server.ts](../src/server.ts)

- L9 — parâmetro: `e`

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
