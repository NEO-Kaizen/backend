# InventÃ¡rio de tipagens TypeScript

> Arquivo gerado por `npm run docs:types` a partir dos arquivos `src/**/*.ts` e do `tsconfig.json` do projeto. NÃ£o edite manualmente: rode o comando para atualizar. NÃ£o inclui dependÃªncias nem arquivos `.d.ts`.

## Resumo

- Arquivos-fonte analisados: **200**.
- Tipos nomeados: **341** â€” 242 interfaces, 96 aliases `type`, 3 classes e 0 enums.
- DeclaraÃ§Ãµes sem anotaÃ§Ã£o explÃ­cita: **2165** â€” 1612 variÃ¡veis, 278 parÃ¢metros e 275 retornos de funÃ§Ãµes/mÃ©todos.
- DeclaraÃ§Ãµes com tipo efetivo `any` detectado pelo checker: **48**; ocorrÃªncias com a palavra-chave `any` explÃ­cita no cÃ³digo-fonte: **0**.
- Arquivos com pelo menos uma declaraÃ§Ã£o sem anotaÃ§Ã£o: **154**; arquivos sem ocorrÃªncias sÃ£o omitidos das seÃ§Ãµes 2 e 3.
- Erros de typecheck no momento da geraÃ§Ã£o: **0** (mesmo `tsconfig.json`; 0 significa que `npm run typecheck` passa).

## Como interpretar

- **Tipados:** as definiÃ§Ãµes abaixo mostram os tipos nomeados (interfaces, aliases, classes e enums) como estÃ£o declarados no cÃ³digo. As anotaÃ§Ãµes de propriedades e membros aparecem nas prÃ³prias definiÃ§Ãµes.
- **Sem anotaÃ§Ã£o explÃ­cita:** a declaraÃ§Ã£o nÃ£o traz `: Tipo` no local indicado. Isso **nÃ£o** significa necessariamente falta de tipo: o compilador pode inferi-lo pelo inicializador, contexto ou assinatura. A lista inclui variÃ¡veis (inclusive destructuring, `for...of`/`for...in` e variÃ¡vel de `catch`), parÃ¢metros e retornos de funÃ§Ãµes, mÃ©todos e getters.
- **`any`:** o checker determinou tipo efetivo `any` para os itens listados. Em destructuring, o item Ã© marcado quando o padrÃ£o ou qualquer elemento tem tipo `any`. A lista deve ser revisada priorizando as fronteiras com bibliotecas e APIs sem tipo suficientemente especÃ­fico.
- **Linhas:** referem-se ao estado do cÃ³digo no momento da geraÃ§Ã£o. Como os nÃºmeros mudam a cada alteraÃ§Ã£o em `src/`, valide com `npm run docs:types:check` antes de publicar mudanÃ§as de tipagem.

## 1. Tipos nomeados e suas definiÃ§Ãµes

### [src/docs/swagger.ts](../src/docs/swagger.ts)

#### L24 â€” interface SwaggerInterceptorRequest

```ts
interface SwaggerInterceptorRequest {
  withCredentials: boolean;
  headers: Record<string, string>;
  [key: string]: unknown;
}
```

### [src/modules/auditHistory/auditHistory.repository.ts](../src/modules/auditHistory/auditHistory.repository.ts)

#### L4 â€” interface AuditSummaryRow

```ts
interface AuditSummaryRow {
  audit_id: number;
  entity_type: string;
  action_type: string;
  user_id: number | null;
  actor_name: string | null;
  occurred_at: Date;
}
```

#### L13 â€” interface AuditCountRow

```ts
interface AuditCountRow {
  total: number | string;
}
```

#### L17 â€” interface AuditHistoryDetailRow

```ts
interface AuditHistoryDetailRow {
  audit_id: number | string;
  entity_type: string;
  entity_id: string;
  action_type: string;
  user_id: number | string | null;
  actor_name: string | null;
  previous_value: string | null;
  new_value: string | null;
  note: string | null;
  last_technical_message: string | null;
  ip_address: string | null;
  change_origin: string | null;
  occurred_at: Date | string;
}
```

### [src/modules/auth/auth.repository.ts](../src/modules/auth/auth.repository.ts)

#### L50 â€” interface AuthState

```ts
export interface AuthState {
  is_active: boolean;
  profile_is_active: boolean;
  profile_name: string;
  must_change_password: boolean;
  password_changed_at: Date;
}
```

### [src/modules/auth/auth.service.ts](../src/modules/auth/auth.service.ts)

#### L11 â€” interface SessionUserResult

```ts
export interface SessionUserResult {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  mustChangePassword: boolean;
  /** Época (ms) de `users.password_changed_at` — vai no payload do JWT. */
  passwordChangedAt: number;
}
```

### [src/modules/DTOs/auditHistory/AuditHistory.dto.ts](../src/modules/DTOs/auditHistory/AuditHistory.dto.ts)

#### L3 â€” interface AuditHistoryQuery

```ts
export interface AuditHistoryQuery {
  page?: number;
  limit?: number;
  entityType?: AuditEntityType;
}
```

#### L9 â€” interface AuditActor

```ts
export interface AuditActor {
  kind: "system" | "user";
  userId: number | null;
  displayName: string | null;
}
```

#### L15 â€” interface AuditHistorySummary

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

#### L25 â€” interface AuditHistoryDetail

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
  ip_address: string | null;
  /** Valor persistido em `audit_history.change_origin`; histórico pode estar fora de `ChangeOrigin`. */
  change_origin: string | null;
  occurred_at: string;
}
```

#### L44 â€” interface AuditHistoryListResponse

```ts
export interface AuditHistoryListResponse {
  items: AuditHistorySummary[];
  total: number;
  page: number;
  limit: number;
}
```

### [src/modules/DTOs/auth/ChangePasswordRequest.dto.ts](../src/modules/DTOs/auth/ChangePasswordRequest.dto.ts)

#### L1 â€” interface ChangePasswordRequest

```ts
export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmNewPassword: string;
}
```

### [src/modules/DTOs/auth/ChangePasswordResponse.dto.ts](../src/modules/DTOs/auth/ChangePasswordResponse.dto.ts)

#### L3 â€” interface ChangePasswordResponseDTO

```ts
export interface ChangePasswordResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  mustChangePassword: boolean;
}
```

### [src/modules/DTOs/auth/LoginRequest.dto.ts](../src/modules/DTOs/auth/LoginRequest.dto.ts)

#### L1 â€” interface LoginRequestDTO

```ts
export interface LoginRequestDTO {
  email: string;
  password: string;
}
```

### [src/modules/DTOs/auth/LoginResponse.dto.ts](../src/modules/DTOs/auth/LoginResponse.dto.ts)

#### L3 â€” interface LoginResponseDTO

```ts
export interface LoginResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  mustChangePassword: boolean;
}
```

### [src/modules/DTOs/auth/MeResponse.dto.ts](../src/modules/DTOs/auth/MeResponse.dto.ts)

#### L3 â€” interface MeResponseDTO

```ts
export interface MeResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role: Role;
  mustChangePassword: boolean;
}
```

### [src/modules/DTOs/internalNotes/InternalNotes.dto.ts](../src/modules/DTOs/internalNotes/InternalNotes.dto.ts)

#### L9 â€” interface TimelineActorDTO

```ts
export interface TimelineActorDTO {
  id: string;
  name: string;
  role: InternalRole;
}
```

#### L15 â€” interface TimelineNote

```ts
export interface TimelineNote {
  type: "note";
  id: string;
  content: string;
  createdAt: string;
  author: TimelineActorDTO;
}
```

#### L23 â€” interface TimelineEvent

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

#### L40 â€” alias TimelineItem

```ts
export type TimelineItem = TimelineNote | TimelineEvent;
```

#### L42 â€” interface TriageHistoryEntry

```ts
export interface TriageHistoryEntry {
  triage: TriageAssessment;
  occurredAt: string;
}
```

#### L47 â€” interface MappingHistoryEntry

```ts
export interface MappingHistoryEntry {
  mapping: MappingResponseDTO;
  occurredAt: string;
}
```

#### L52 â€” interface InternalNotesResponse

```ts
export interface InternalNotesResponse {
  items: TimelineItem[];
  nextCursor: string | null;
  unseenCount: number;
  triages: TriageHistoryEntry[];
  mappings: MappingHistoryEntry[];
}
```

#### L60 â€” interface CreateInternalNoteRequest

```ts
export interface CreateInternalNoteRequest {
  content: string;
}
```

#### L64 â€” interface MarkInternalNotesReadRequest

```ts
export interface MarkInternalNotesReadRequest {
  lastReadNoteId: string;
}
```

### [src/modules/DTOs/notifications/Notifications.dto.ts](../src/modules/DTOs/notifications/Notifications.dto.ts)

#### L7 â€” interface NotificationItem

```ts
export interface NotificationItem {
  id: string;
  type: NotificationEventType;
  payload: NotificationPayload;
  readAt: string | null;
  createdAt: string;
}
```

#### L15 â€” interface NotificationListResponse

```ts
export interface NotificationListResponse {
  items: NotificationItem[];
  /** Cursor opaco para a próxima página; `null` na última. */
  nextCursor: string | null;
}
```

#### L21 â€” interface NotificationUnreadCountResponse

```ts
export interface NotificationUnreadCountResponse {
  unreadCount: number;
}
```

#### L25 â€” interface NotificationMarkReadResponse

```ts
export interface NotificationMarkReadResponse {
  id: string;
  readAt: string;
}
```

#### L30 â€” interface NotificationMarkAllReadResponse

```ts
export interface NotificationMarkAllReadResponse {
  markedRead: number;
}
```

### [src/modules/DTOs/pendingItems/PendingItems.dto.ts](../src/modules/DTOs/pendingItems/PendingItems.dto.ts)

#### L23 â€” interface PendingItem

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

#### L40 â€” interface CreatePendingItemsBody

```ts
export interface CreatePendingItemsBody {
  observation?: string;
  requestAttachment?: boolean;
  items?: Array<{ fieldKey: string; comment: string }>;
}
```

#### L46 â€” interface CreatePendingItemsResponse

```ts
export interface CreatePendingItemsResponse {
  batchId: string;
  requestAttachment: boolean;
  items: PendingItem[];
}
```

#### L57 â€” interface ListPendingItemsResponse

```ts
export interface ListPendingItemsResponse {
  batchId: string | null;
  requestAttachment: boolean;
  items: PendingItem[];
}
```

#### L63 â€” alias ReviewDecision

```ts
export type ReviewDecision = "validate" | "reopen";
```

#### L65 â€” alias ReviewPendingItemDecision

```ts
export type ReviewPendingItemDecision =
  | { id: string; decision: "validate"; note?: string }
  | { id: string; decision: "reopen"; comment: string };
```

#### L69 â€” interface ReviewPendingItemsBody

```ts
export interface ReviewPendingItemsBody {
  batchId: string;
  requestAttachment?: boolean;
  items: ReviewPendingItemDecision[];
}
```

#### L75 â€” interface ReviewPendingItemsResponse

```ts
export interface ReviewPendingItemsResponse {
  batchId: string;
  items: PendingItem[];
}
```

### [src/modules/DTOs/portalConfig/PortalConfigRequests.dto.ts](../src/modules/DTOs/portalConfig/PortalConfigRequests.dto.ts)

#### L10 â€” interface UpdateAccessRequest

```ts
export interface UpdateAccessRequest {
  solicitationMode: "PUBLIC" | "AUTHENTICATED";
}
```

#### L15 â€” interface UpdateIdentityRequest

```ts
export interface UpdateIdentityRequest {
  platformName?: string;
  protocolMask?: string;
}
```

#### L21 â€” interface UpdateThemeRequest

```ts
export interface UpdateThemeRequest {
  theme: ThemeSection["theme"];
}
```

#### L30 â€” alias PortalAssetsPatchDto

```ts
export type PortalAssetsPatchDto = Partial<Record<AssetKey, string>> & {
  logoUsePrimaryColor?: boolean;
};
```

#### L35 â€” interface UpdateCategoriesRequest

```ts
export interface UpdateCategoriesRequest {
  categories: CategoriesSection["categories"];
}
```

#### L40 â€” interface UpdateStatusesRequest

```ts
export interface UpdateStatusesRequest {
  statuses: StatusesSection["statuses"];
}
```

#### L45 â€” interface UpdatePrioritizationWeightsRequest

```ts
export interface UpdatePrioritizationWeightsRequest {
  prioritizationWeights: PrioritizationWeightsSection["prioritizationWeights"];
}
```

### [src/modules/DTOs/portalConfig/PortalConfigResponse.dto.ts](../src/modules/DTOs/portalConfig/PortalConfigResponse.dto.ts)

#### L2 â€” alias PortalConfigResponse

```ts
export type PortalConfigResponse = import("../../../shared/types/portalConfig.ts").PortalConfig;
```

### [src/modules/DTOs/prioritization/PrioritizationRequests.dto.ts](../src/modules/DTOs/prioritization/PrioritizationRequests.dto.ts)

#### L4 â€” interface EvaluatePrioritizationRequest

```ts
export interface EvaluatePrioritizationRequest {
  notes: Record<string, number>;
  justification?: string;
}
```

#### L10 â€” interface EvaluationSnapshot

```ts
export interface EvaluationSnapshot {
  notes: Record<string, number>;
  score: number;
  classification: Classification;
}
```

### [src/modules/DTOs/prioritization/PrioritizationResponse.dto.ts](../src/modules/DTOs/prioritization/PrioritizationResponse.dto.ts)

#### L4 â€” interface CriterionResponse

```ts
export interface CriterionResponse {
  id: string;
  name: string;
  weight: number;
}
```

#### L11 â€” interface ListCriteriaResponse

```ts
export interface ListCriteriaResponse {
  criteria: CriterionResponse[];
}
```

#### L16 â€” interface EvaluatePrioritizationResponse

```ts
export interface EvaluatePrioritizationResponse {
  protocol: string;
  score: number;
  classification: Classification;
  calculatedAt: string;
  calculatedBy: number;
}
```

### [src/modules/DTOs/queue/mapping.dto.ts](../src/modules/DTOs/queue/mapping.dto.ts)

#### L9 â€” alias MappingModality

```ts
export type MappingModality = "REMOTE" | "IN_PERSON";
```

#### L16 â€” interface MappingParticipant

```ts
export interface MappingParticipant {
  id: string | null;
  name: string;
  email: string;
}
```

#### L27 â€” interface MappingParticipantInput

```ts
export interface MappingParticipantInput {
  id?: string;
  name: string;
  email: string;
}
```

#### L34 â€” interface MappingValues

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

#### L44 â€” interface ResolvedParticipant

```ts
export interface ResolvedParticipant {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L60 â€” interface MappingAssignee

```ts
export interface MappingAssignee {
  id: string;
  userId: string;
  name: string;
  email: string;
  jobTitle: string | null;
}
```

#### L72 â€” interface MappingResponseDTO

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

#### L102 â€” interface MappingPayloadDTO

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

#### L120 â€” interface MappingActor

```ts
export interface MappingActor {
  id: number;
  email: string;
  role: Role;
}
```

### [src/modules/DTOs/queue/queue.dto.ts](../src/modules/DTOs/queue/queue.dto.ts)

#### L7 â€” interface FindQueueParams

```ts
export interface FindQueueParams extends QueueFilterQuery {
  /**
   * Escopo de visibilidade por usuário (issue #102). Quando definido, restringe
   * o resultado às solicitações em que o usuário é responsável — de triagem ou
   * de mapeamento. `undefined` = sem restrição (perfis Gestor/Administrador).
   */
  scopedUserId?: number;
  limit: number;
  offset: number;
}
```

### [src/modules/DTOs/reports/Dashboard.dto.ts](../src/modules/DTOs/reports/Dashboard.dto.ts)

#### L4 â€” alias DashboardSituation

```ts
export type DashboardSituation = "open" | "closed" | "overdue" | "unassigned";
```

#### L11 â€” alias DashboardPriorityFilter

```ts
export type DashboardPriorityFilter = number | "unassigned";
```

#### L13 â€” interface DashboardQuery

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

#### L22 â€” interface DashboardSummary

```ts
export interface DashboardSummary {
  total: number;
  open: number;
  closed: number;
  overdue: number;
  unassigned: number;
}
```

#### L30 â€” interface DashboardStatusMetric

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

#### L43 â€” interface DashboardPriorityMetric

```ts
export interface DashboardPriorityMetric {
  id: number | null;
  label: RequestPriority | "Não priorizada";
  count: number;
}
```

#### L49 â€” interface DashboardFilterOptions

```ts
export interface DashboardFilterOptions {
  statuses: Array<{ id: number; name: string }>;
  categories: Array<{ id: number; name: string }>;
  priorities: Array<{ id: number; label: RequestPriority }>;
}
```

#### L55 â€” interface DashboardCategoryMetric

```ts
export interface DashboardCategoryMetric {
  id: number;
  name: string;
  count: number;
}
```

#### L61 â€” interface DashboardTrendPoint

```ts
export interface DashboardTrendPoint {
  period: string;
  count: number;
}
```

#### L66 â€” interface DashboardResponse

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
  byStatus: DashboardStatusMetric[];
  byPriority: DashboardPriorityMetric[];
  byCategory: DashboardCategoryMetric[];
  openedOverTime: DashboardTrendPoint[];
}
```

### [src/modules/DTOs/reports/QueueExport.dto.ts](../src/modules/DTOs/reports/QueueExport.dto.ts)

#### L1 â€” interface QueueExportRow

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

#### L16 â€” interface QueueCsvExport

```ts
export interface QueueCsvExport {
  content: string;
  filename: string;
}
```

### [src/modules/DTOs/requests/RequestInternalDetail.dto.ts](../src/modules/DTOs/requests/RequestInternalDetail.dto.ts)

#### L27 â€” interface Assignee

```ts
export interface Assignee {
  /** `details_professional.user_id` serializado, ou `null` quando ausente. */
  id: string | null;
  name: string;
  email: string | null;
}
```

#### L34 â€” interface Prioritization

```ts
export interface Prioritization {
  score: number | null; // 10–50 (RN-007/RN-008, issue #51); null até ser avaliado
  maxScore: 50; // escala normalizada fixa — fonte: prioritization_evaluations
  label: string | null; // classificação RN-008 (ex.: "Alta"); null sem avaliação
}
```

#### L40 â€” interface Meeting

```ts
export interface Meeting {
  scheduledFor: string;
  link: string | null;
}
```

#### L45 â€” interface RequestInternalDetailDTO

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

#### L9 â€” interface CreateRequestPayload

```ts
export interface CreateRequestPayload {
  requester: RequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
  schedulePreferences?: SchedulePreferences; // até 3 horários
}
```

#### L20 â€” interface UpdateRequesterBlock

```ts
export interface UpdateRequesterBlock {
  area: string;
  department?: string;
  manager: string;
  additionalContact?: string;
}
```

#### L30 â€” interface UpdateInternalRequestPayload

```ts
export interface UpdateInternalRequestPayload {
  requester: UpdateRequesterBlock;
  demand: DemandBlock;
  operational: OperationalBlock;
  complementary?: ComplementaryBlock;
}
```

#### L37 â€” interface ListRequestsQuery

```ts
export interface ListRequestsQuery {
  email: string;
  status?: string;
  page: number;
  pageSize: number;
}
```

#### L49 â€” alias ListRequestsInput

```ts
export type ListRequestsInput = Omit<ListRequestsQuery, "email"> & { email?: string };
```

#### L56 â€” interface UpdateStatusResponse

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

#### L3 â€” interface RequestDetail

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

#### L26 â€” interface CreateRequestResponse

```ts
export interface CreateRequestResponse {
  protocol: string; // "MAAT-8K3P-9X2M" — protocolo único de rastreio,
  // não enumerável (FPE/Feistel sobre o ID interno —
  // Especificação 3.0 §5.2)
  status: RequestStatus; // "Solicitação enviada"
  createdAt: string; // ISO datetime
}
```

#### L36 â€” interface AssigneeSummary

```ts
export interface AssigneeSummary {
  id: string; // professional_id
  name: string; // users.full_name
  email: string; // users.email
  jobTitle: string | null;
  capacity: number;
}
```

#### L44 â€” interface AssignRequestResponse

```ts
export interface AssignRequestResponse {
  protocol: string;
  assignee: { id: string; name: string; email: string } | null;
  /** Status após a operação — muda para "Aguardando mapeamento" quando a RN-010 dispara. */
  status: RequestStatus;
}
```

### [src/modules/DTOs/requests/RequestTracking.dto.ts](../src/modules/DTOs/requests/RequestTracking.dto.ts)

#### L21 â€” alias TrackingMode

```ts
export type TrackingMode = "public" | "authenticated";
```

#### L23 â€” interface Meeting

```ts
export interface Meeting {
  scheduledFor: string;
  link: string | null;
}
```

#### L28 â€” interface PublicOperationalImpacts

```ts
export interface PublicOperationalImpacts {
  mainRisks: string;
  clientImpact: string;
  operationalImpact: OperationalImpact;
  perceivedCriticality: RequestPriority;
  desiredDeadline: string;
}
```

#### L36 â€” interface RequesterOperational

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

#### L48 â€” interface RequesterAttachment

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

#### L57 â€” interface PublicRequestDetails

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

#### L69 â€” interface RequesterRequestDetails

```ts
export interface RequesterRequestDetails extends Omit<PublicRequestDetails, "impacts"> {
  operational: RequesterOperational;
  complementary?: ComplementaryBlock;
  schedulePreferences: string[] | null;
  mappingDate: string | null;
  attachments: RequesterAttachment[];
}
```

#### L77 â€” alias TrackingDetailsResponse

```ts
export type TrackingDetailsResponse =
  | { mode: "public"; details: PublicRequestDetails }
  | { mode: "authenticated"; details: RequesterRequestDetails };
```

### [src/modules/DTOs/users/UpdateProfileRequest.dto.ts](../src/modules/DTOs/users/UpdateProfileRequest.dto.ts)

#### L36 â€” alias UpdateRequesterBlock

```ts
export type UpdateRequesterBlock = z.infer<typeof updateRequesterSchema>;
```

#### L55 â€” alias UpdateProfilePayload

```ts
export type UpdateProfilePayload = z.infer<typeof updateProfileSchema>;
```

### [src/modules/DTOs/users/UserProfileResponse.dto.ts](../src/modules/DTOs/users/UserProfileResponse.dto.ts)

#### L4 â€” interface UserProfileResponseDTO

```ts
export interface UserProfileResponseDTO {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  avatarUrl: string | null;
  requester: RequesterProfileBlock | null;
  professional: ProfessionalProfileBlock | null;
}
```

#### L15 â€” interface RequesterProfileBlock

```ts
export interface RequesterProfileBlock {
  area: string | null;
  department: string | null;
  manager: string | null;
  additionalContact: string | null;
}
```

#### L23 â€” interface ProfessionalProfileBlock

```ts
export interface ProfessionalProfileBlock {
  jobTitle: string | null;
  specialties: string[];
  attendedCategoryIds: number[];
  notes: string | null;
}
```

### [src/modules/DTOs/users/UserRequests.dto.ts](../src/modules/DTOs/users/UserRequests.dto.ts)

#### L3 â€” interface CreateProfessionalInput

```ts
export interface CreateProfessionalInput {
  /** Cargo do analista (vira `job_title` → `specialty` no card). */
  jobTitle: string;
  /** Especialidades (vira `specialties`, texto separado por vírgula). */
  specialties: string[];
  /** Ids das categorias atendidas (vira `attended_category_ids`). */
  attendedCategoryIds: number[];
  notes?: string;
}
```

#### L13 â€” interface RequesterInput

```ts
export interface RequesterInput {
  area: string;
  department?: string;
  manager: string;
  additionalContact?: string | null;
}
```

#### L20 â€” interface CreateUserRequest

```ts
export interface CreateUserRequest {
  fullName: string;
  email: string;
  /** Nome do perfil no banco (`profiles.name`), ex.: "analista". */
  role: ProfileName;
  /** Obrigatório quando `role = "analista"`; proibido para os demais perfis. */
  professional?: CreateProfessionalInput;
  requester: RequesterInput;
}
```

#### L30 â€” interface UpdateUserRequest

```ts
export interface UpdateUserRequest {
  fullName?: string;
  email?: string;
  role?: ProfileName;
  professional?: CreateProfessionalInput;
  requester?: {
    area?: string;
    department?: string | null;
    manager?: string;
    additionalContact?: string | null;
  };
}
```

#### L43 â€” interface ListUsersQuery

```ts
export interface ListUsersQuery {
  profile?: ProfileName;
  search?: string;
  page: number;
  pageSize: number;
}
```

#### L50 â€” interface ChangeUserStatusRequest

```ts
export interface ChangeUserStatusRequest {
  isActive: boolean;
}
```

### [src/modules/DTOs/users/UserResponse.dto.ts](../src/modules/DTOs/users/UserResponse.dto.ts)

#### L4 â€” interface UserSummary

```ts
export interface UserSummary {
  id: string;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  profile: Role;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}
```

#### L15 â€” interface AssignAnalyst

```ts
export interface AssignAnalyst {
  id: string;
  fullName: string;
  email: string;
  specialty: string;
  categories: RequestCategoryName[];
  notes: string | null;
  requestLoad: number | null;
}
```

#### L27 â€” alias Analyst

```ts
export type Analyst = AssignAnalyst;
```

#### L29 â€” interface CreateUserResponse

```ts
export interface CreateUserResponse extends Omit<UserSummary, "profile" | "avatarUrl"> {
  /** Vocabulário de exibição — capitalizado (ex.: "Analista"). */
  role: Role;
  /** Exibida uma única vez — não recuperável depois. */
  temporaryPassword: string;
}
```

#### L36 â€” interface ResetPasswordResponse

```ts
export interface ResetPasswordResponse {
  id: string;
  temporaryPassword: string;
}
```

#### L41 â€” interface ChangeUserStatusResponse

```ts
export interface ChangeUserStatusResponse {
  id: string;
  isActive: boolean;
}
```

### [src/modules/duplicates/backfillConcludedAt.repository.ts](../src/modules/duplicates/backfillConcludedAt.repository.ts)

#### L17 â€” interface CompletedRequestCandidate

```ts
export interface CompletedRequestCandidate {
  request_id: string;
  protocol: string;
}
```

#### L22 â€” interface StatusAuditEvent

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

#### L39 â€” interface BackfillConcludedAtOptions

```ts
export interface BackfillConcludedAtOptions {
  dryRun?: boolean;
}
```

#### L43 â€” interface BackfillConcludedAtReport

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

#### L54 â€” alias BackfillBatchOutcome

```ts
type BackfillBatchOutcome = Pick<BackfillConcludedAtReport, "updated" | "withoutEvent" | "skipped">;
```

#### L56 â€” interface ResolvedCandidateConclusion

```ts
interface ResolvedCandidateConclusion {
  request_id: string;
  protocol: string;
  concludedAt: Date | null;
}
```

#### L62 â€” interface ConcludedCandidate

```ts
interface ConcludedCandidate {
  request_id: string;
  protocol: string;
  concludedAt: Date;
}
```

### [src/modules/duplicates/calibration.ts](../src/modules/duplicates/calibration.ts)

#### L20 â€” interface CalibrationObservation

```ts
export interface CalibrationObservation {
  /** Hits já ordenados do melhor para o pior (top 20 do motor). */
  readonly hits: readonly SimilarityHit[];
  /** `publicId`s que o conjunto rotulado marca como relevantes. */
  readonly relevantPublicIds: readonly string[];
}
```

#### L27 â€” interface CalibrationMetrics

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

#### L40 â€” interface CalibrationCandidate

```ts
export interface CalibrationCandidate {
  readonly config: DuplicateConfidenceConfig;
  readonly high: CalibrationMetrics;
  readonly any: CalibrationMetrics;
  readonly score: number;
}
```

#### L47 â€” interface CalibrationGrid

```ts
export interface CalibrationGrid {
  readonly floors: readonly number[];
  readonly margins: readonly number[];
}
```

#### L52 â€” interface CalibrationOptions

```ts
export interface CalibrationOptions {
  /** Versão gravada na configuração adotada, ex.: `calibrated-v1`. */
  readonly version: string;
  readonly grid?: CalibrationGrid;
}
```

#### L58 â€” interface CalibrationResult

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

#### L21 â€” interface DuplicateCompletedWindow

```ts
export interface DuplicateCompletedWindow {
  readonly months: number;
  readonly [duplicateCompletedWindowBrand]: true;
}
```

#### L48 â€” alias DuplicateCompletedWindowFallbackWarner

```ts
export type DuplicateCompletedWindowFallbackWarner = (message: string) => void;
```

### [src/modules/duplicates/concludedAtReplay.ts](../src/modules/duplicates/concludedAtReplay.ts)

#### L12 â€” interface ConcludedAtReplayEvent

```ts
export interface ConcludedAtReplayEvent {
  occurredAt: Date;
  statusId: number;
}
```

#### L17 â€” interface ConcludedAtReplayResult

```ts
export interface ConcludedAtReplayResult {
  concludedAt: Date | null;
}
```

#### L34 â€” interface AuditEventForReplay

```ts
export interface AuditEventForReplay {
  action_type: StatusAuditAction;
  new_value: string | null;
}
```

### [src/modules/duplicates/confidence.ts](../src/modules/duplicates/confidence.ts)

#### L14 â€” interface DuplicateConfidenceConfig

```ts
export interface DuplicateConfidenceConfig {
  readonly version: string;
  readonly floor: number;
  readonly margin: number;
}
```

### [src/modules/duplicates/duplicates.repository.ts](../src/modules/duplicates/duplicates.repository.ts)

#### L29 â€” interface PublicProjectionRow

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

#### L46 â€” interface ProjectionSourceRow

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

#### L69 â€” interface ExistingProjection

```ts
export interface ExistingProjection {
  public_id: string;
  publication_status: PublicationStatus;
  published_at: Date | null;
  suppressed_at: Date | null;
  version: number;
}
```

#### L379 â€” interface GetDuplicateCompletedWindowOptions

```ts
export interface GetDuplicateCompletedWindowOptions {
  trx?: Knex.Transaction;
  onFallback: DuplicateCompletedWindowFallbackWarner;
}
```

### [src/modules/duplicates/indexPoller.ts](../src/modules/duplicates/indexPoller.ts)

#### L11 â€” alias IndexPollChange

```ts
export type IndexPollChange =
  | { publicId: string; published: true; document: SimilarityDocument }
  | { publicId: string; published: false };
```

#### L15 â€” interface IndexPollerOptions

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

#### L39 â€” interface IndexPoller

```ts
export interface IndexPoller {
  runOnce: () => Promise<void>;
  start: () => void;
  stop: () => void;
}
```

### [src/modules/duplicates/miniSearchIndex.ts](../src/modules/duplicates/miniSearchIndex.ts)

#### L26 â€” interface IndexedDocument

```ts
interface IndexedDocument extends SimilarityDocument {
  id: string;
}
```

#### L47 â€” class MiniSearchIndex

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

#### L36 â€” interface ProjectionValues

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

#### L54 â€” interface ProjectionRow

```ts
export interface ProjectionRow extends ProjectionValues {
  request_id: string;
  version: number;
  updated_at: Date | Knex.Raw;
}
```

#### L61 â€” interface SuppressionSignals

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

#### L64 â€” interface CompletedProjectionText

```ts
export interface CompletedProjectionText {
  title: string;
  summary: string;
  redactionVersion: string;
}
```

#### L70 â€” interface CompletedProjectionTextInput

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

#### L11 â€” interface SimilarityIndex

```ts
export interface SimilarityIndex {
  search(query: string, limit: number): SimilarityHit[];
  upsert(document: SimilarityDocument): void;
  remove(publicId: string): void;
  rebuild(documents: readonly SimilarityDocument[]): void;
}
```

### [src/modules/duplicates/template.ts](../src/modules/duplicates/template.ts)

#### L29 â€” alias CompletedTemplateField

```ts
export type CompletedTemplateField = keyof typeof COMPLETED_TEMPLATE_COLUMNS;
```

#### L36 â€” alias CompletedTemplatePart

```ts
export type CompletedTemplatePart =
  { readonly literal: string } | { readonly field: CompletedTemplateField };
```

#### L53 â€” interface PublicRequestTemplate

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

#### L15 â€” interface RequestIdentityRow

```ts
interface RequestIdentityRow {
  request_id: string;
}
```

#### L156 â€” alias MappingHistoryBaseRow

```ts
type MappingHistoryBaseRow = Omit<MappingHistoryRow, "participants" | "mappingAssignee">;
```

### [src/modules/internalNotes/internalNotes.schema.ts](../src/modules/internalNotes/internalNotes.schema.ts)

#### L35 â€” alias TimelineCursorPayload

```ts
export type TimelineCursorPayload = z.infer<typeof cursorPayloadSchema>;
```

#### L70 â€” alias ListTimelineQuery

```ts
export type ListTimelineQuery = z.infer<typeof listTimelineQuerySchema>;
```

### [src/modules/internalNotes/internalNotes.service.ts](../src/modules/internalNotes/internalNotes.service.ts)

#### L68 â€” interface TimelineEntry

```ts
interface TimelineEntry {
  item: TimelineItem;
  timeMs: number;
  rank: number;
  id: bigint;
}
```

#### L166 â€” interface ActorSource

```ts
interface ActorSource {
  actor_user_id: number | null;
  actor_name: string | null;
  actor_profile_name: string | null;
}
```

### [src/modules/notifications/notifications.repository.ts](../src/modules/notifications/notifications.repository.ts)

#### L4 â€” interface NotificationRow

```ts
export interface NotificationRow {
  notification_id: string;
  event_type: string;
  payload: unknown;
  read_at: Date | string | null;
  created_at: Date | string;
}
```

#### L12 â€” interface NotificationCursor

```ts
export interface NotificationCursor {
  notificationId: string;
}
```

#### L115 â€” interface MarkReadRow

```ts
export interface MarkReadRow {
  notification_id: string;
  read_at: Date | string;
}
```

### [src/modules/notifications/notifications.schema.ts](../src/modules/notifications/notifications.schema.ts)

#### L12 â€” alias NotificationCursorPayload

```ts
export type NotificationCursorPayload = z.infer<typeof notificationCursorPayloadSchema>;
```

#### L65 â€” alias ListNotificationsQuery

```ts
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;
```

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

#### L11 â€” interface RequestRef

```ts
export interface RequestRef {
  request_id: string;
  protocol: string;
  status: string;
  status_id: number;
  requester_user_id: number | null;
  requester_name: string;
  requester_email: string;
}
```

#### L242 â€” alias PendingItemInsert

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

#### L255 â€” alias RespondFacts

```ts
export type RespondFacts = {
  requestedRemaining: number;
  attachmentSatisfied: boolean;
  currentStatusName: string;
};
```

#### L261 â€” alias ReviewDecisionInput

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

#### L271 â€” alias ReviewFacts

```ts
export type ReviewFacts = { hasReopen: boolean };
```

#### L273 â€” alias SavedPendingAttachment

```ts
export type SavedPendingAttachment = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
};
```

### [src/modules/pendingItems/pendingItems.schema.ts](../src/modules/pendingItems/pendingItems.schema.ts)

#### L61 â€” alias CreatePendingItemsInput

```ts
export type CreatePendingItemsInput = z.infer<typeof createPendingItemsSchema>;
```

#### L62 â€” alias VerifyInput

```ts
export type VerifyInput = z.infer<typeof verifySchema>;
```

#### L63 â€” alias ReviewInput

```ts
export type ReviewInput = z.infer<typeof reviewSchema>;
```

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

#### L187 â€” alias PendingCaller

```ts
export type PendingCaller = {
  user?: AuthenticatedUser;
  requesterIdentity?: { name: string; email: string } | null;
};
```

### [src/modules/portalConfig/portalConfig.mappers.ts](../src/modules/portalConfig/portalConfig.mappers.ts)

#### L29 â€” alias Palette

```ts
type Palette = "light" | "dark";
```

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

#### L68 â€” interface CriteriaRow

```ts
interface CriteriaRow {
  criterion_id: string;
  weight: number;
}
```

### [src/modules/prioritization/prioritization.service.ts](../src/modules/prioritization/prioritization.service.ts)

#### L33 â€” interface Actor

```ts
interface Actor {
  id: number;
  role: string;
}
```

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

#### L17 â€” interface MappingRow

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

#### L41 â€” interface MappingParticipantRow

```ts
export interface MappingParticipantRow {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L48 â€” interface MappingRequestContext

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
  /** Motor de Status v4 (issue #124): flags do status vigente. */
  status_id: number | null;
  is_terminal: boolean;
  is_restricted: boolean;
}
```

#### L64 â€” interface MappingAssigneeCandidate

```ts
export interface MappingAssigneeCandidate {
  id: string;
  userId: number;
  name: string;
  email: string;
  jobTitle: string | null;
  professional_status: "active" | "inactive";
  user_is_active: boolean;
  profile_name: string;
}
```

#### L119 â€” interface MappingTargetRow

```ts
export interface MappingTargetRow {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

### [src/modules/queue/mapping.schemas.ts](../src/modules/queue/mapping.schemas.ts)

#### L123 â€” alias MappingPayload

```ts
export type MappingPayload = z.infer<typeof mappingPayloadSchema>;
```

### [src/modules/queue/queue.filters.ts](../src/modules/queue/queue.filters.ts)

#### L4 â€” interface QueueRepositoryFilters

```ts
export interface QueueRepositoryFilters extends QueueFilterQuery {
  scopedUserId?: number;
}
```

### [src/modules/reports/reports.repository.ts](../src/modules/reports/reports.repository.ts)

#### L14 â€” interface DashboardSummaryRow

```ts
interface DashboardSummaryRow {
  total: number | string;
  open: number | string;
  closed: number | string;
  overdue: number | string;
  unassigned: number | string;
}
```

#### L22 â€” interface DashboardStatusRow

```ts
interface DashboardStatusRow {
  id: number | string;
  name: string;
  count: number | string;
  tone: string;
  closesRequest: boolean;
}
```

#### L30 â€” interface DashboardPriorityRow

```ts
interface DashboardPriorityRow {
  id: number | string | null;
  label: string;
  count: number | string;
}
```

#### L36 â€” interface DashboardCategoryRow

```ts
interface DashboardCategoryRow {
  id: number | string;
  name: string;
  count: number | string;
}
```

#### L42 â€” interface DashboardTrendRow

```ts
interface DashboardTrendRow {
  period: string;
  count: number | string;
}
```

#### L47 â€” interface DashboardStatusOptionRow

```ts
interface DashboardStatusOptionRow {
  id: number | string;
  name: string;
}
```

#### L52 â€” interface DashboardCategoryOptionRow

```ts
interface DashboardCategoryOptionRow {
  id: number | string;
  name: string;
}
```

#### L57 â€” interface DashboardPriorityOptionRow

```ts
interface DashboardPriorityOptionRow {
  id: number | string;
  label: string;
}
```

#### L62 â€” interface DashboardFilterOptionRows

```ts
export interface DashboardFilterOptionRows {
  statuses: DashboardStatusOptionRow[];
  categories: DashboardCategoryOptionRow[];
  priorities: DashboardPriorityOptionRow[];
}
```

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

#### L42 â€” interface YesNoDetailColumns

```ts
interface YesNoDetailColumns {
  flag: boolean | null;
  detail: string | null;
}
```

#### L157 â€” interface RequestInsertReturning

```ts
interface RequestInsertReturning {
  request_id: string;
  protocol: string;
  created_at: Date;
}
```

#### L349 â€” interface RequestSummaryRow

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

#### L429 â€” interface RequestWithOwner

```ts
export interface RequestWithOwner {
  detail: RequestDetail;
  requesterEmail: string;
}
```

#### L501 â€” interface RequestAttachmentRow

```ts
export interface RequestAttachmentRow {
  attachment_id: string;
  file_name: string;
  content_type: string;
  size_bytes: string; // bigint do pg
}
```

#### L509 â€” interface SchedulePreferenceRow

```ts
export interface SchedulePreferenceRow {
  scheduled_for: Date | string;
}
```

#### L827 â€” interface RequestStatusContext

```ts
export interface RequestStatusContext {
  request_id: string;
  protocol: string;
  title: string;
  requester_user_id: number | null;
  current_status_id: number | null;
  current_status_name: string | null;
  current_is_terminal: boolean;
  current_is_restricted: boolean;
  /** `details_professional.user_id` do responsável pela triagem. */
  assignee_user_id: number | null;
  /** `details_professional.user_id` do designado do mapeamento. */
  mapping_assignee_user_id: number | null;
}
```

#### L843 â€” interface RequestStatusTarget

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

#### L150 â€” alias UpdateRequestPayload

```ts
export type UpdateRequestPayload = z.infer<typeof updateRequestPayloadSchema>;
```

#### L181 â€” alias AssignRequestPayload

```ts
export type AssignRequestPayload = z.infer<typeof assignRequestSchema>;
```

#### L205 â€” alias AssignAnalystPayload

```ts
export type AssignAnalystPayload = z.infer<typeof assignAnalystSchema>;
```

#### L225 â€” alias UpdateStatusPayload

```ts
export type UpdateStatusPayload = z.infer<typeof updateStatusSchema>;
```

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

#### L67 â€” interface AuthenticatedIdentity

```ts
interface AuthenticatedIdentity {
  fullName: string;
  email: string;
}
```

#### L422 â€” interface TrackingCaller

```ts
export interface TrackingCaller {
  user?: AuthenticatedUser;
  requesterIdentity?: { name: string; email: string } | null;
}
```

#### L589 â€” interface TrackingAccess

```ts
interface TrackingAccess {
  mode: TrackingMode;
  row: InternalRequestRow;
}
```

### [src/modules/requests/statusTransition.ts](../src/modules/requests/statusTransition.ts)

#### L6 â€” interface StatusTransitionTarget

```ts
export interface StatusTransitionTarget {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

#### L12 â€” interface StatusTransitionInput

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

#### L9 â€” interface StatusRow

```ts
interface StatusRow {
  status_id: number;
  name: string;
  isPublic: boolean;
}
```

#### L15 â€” interface CategoryRow

```ts
interface CategoryRow {
  category_id: number;
  name: string;
}
```

#### L20 â€” interface RequestContextRow

```ts
interface RequestContextRow {
  request_id: string;
  protocol: string;
  professional_id: string | null;
  assignee_user_id: number | null;
  status_id: number;
  status_name: string | null;
  status_is_restricted: boolean;
  status_is_terminal: boolean;
  category_name: string | null;
}
```

#### L52 â€” interface TriageRow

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

#### L222 â€” interface TriageAuditContext

```ts
export interface TriageAuditContext {
  actorId: number;
  previousStatus: string | null;
  previousCategory: string | null;
  nextStatus: string;
  justification: string;
  ipAddress?: string;
  changeOrigin: "admin" | "internal";
}
```

### [src/modules/requests/triage/triage.schema.ts](../src/modules/requests/triage/triage.schema.ts)

#### L3 â€” interface TriageAssignee

```ts
export interface TriageAssignee {
  id: string | null;
  name: string | null;
  email: string | null;
}
```

#### L9 â€” interface TriageAssessment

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

#### L26 â€” alias CreateTriagePayload

```ts
export type CreateTriagePayload = Omit<
  TriageAssessment,
  "id" | "assignee" | "lastTechnicalMessage"
> & {
  lastTechnicalMessage?: string | null;
};
```

### [src/modules/requests/triage/triage.service.ts](../src/modules/requests/triage/triage.service.ts)

#### L9 â€” interface Actor

```ts
interface Actor {
  id: number;
  email: string;
  name: string;
  role: string;
}
```

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

#### L15 â€” interface UserSummaryRow

```ts
interface UserSummaryRow {
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  profile_name: string;
  is_active: boolean;
  must_change_password: boolean;
  created_at: Date;
}
```

#### L180 â€” interface UserProfileRow

```ts
export interface UserProfileRow {
  user_id: number;
  full_name: string;
  email: string;
  avatar_url: string | null;
  profile_name: string;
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

#### L485 â€” interface AnalystRow

```ts
interface AnalystRow {
  user_id: number;
  full_name: string;
  email: string;
  job_title: string | null;
  attended_category_ids: string | null;
  notes: string | null;
  professional_id: string | null;
}
```

### [src/shared/audit/auditCatalog.ts](../src/shared/audit/auditCatalog.ts)

#### L60 â€” alias AuditEntityType

```ts
export type AuditEntityType = keyof typeof auditCatalog;
```

#### L68 â€” alias ChangeOrigin

```ts
export type ChangeOrigin =
  "user" | "admin" | "system" | "requester" | "manual" | "internal" | "self";
```

#### L72 â€” alias AuditActionOf

```ts
export type AuditActionOf<E extends AuditEntityType> = (typeof auditCatalog)[E]["actions"][number];
```

#### L75 â€” alias ComposedAuditAction

```ts
export type ComposedAuditAction<E extends AuditEntityType> = `${E}.${AuditActionOf<E>}`;
```

### [src/shared/audit/auditLogger.ts](../src/shared/audit/auditLogger.ts)

#### L12 â€” interface AuditEntryBase

```ts
export interface AuditEntryBase {
  /** Identificador da entidade afetada. */
  entityId: string;
  /** Ator (quem executou). Nulo para aÃ§Ãµes de sistema. */
  userId: number | null;
  /** Valor anterior (texto livre), ex.: is_active antes. */
  previousValue?: string | null;
  newValue?: string | null;
  /** Justificativa interna da transiÃ§Ã£o (nunca o retorno pÃºblico). */
  note?: string | null;
  /** Snapshot do retorno pÃºblico submetido na transiÃ§Ã£o (sÃ³ status pÃºblico). */
  lastTechnicalMessage?: string | null;
  ipAddress?: string | null;
  /** Origem da alteração — restrita aos valores gravados pelo sistema. */
  changeOrigin?: ChangeOrigin | null;
}
```

#### L33 â€” alias AuditEntry

```ts
export type AuditEntry<
  E extends AuditEntityType = AuditEntityType,
  A extends ComposedAuditAction<E> = ComposedAuditAction<E>,
> = AuditEntryBase & { entityType: E; actionType: A };
```

### [src/shared/audit/statusAuditActions.ts](../src/shared/audit/statusAuditActions.ts)

#### L13 â€” alias StatusAuditAction

```ts
export type StatusAuditAction = (typeof STATUS_AUDIT_ACTIONS)[number];
```

### [src/shared/catalog/fieldCatalog.ts](../src/shared/catalog/fieldCatalog.ts)

#### L42 â€” alias FieldKey

```ts
export type FieldKey = (typeof FIELD_KEYS)[number];
```

### [src/shared/errors/AppError.ts](../src/shared/errors/AppError.ts)

#### L1 â€” class AppError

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

#### L10 â€” class ValidationError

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

### [src/shared/middleware/rateLimit.ts](../src/shared/middleware/rateLimit.ts)

#### L1 â€” alias RateLimitOptions

```ts
type RateLimitOptions = {
  windowMs: number;
  limit: number;
  keyGenerator?: (key: string) => string;
};
```

### [src/shared/notifications/emitNotification.ts](../src/shared/notifications/emitNotification.ts)

#### L9 â€” interface CommittedNotification

```ts
export interface CommittedNotification {
  notificationId: string;
  recipientUserId: number;
}
```

### [src/shared/notifications/inAppNotificationChannel.ts](../src/shared/notifications/inAppNotificationChannel.ts)

#### L8 â€” interface InsertedNotificationRow

```ts
interface InsertedNotificationRow {
  notification_id: string;
  recipient_user_id: number;
}
```

### [src/shared/notifications/notificationChannel.ts](../src/shared/notifications/notificationChannel.ts)

#### L4 â€” interface NotificationToDeliver

```ts
export interface NotificationToDeliver {
  recipientUserId: number;
  eventType: NotificationEventType;
  requestId: string;
  payload: NotificationPayload;
  dedupKey: string;
}
```

#### L12 â€” interface NotificationDelivery

```ts
export interface NotificationDelivery {
  notificationId: string;
  recipientUserId: number;
}
```

#### L23 â€” interface NotificationChannel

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

#### L6 â€” interface NotificationCommittedPayload

```ts
export interface NotificationCommittedPayload {
  userId: number;
  notificationIds: string[];
}
```

### [src/shared/notifications/notificationEvents.ts](../src/shared/notifications/notificationEvents.ts)

#### L22 â€” alias StatusChangedNotificationPayload

```ts
export type StatusChangedNotificationPayload = z.infer<typeof statusChangedPayloadSchema>;
```

#### L23 â€” alias NotificationPayload

```ts
export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;
```

#### L42 â€” alias StatusChangedNotificationEvent

```ts
export type StatusChangedNotificationEvent = z.infer<typeof statusChangedEventSchema>;
```

#### L43 â€” alias NotificationEvent

```ts
export type NotificationEvent = z.infer<typeof notificationEventSchema>;
```

#### L44 â€” alias NotificationEventType

```ts
export type NotificationEventType = NotificationEvent["type"];
```

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

#### L6 â€” interface SavedAttachment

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

#### L2 â€” alias DuplicateConfidence

```ts
export type DuplicateConfidence = "high" | "medium" | "none";
```

#### L5 â€” alias PublicationStatus

```ts
export type PublicationStatus = "published" | "suppressed";
```

#### L13 â€” alias SuppressionReason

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

#### L28 â€” interface DuplicateAlertItem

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

#### L38 â€” interface DuplicateCheckResponse

```ts
export interface DuplicateCheckResponse {
  confidence: DuplicateConfidence;
  items: DuplicateAlertItem[];
}
```

#### L44 â€” interface SimilarityDocument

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

#### L54 â€” interface SimilarityHit

```ts
export interface SimilarityHit extends SimilarityDocument {
  score: number;
}
```

### [src/shared/types/internalNotes.ts](../src/shared/types/internalNotes.ts)

#### L4 â€” alias InternalRole

```ts
export type InternalRole = Exclude<Role, "Solicitante">;
```

#### L6 â€” interface InternalNoteRow

```ts
export interface InternalNoteRow {
  internal_note_id: string;
  request_id: string;
  author_user_id: number;
  author_role_at_creation: InternalRole;
  content: string;
  created_at: Date;
  author_name: string;
}
```

#### L16 â€” interface InternalNoteReadStateRow

```ts
export interface InternalNoteReadStateRow {
  request_id: string;
  user_id: number;
  last_read_note_id: string;
  read_at: Date;
}
```

#### L23 â€” alias TimelineEventAction

```ts
export type TimelineEventAction =
  | "request.assign"
  | "request.reassign"
  | "request.unassign"
  | "request.status_change"
  | "mapping.assign";
```

#### L37 â€” alias AuditTimelineAction

```ts
export type AuditTimelineAction = TimelineEventAction | "request.override_status_admin";
```

#### L43 â€” alias TimelineChangeOrigin

```ts
export type TimelineChangeOrigin = Extract<ChangeOrigin, "admin" | "system" | "internal"> | null;
```

#### L45 â€” interface TimelineCursor

```ts
export interface TimelineCursor {
  t: Date;
  type: "note" | "event";
  id: string;
}
```

#### L51 â€” interface TimelineEventRow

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
  actor_profile_name: string | null;
}
```

#### L68 â€” interface TriageHistoryRow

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

#### L89 â€” interface MappingHistoryParticipant

```ts
export interface MappingHistoryParticipant {
  userId: number | null;
  name: string;
  email: string;
}
```

#### L96 â€” interface MappingHistoryAssignee

```ts
export interface MappingHistoryAssignee {
  id: string;
  userId: number;
  name: string;
  email: string;
  jobTitle: string | null;
}
```

#### L105 â€” interface MappingHistoryRow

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

#### L1 â€” interface PaginatedResponse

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

#### L8 â€” alias PendencyStatus

```ts
export type PendencyStatus = "requested" | "responded" | "validated";
```

#### L10 â€” alias PendingItemType

```ts
export type PendingItemType = "field_edit" | "observation";
```

#### L12 â€” alias PendingFieldValue

```ts
export type PendingFieldValue = string | number | boolean | null;
```

#### L14 â€” interface PendingFieldRef

```ts
export interface PendingFieldRef {
  fieldKey: string;
  /** Rótulo do catálogo (`fieldCatalog`) — ex.: "Nome completo". */
  fieldLabel: string;
  currentValue: PendingFieldValue;
}
```

#### L21 â€” interface InternalAttachment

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

#### L30 â€” interface UnreadState

```ts
export interface UnreadState {
  count: number;
  hasUnread: boolean;
  lastUnreadAt: string | null;
}
```

#### L36 â€” interface CorrectionAlert

```ts
export interface CorrectionAlert {
  count: number;
  batchId: string;
}
```

#### L41 â€” interface PendingSummary

```ts
export interface PendingSummary {
  total: number;
  requested: number;
  responded: number;
  validated: number;
}
```

### [src/shared/types/portalConfig.ts](../src/shared/types/portalConfig.ts)

#### L15 â€” alias SolicitationMode

```ts
export type SolicitationMode = "PUBLIC" | "AUTHENTICATED";
```

#### L20 â€” interface PortalAssets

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

#### L45 â€” alias AssetKey

```ts
export type AssetKey = (typeof ASSET_KEYS)[number];
```

#### L49 â€” alias PortalAssetsPatch

```ts
export type PortalAssetsPatch = Partial<Record<AssetKey, string>> & {
  logoUsePrimaryColor?: boolean;
};
```

#### L74 â€” alias ThemeTokenKey

```ts
export type ThemeTokenKey = (typeof THEME_TOKEN_KEYS)[number];
```

#### L78 â€” interface StatusToneTokens

```ts
export interface StatusToneTokens {
  color: string;
  background: string;
  backgroundLocked: boolean;
}
```

#### L85 â€” interface ThemeGradient

```ts
export interface ThemeGradient {
  from: string; // hex #RRGGBB / #RRGGBBAA
  to: string; // hex #RRGGBB / #RRGGBBAA
  angle?: number; // graus 0..360 (default 143 quando ausente)
}
```

#### L94 â€” interface ThemeTokens

```ts
export interface ThemeTokens extends Record<ThemeTokenKey, string> {
  gradient: ThemeGradient;
  statuses: Record<StatusTone, StatusToneTokens>;
}
```

#### L100 â€” interface PortalTheme

```ts
export interface PortalTheme {
  light: ThemeTokens;
  dark: ThemeTokens;
}
```

#### L108 â€” interface PortalCategory

```ts
export interface PortalCategory {
  id: number;
  name: string;
  description: string;
  isActive: boolean;
  isPubliclyListable: boolean;
}
```

#### L124 â€” alias StatusMode

```ts
export type StatusMode = (typeof STATUS_MODES)[number];
```

#### L140 â€” interface PortalStatus

```ts
export interface PortalStatus {
  id: number;
  name: string;
  isCore: boolean;
  isPublic: boolean;
  isTerminal: boolean;
  triageMode: StatusMode;
  mappingMode: StatusMode;
  isRestricted: boolean;
  tone: StatusTone;
  isActive: boolean;
  isDuplicateCorpusEligible: boolean;
}
```

#### L168 â€” alias PrioritizationCriterion

```ts
export type PrioritizationCriterion = (typeof PRIORITIZATION_CRITERIA)[number];
```

#### L173 â€” alias PrioritizationWeights

```ts
export type PrioritizationWeights = Record<PrioritizationCriterion, number>;
```

#### L176 â€” interface PortalConfig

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

#### L187 â€” alias AccessSection

```ts
export type AccessSection = Pick<PortalConfig, "solicitationMode">;
```

#### L188 â€” alias IdentitySection

```ts
export type IdentitySection = Pick<PortalConfig, "platformName" | "protocolMask">;
```

#### L189 â€” alias ThemeSection

```ts
export type ThemeSection = Pick<PortalConfig, "theme">;
```

#### L190 â€” alias AssetsSection

```ts
export type AssetsSection = Pick<PortalConfig, "assets">;
```

#### L191 â€” alias CategoriesSection

```ts
export type CategoriesSection = Pick<PortalConfig, "categories">;
```

#### L192 â€” alias StatusesSection

```ts
export type StatusesSection = Pick<PortalConfig, "statuses">;
```

#### L193 â€” alias PrioritizationWeightsSection

```ts
export type PrioritizationWeightsSection = Pick<PortalConfig, "prioritizationWeights">;
```

#### L200 â€” interface DuplicateDetectionSettings

```ts
export interface DuplicateDetectionSettings {
  enabled: boolean;
  completedWindowMonths: number;
}
```

#### L206 â€” interface CategoryRow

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

#### L216 â€” interface StatusRow

```ts
export interface StatusRow {
  status_id: number;
  name: string;
  is_public: boolean;
  is_core: boolean;
  is_restricted: boolean;
  is_terminal: boolean;
  triage_mode: StatusMode;
  mapping_mode: StatusMode;
  tone: StatusTone;
  order_number: number;
  is_active: boolean;
  is_duplicate_corpus_eligible: boolean;
}
```

### [src/shared/types/prioritization.ts](../src/shared/types/prioritization.ts)

#### L2 â€” interface CriterionRow

```ts
export interface CriterionRow {
  criterion_id: string;
  name: string;
  weight: number;
  active: boolean;
  display_order: number;
}
```

#### L17 â€” alias Classification

```ts
export type Classification = RequestPriority;
```

#### L20 â€” interface PriorityRangeRow

```ts
export interface PriorityRangeRow {
  priority_id: number;
  level: Classification;
  min_score: number;
  max_score: number;
}
```

#### L28 â€” interface EvaluationRow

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

### [src/shared/types/queue.types.ts](../src/shared/types/queue.types.ts)

#### L4 â€” interface RequestSummary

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

#### L14 â€” interface QueueMetricsResponse

```ts
export interface QueueMetricsResponse {
  totalRequests: number;
  unassignedRequests: number;
  inProgressRequests: number;
  overdueRequests: number;
}
```

#### L21 â€” alias QueuePriorityFilter

```ts
export type QueuePriorityFilter = RequestPriority | "nenhum";
```

#### L24 â€” interface QueueFilterQuery

```ts
export interface QueueFilterQuery {
  search?: string;
  status?: RequestStatus;
  priority?: QueuePriorityFilter;
  assigneeId?: string | "unassigned";
  unassigned?: boolean;
}
```

#### L33 â€” interface QueueQuery

```ts
export interface QueueQuery extends QueueFilterQuery {
  page: number;
  pageSize: number;
}
```

#### L38 â€” interface QueueAssignee

```ts
export interface QueueAssignee {
  id: string;
  name: string;
}
```

#### L43 â€” interface QueueItem

```ts
export interface QueueItem extends RequestSummary {
  requesterEmail: string;
  assigneeId: string | null;
}
```

#### L48 â€” interface QueueResponse

```ts
export interface QueueResponse extends PaginatedResponse<QueueItem> {
  assignees: QueueAssignee[];
}
```

### [src/shared/types/requests.ts](../src/shared/types/requests.ts)

#### L7 â€” alias RequestStatus

```ts
export type RequestStatus = string;
```

#### L12 â€” alias RequestPriority

```ts
export type RequestPriority = (typeof REQUEST_PRIORITIES)[number];
```

#### L23 â€” alias TriageResult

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

#### L32 â€” alias OperationalImpact

```ts
export type OperationalImpact = "Baixo" | "Médio" | "Alto" | "Crítico";
```

#### L34 â€” alias YesNoDetail

```ts
export type YesNoDetail = false | string;
```

#### L46 â€” alias RequestCategoryName

```ts
export type RequestCategoryName = string;
```

#### L48 â€” interface AttachmentMetadata

```ts
export interface AttachmentMetadata {
  fileName: string; // nome original do arquivo — máx. 255
  mimeType: string; // PDF, DOCX, XLSX, PNG ou JPG
  sizeBytes: number; // máximo 10 * 1024 * 1024 (10MB)
}
```

#### L54 â€” interface RequesterBlock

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

#### L65 â€” interface DemandBlock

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

#### L78 â€” interface OperationalBlock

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

#### L96 â€” interface ComplementaryBlock

```ts
export interface ComplementaryBlock {
  hasProcessDocumentation?: YesNoDetail; // existência de documentação do processo (+ links)
  hasSimilarSolution?: YesNoDetail; // existência de solução semelhante
  dependsOnOtherAreas?: YesNoDetail; // dependência de outras áreas (+ quais)
  handlesRestrictedInfo?: YesNoDetail; // tratamento de informações restritas (LGPD/sigilo)
  additionalNotes?: string; // observações adicionais, máx. 2.000
}
```

#### L104 â€” alias SchedulePreferences

```ts
export type SchedulePreferences = string[];
```

#### L106 â€” interface RequesterTable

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

#### L118 â€” interface AssignmentContextRow

```ts
export interface AssignmentContextRow {
  request_id: string;
  protocol: string;
  professional_id: string | null;
  mapping_professional_id: string | null;
  status: RequestStatus;
  screening_result: string | null;
  /** `details_professional.user_id` do responsável da triagem (issue #124). */
  assignee_user_id: number | null;
  /** `details_professional.user_id` do designado do mapeamento (issue #124). */
  mapping_assignee_user_id: number | null;
}
```

#### L131 â€” interface AssignmentCandidateRow

```ts
export interface AssignmentCandidateRow {
  id: string;
  professional_id: string;
  user_id: number;
  name: string;
  email: string;
  professional_status: "active" | "inactive";
  user_is_active: boolean;
  profile_name: string;
}
```

#### L152 â€” interface InternalRequestRow

```ts
export interface InternalRequestRow {
  // requests
  request_id: string; // bigint serializado pelo pg
  requester_id: string; // uuid
  professional_id: string | null;
  requester_user_id: number | null;
  protocol: string;
  title: string;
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

### [src/shared/types/role.ts](../src/shared/types/role.ts)

#### L3 â€” alias Role

```ts
export type Role = (typeof ROLES)[number];
```

#### L14 â€” alias ProfileName

```ts
export type ProfileName = string;
```

### [src/shared/types/status.ts](../src/shared/types/status.ts)

#### L20 â€” alias StatusId

```ts
export type StatusId = (typeof STATUS_IDS)[keyof typeof STATUS_IDS];
```

### [src/shared/types/systemSettings.ts](../src/shared/types/systemSettings.ts)

#### L4 â€” alias PortalSolicitationMode

```ts
export type PortalSolicitationMode = SolicitationMode;
```

#### L20 â€” interface SystemSettingsRow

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
  updated_by: number | null;
  created_at: Date;
  updated_at: Date | null;
}
```

### [src/shared/types/systemTheme.ts](../src/shared/types/systemTheme.ts)

#### L3 â€” alias StatusTone

```ts
export type StatusTone = (typeof STATUS_TONES)[number];
```

#### L21 â€” alias ThemeTokenKey

```ts
export type ThemeTokenKey = (typeof THEME_TOKEN_KEYS)[number];
```

#### L24 â€” alias ThemePalette

```ts
export type ThemePalette = "light" | "dark";
```

#### L36 â€” interface SystemThemeRow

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

#### L3 â€” interface User

```ts
export interface User {
  id: string;
  email: string;
  name: string;
  password: string;
  role: Role;
}
```

#### L11 â€” alias AuthenticatedUser

```ts
export type AuthenticatedUser = Omit<User, "password">;
```

#### L12 â€” alias UserRequestDTO

```ts
export type UserRequestDTO = Omit<User, "id">;
```

#### L15 â€” interface UserRow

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

#### L30 â€” interface AuthUserRow

```ts
export interface AuthUserRow extends UserRow {
  profile_name: string;
  profile_is_active: boolean;
}
```

#### L36 â€” interface UserMetricsResponse

```ts
export interface UserMetricsResponse {
  total: number;
  active: number;
  pending: number;
  admins: number;
}
```

### [src/shared/utils/describeFailure.ts](../src/shared/utils/describeFailure.ts)

#### L31 â€” interface FailureDetails

```ts
interface FailureDetails {
  name: string;
  code?: string;
  message: string;
}
```

### [src/shared/utils/jwtUtil.ts](../src/shared/utils/jwtUtil.ts)

#### L9 â€” alias TokenScope

```ts
export type TokenScope = "session" | "change_password";
```

#### L11 â€” interface TokenPayload

```ts
export interface TokenPayload {
  id: string;
  name: string;
  email: string;
  role: Role;
  /** Época (ms) de `users.password_changed_at` no momento da emissão — usado
   *  para revogar tokens emitidos antes de uma troca/redefinição de senha. */
  password_changed_at: number;
  scope?: TokenScope;
}
```

### [src/shared/validation/zodErrors.ts](../src/shared/validation/zodErrors.ts)

#### L23 â€” interface GroupedIssues

```ts
interface GroupedIssues {
  missing: ZodError["issues"][number][];
  invalid: ZodError["issues"][number][];
}
```

## 2. DeclaraÃ§Ãµes sem anotaÃ§Ã£o explÃ­cita

### [src/app.ts](../src/app.ts)

- L10 â€” variÃ¡vel: `app`

### [src/configs.ts](../src/configs.ts)

- L1 â€” variÃ¡vel: `NODE_ENV`
- L4 â€” variÃ¡vel: `key`
- L14 â€” variÃ¡vel: `Config`
- L19 â€” parÃ¢metro: `s`
- L19 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L30 â€” variÃ¡vel: `num`
- L31 â€” variÃ¡vel: `unit`

### [src/database/conection.ts](../src/database/conection.ts)

- L10 â€” variÃ¡vel: `db`

### [src/docs/components/parameters.ts](../src/docs/components/parameters.ts)

- L1 â€” variÃ¡vel: `protocolParam`
- L9 â€” variÃ¡vel: `requesterIdentityHeaderParam`

### [src/docs/components/responses.ts](../src/docs/components/responses.ts)

- L1 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L1 â€” variÃ¡vel: `json`
- L5 â€” parÃ¢metro: `schema`
- L5 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L5 â€” variÃ¡vel: `error`

### [src/docs/components/security.ts](../src/docs/components/security.ts)

- L1 â€” variÃ¡vel: `securitySchemes`

### [src/docs/openapi.ts](../src/docs/openapi.ts)

- L1 â€” variÃ¡vel: `openapiBase`

### [src/docs/paths/index.ts](../src/docs/paths/index.ts)

- L13 â€” variÃ¡vel: `paths`

### [src/docs/paths/pendingItems.ts](../src/docs/paths/pendingItems.ts)

- L4 â€” variÃ¡vel: `dualAuth`
- L6 â€” variÃ¡vel: `pendingItemParam`

### [src/docs/paths/users.ts](../src/docs/paths/users.ts)

- L3 â€” variÃ¡vel: `idParam`

### [src/docs/schemas/auditHistory.ts](../src/docs/schemas/auditHistory.ts)

- L1 â€” variÃ¡vel: `AuditActor`
- L11 â€” variÃ¡vel: `AuditHistorySummary`
- L29 â€” variÃ¡vel: `AuditHistoryListResponse`
- L40 â€” variÃ¡vel: `AuditHistoryDetail`

### [src/docs/schemas/auth.ts](../src/docs/schemas/auth.ts)

- L1 â€” variÃ¡vel: `AuthenticatedUser`
- L18 â€” variÃ¡vel: `LoginRequest`
- L28 â€” variÃ¡vel: `LoginResponse`
- L32 â€” variÃ¡vel: `LogoutResponse`
- L40 â€” variÃ¡vel: `ChangePasswordRequest`
- L51 â€” variÃ¡vel: `ChangePasswordResponse`

### [src/docs/schemas/common.ts](../src/docs/schemas/common.ts)

- L1 â€” variÃ¡vel: `ErrorResponse`
- L22 â€” variÃ¡vel: `ValidationErrorResponse`

### [src/docs/schemas/duplicates.ts](../src/docs/schemas/duplicates.ts)

- L12 â€” variÃ¡vel: `DuplicateCheckDemand`
- L17 â€” variÃ¡vel: `DuplicateCheckRequest`
- L26 â€” variÃ¡vel: `DuplicateAlertItem`
- L65 â€” variÃ¡vel: `DuplicateCheckResponse`
- L85 â€” variÃ¡vel: `DuplicateDetectionPatchBody`

### [src/docs/schemas/index.ts](../src/docs/schemas/index.ts)

- L176 â€” variÃ¡vel: `schemas`

### [src/docs/schemas/internalNotes.ts](../src/docs/schemas/internalNotes.ts)

- L1 â€” variÃ¡vel: `TimelineActor`
- L11 â€” variÃ¡vel: `TimelineNote`
- L23 â€” variÃ¡vel: `TimelineEvent`
- L73 â€” variÃ¡vel: `TimelineItem`
- L81 â€” variÃ¡vel: `TriageHistoryEntry`
- L90 â€” variÃ¡vel: `MappingHistoryEntry`
- L99 â€” variÃ¡vel: `InternalNotesResponse`
- L130 â€” variÃ¡vel: `CreateInternalNoteRequest`
- L138 â€” variÃ¡vel: `MarkInternalNotesReadRequest`

### [src/docs/schemas/notifications.ts](../src/docs/schemas/notifications.ts)

- L1 â€” variÃ¡vel: `NotificationPayload`
- L15 â€” variÃ¡vel: `NotificationItem`
- L36 â€” variÃ¡vel: `NotificationListResponse`
- L53 â€” variÃ¡vel: `NotificationUnreadCountResponse`
- L61 â€” variÃ¡vel: `NotificationMarkReadResponse`
- L74 â€” variÃ¡vel: `NotificationMarkAllReadResponse`

### [src/docs/schemas/pendingItems.ts](../src/docs/schemas/pendingItems.ts)

- L1 â€” variÃ¡vel: `PendingFieldRef`
- L19 â€” variÃ¡vel: `PendingAttachment`
- L31 â€” variÃ¡vel: `PendingItem`
- L90 â€” variÃ¡vel: `ListPendingItemsResponse`
- L103 â€” variÃ¡vel: `CreatePendingItemsBody`
- L133 â€” variÃ¡vel: `CreatePendingItemsResponse`
- L143 â€” variÃ¡vel: `ReviewPendingItemsBody`
- L169 â€” variÃ¡vel: `ReviewDecisionValidate`
- L179 â€” variÃ¡vel: `ReviewDecisionReopen`
- L189 â€” variÃ¡vel: `ReviewPendingItemsResponse`
- L198 â€” variÃ¡vel: `RespondPendingItemBody`
- L221 â€” variÃ¡vel: `PublicVerifyBody`
- L235 â€” variÃ¡vel: `PublicVerifyResponse`

### [src/docs/schemas/portal.ts](../src/docs/schemas/portal.ts)

- L7 â€” variÃ¡vel: `StatusMode`
- L17 â€” variÃ¡vel: `StatusToneTokens`
- L35 â€” variÃ¡vel: `ThemeGradient`
- L49 â€” variÃ¡vel: `ThemeTokens`
- L136 â€” variÃ¡vel: `PortalTheme`
- L149 â€” variÃ¡vel: `PortalAssets`
- L179 â€” variÃ¡vel: `PortalCategory`
- L195 â€” variÃ¡vel: `PortalStatus`
- L233 â€” variÃ¡vel: `PrioritizationWeights`
- L265 â€” variÃ¡vel: `PortalConfig`
- L299 â€” variÃ¡vel: `PortalAccessPatchBody`
- L312 â€” variÃ¡vel: `PortalIdentityPatchBody`
- L326 â€” variÃ¡vel: `PortalThemePatchBody`
- L335 â€” variÃ¡vel: `PortalCategoriesPatchBody`
- L349 â€” variÃ¡vel: `PortalStatusesPatchBody`
- L363 â€” variÃ¡vel: `PortalPrioritizationWeightsPatchBody`

### [src/docs/schemas/prioritization.ts](../src/docs/schemas/prioritization.ts)

- L1 â€” variÃ¡vel: `PrioritizationCriterion`
- L11 â€” variÃ¡vel: `PrioritizationCriteriaList`
- L22 â€” variÃ¡vel: `EvaluatePrioritizationRequest`
- L39 â€” variÃ¡vel: `EvaluatePrioritizationResponse`

### [src/docs/schemas/queue.ts](../src/docs/schemas/queue.ts)

- L1 â€” variÃ¡vel: `QueueMetrics`
- L12 â€” variÃ¡vel: `QueueAssignee`
- L21 â€” variÃ¡vel: `QueueItem`
- L57 â€” variÃ¡vel: `QueueResponse`
- L74 â€” variÃ¡vel: `MappingParticipant`
- L88 â€” variÃ¡vel: `MappingParticipantInput`
- L102 â€” variÃ¡vel: `MappingAssignee`
- L118 â€” variÃ¡vel: `MappingResponse`
- L164 â€” variÃ¡vel: `MappingHistoryResponse`
- L185 â€” variÃ¡vel: `MappingPayload`

### [src/docs/schemas/reports.ts](../src/docs/schemas/reports.ts)

- L1 â€” variÃ¡vel: `DashboardSituation`
- L6 â€” variÃ¡vel: `DashboardSummary`
- L26 â€” variÃ¡vel: `DashboardStatusMetric`
- L41 â€” variÃ¡vel: `DashboardPriorityMetric`
- L54 â€” variÃ¡vel: `DashboardCategoryMetric`
- L64 â€” variÃ¡vel: `DashboardTrendPoint`
- L73 â€” variÃ¡vel: `DashboardResponse`

### [src/docs/schemas/request.ts](../src/docs/schemas/request.ts)

- L1 â€” variÃ¡vel: `dateTime`
- L2 â€” variÃ¡vel: `nullableDateTime`
- L3 â€” variÃ¡vel: `nullableString`
- L6 â€” variÃ¡vel: `RequestStatus`
- L13 â€” variÃ¡vel: `RequestPriority`
- L19 â€” variÃ¡vel: `RequestCategory`
- L31 â€” variÃ¡vel: `YesNoDetail`
- L37 â€” variÃ¡vel: `RequesterBlock`
- L60 â€” variÃ¡vel: `DemandBlock`
- L84 â€” variÃ¡vel: `OperationalBlock`
- L124 â€” variÃ¡vel: `ComplementaryBlock`
- L135 â€” variÃ¡vel: `CreateRequestPayload`
- L152 â€” variÃ¡vel: `CreateRequestResponse`
- L162 â€” variÃ¡vel: `RequestSummary`
- L189 â€” variÃ¡vel: `PaginatedRequestSummary`
- L201 â€” variÃ¡vel: `PublicMeeting`
- L210 â€” variÃ¡vel: `PublicRequestDetail`
- L261 â€” variÃ¡vel: `Assignee`
- L275 â€” variÃ¡vel: `PrioritizationBlock`
- L293 â€” variÃ¡vel: `PendingSummary`
- L304 â€” variÃ¡vel: `UnreadState`
- L314 â€” variÃ¡vel: `CorrectionAlert`
- L323 â€” variÃ¡vel: `InternalAttachment`
- L335 â€” variÃ¡vel: `InternalRequestDetail`
- L408 â€” variÃ¡vel: `UpdateRequesterBlock`
- L419 â€” variÃ¡vel: `UpdateInternalRequestPayload`
- L432 â€” variÃ¡vel: `PublicOperationalImpacts`
- L453 â€” variÃ¡vel: `RequesterOperational`
- L486 â€” variÃ¡vel: `RequesterAttachment`
- L499 â€” variÃ¡vel: `PublicRequestDetails`
- L529 â€” variÃ¡vel: `RequesterRequestDetails`
- L573 â€” variÃ¡vel: `PublicTrackingResponse`
- L582 â€” variÃ¡vel: `AuthenticatedTrackingResponse`
- L591 â€” variÃ¡vel: `TrackingResponse`
- L599 â€” variÃ¡vel: `AssigneeSummary`
- L611 â€” variÃ¡vel: `AssignRequestPayload`
- L625 â€” variÃ¡vel: `AssignRequestResponse`
- L644 â€” variÃ¡vel: `AssignAnalystPayload`
- L667 â€” variÃ¡vel: `UpdateStatusPayload`
- L695 â€” variÃ¡vel: `UpdateStatusResponse`

### [src/docs/schemas/triage.ts](../src/docs/schemas/triage.ts)

- L1 â€” variÃ¡vel: `TriageAssignee`
- L11 â€” variÃ¡vel: `TriagemResponse`
- L64 â€” variÃ¡vel: `CreateTriagePayload`

### [src/docs/schemas/user.ts](../src/docs/schemas/user.ts)

- L2 â€” variÃ¡vel: `Role`
- L9 â€” variÃ¡vel: `ProfileName`
- L17 â€” variÃ¡vel: `UserMetrics`
- L44 â€” variÃ¡vel: `UserSummary`
- L68 â€” variÃ¡vel: `UserListResponse`
- L80 â€” variÃ¡vel: `RequesterProfileBlock`
- L91 â€” variÃ¡vel: `ProfessionalProfileBlock`
- L102 â€” variÃ¡vel: `UserProfileResponse`
- L124 â€” variÃ¡vel: `AssignAnalyst`
- L149 â€” variÃ¡vel: `RequesterInput`
- L160 â€” variÃ¡vel: `ProfessionalInput`
- L179 â€” variÃ¡vel: `CreateUserRequest`
- L194 â€” variÃ¡vel: `CreateUserResponse`
- L221 â€” variÃ¡vel: `UpdateUserRequest`
- L243 â€” variÃ¡vel: `UpdateProfilePayload`
- L264 â€” variÃ¡vel: `ChangeUserStatusRequest`
- L272 â€” variÃ¡vel: `ChangeUserStatusResponse`
- L281 â€” variÃ¡vel: `ResetPasswordResponse`

### [src/docs/swagger.ts](../src/docs/swagger.ts)

- L30 â€” variÃ¡vel: `openapiSpec`
- L39 â€” variÃ¡vel: `swaggerOptions`
- L48 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L61 â€” parÃ¢metro: `_req`
- L61 â€” parÃ¢metro: `res`
- L61 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/auditHistory/auditHistory.controller.ts](../src/modules/auditHistory/auditHistory.controller.ts)

- L12 â€” variÃ¡vel: `parsed`
- L25 â€” variÃ¡vel: `id`
- L31 â€” variÃ¡vel: `detail`
- L43 â€” variÃ¡vel: `protocol`
- L48 â€” variÃ¡vel: `logs`

### [src/modules/auditHistory/auditHistory.repository.ts](../src/modules/auditHistory/auditHistory.repository.ts)

- L36 â€” variÃ¡vel: `query`
- L52 â€” variÃ¡vel: `totalRow`
- L53 â€” parÃ¢metro: `builder`
- L53 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L60 â€” variÃ¡vel: `total`
- L62 â€” variÃ¡vel: `page`
- L63 â€” variÃ¡vel: `limit`
- L64 â€” variÃ¡vel: `offset`
- L65 â€” variÃ¡vel: `items`
- L123 â€” parÃ¢metro: `rows`
- L123 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/auditHistory/auditHistory.router.ts](../src/modules/auditHistory/auditHistory.router.ts)

- L10 â€” variÃ¡vel: `noStore`
- L19 â€” variÃ¡vel: `auditHistoryRoutes`
- L44 â€” variÃ¡vel: `auditLogsRouter`

### [src/modules/auditHistory/auditHistory.schema.ts](../src/modules/auditHistory/auditHistory.schema.ts)

- L5 â€” variÃ¡vel: `optionalPositiveInt`
- L9 â€” variÃ¡vel: `auditEntityNames`
- L11 â€” variÃ¡vel: `auditHistoryQuerySchema`
- L18 â€” parÃ¢metro: `query`
- L18 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L22 â€” parÃ¢metro: `query`
- L22 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L26 â€” parÃ¢metro: `query`
- L26 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L30 â€” parÃ¢metro: `query`
- L30 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/auditHistory/auditHistory.service.ts](../src/modules/auditHistory/auditHistory.service.ts)

- L21 â€” variÃ¡vel: `{ items, total }`
- L23 â€” parÃ¢metro: `row`
- L23 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L49 â€” variÃ¡vel: `occurredAt`
- L51 â€” variÃ¡vel: `userId`
- L73 â€” variÃ¡vel: `row`
- L89 â€” variÃ¡vel: `normalized`
- L90 â€” variÃ¡vel: `isManagerLike`
- L92 â€” variÃ¡vel: `request`
- L106 â€” variÃ¡vel: `isAssignee`
- L108 â€” variÃ¡vel: `isMappingAssignee`
- L120 â€” variÃ¡vel: `rows`
- L121 â€” parÃ¢metro: `row`
- L121 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/auth/auth.controller.ts](../src/modules/auth/auth.controller.ts)

- L12 â€” variÃ¡vel: `COOKIE_OPTIONS`
- L26 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L26 â€” variÃ¡vel: `logout`
- L31 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L31 â€” variÃ¡vel: `authenticate`
- L32 â€” variÃ¡vel: `parsed`
- L38 â€” variÃ¡vel: `foundUser`
- L41 â€” variÃ¡vel: `changeToken`
- L64 â€” variÃ¡vel: `sessionToken`
- L87 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L87 â€” variÃ¡vel: `me`
- L88 â€” variÃ¡vel: `userId`
- L89 â€” variÃ¡vel: `sessionUser`
- L103 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L103 â€” variÃ¡vel: `changePassword`
- L104 â€” variÃ¡vel: `parsed`
- L110 â€” variÃ¡vel: `userId`
- L111 â€” variÃ¡vel: `updated`
- L113 â€” variÃ¡vel: `sessionToken`

### [src/modules/auth/auth.repository.ts](../src/modules/auth/auth.repository.ts)

- L6 â€” retorno da funÃ§Ã£o: `authUserQuery()`
- L77 â€” variÃ¡vel: `updated`
- L87 â€” variÃ¡vel: `passwordChangedAt`

### [src/modules/auth/auth.router.ts](../src/modules/auth/auth.router.ts)

- L2 â€” variÃ¡vel: `authRoutes`

### [src/modules/auth/auth.schema.ts](../src/modules/auth/auth.schema.ts)

- L4 â€” variÃ¡vel: `maxPasswordBytes`
- L7 â€” parÃ¢metro: `value`
- L7 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L9 â€” variÃ¡vel: `loginSchema`
- L14 â€” variÃ¡vel: `changePasswordSchema`
- L20 â€” parÃ¢metro: `data`
- L20 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L24 â€” parÃ¢metro: `data`
- L24 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/auth/auth.service.ts](../src/modules/auth/auth.service.ts)

- L24 â€” variÃ¡vel: `DUMMY_PASSWORD_HASH`
- L27 â€” variÃ¡vel: `email`
- L29 â€” variÃ¡vel: `user`
- L45 â€” variÃ¡vel: `isPasswordValid`
- L64 â€” variÃ¡vel: `user`
- L86 â€” variÃ¡vel: `user`
- L96 â€” variÃ¡vel: `isCurrentPasswordValid`
- L102 â€” variÃ¡vel: `isSamePassword`
- L108 â€” variÃ¡vel: `newPasswordHash`
- L112 â€” parÃ¢metro: `trx`
- L112 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L112 â€” variÃ¡vel: `{ password_changed_at }`
- L113 â€” variÃ¡vel: `result`

### [src/modules/DTOs/users/UpdateProfileRequest.dto.ts](../src/modules/DTOs/users/UpdateProfileRequest.dto.ts)

- L15 â€” variÃ¡vel: `updateRequesterSelfSchema`
- L29 â€” variÃ¡vel: `updateRequesterSchema`
- L47 â€” variÃ¡vel: `updateProfileSchema`

### [src/modules/duplicates/backfillConcludedAt.repository.ts](../src/modules/duplicates/backfillConcludedAt.repository.ts)

- L33 â€” variÃ¡vel: `source`
- L40 â€” parÃ¢metro: `row`
- L40 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L41 â€” variÃ¡vel: `{ request_id, protocol }`
- L50 â€” variÃ¡vel: `source`
- L54 â€” parÃ¢metro: `row`
- L54 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L55 â€” variÃ¡vel: `{ status_id, name }`
- L80 â€” variÃ¡vel: `source`
- L89 â€” variÃ¡vel: `eventsByProtocol`
- L91 â€” variÃ¡vel: `row`
- L92 â€” variÃ¡vel: `{ entity_id }`
- L97 â€” variÃ¡vel: `event`
- L98 â€” variÃ¡vel: `events`
- L111 â€” variÃ¡vel: `{ action_type, previous_value, new_value, occurred_at, audit_id }`
- L141 â€” variÃ¡vel: `updatedRows`

### [src/modules/duplicates/backfillConcludedAt.ts](../src/modules/duplicates/backfillConcludedAt.ts)

- L37 â€” variÃ¡vel: `BACKFILL_BATCH_SIZE`
- L76 â€” parÃ¢metro: `event`
- L76 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L76 â€” variÃ¡vel: `replayEvents`
- L77 â€” variÃ¡vel: `statusId`
- L93 â€” variÃ¡vel: `replay`
- L107 â€” parÃ¢metro: `candidate`
- L107 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L123 â€” variÃ¡vel: `conclusion`
- L143 â€” variÃ¡vel: `outcome`
- L144 â€” variÃ¡vel: `{ concluded, withoutEvent }`
- L148 â€” parÃ¢metro: `candidate`
- L148 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L161 â€” variÃ¡vel: `outcome`
- L162 â€” variÃ¡vel: `{ concluded, withoutEvent }`
- L168 â€” variÃ¡vel: `candidate`
- L169 â€” variÃ¡vel: `didUpdate`
- L196 â€” variÃ¡vel: `dryRun`
- L197 â€” variÃ¡vel: `candidates`
- L206 â€” variÃ¡vel: `statusIdsByName`
- L207 â€” variÃ¡vel: `window`
- L211 â€” variÃ¡vel: `start`
- L212 â€” variÃ¡vel: `batch`
- L213 â€” parÃ¢metro: `candidate`
- L213 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L213 â€” variÃ¡vel: `protocols`
- L216 â€” variÃ¡vel: `eventsByProtocol`
- L221 â€” parÃ¢metro: `trx`
- L221 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L221 â€” variÃ¡vel: `outcome`
- L222 â€” variÃ¡vel: `eventsByProtocol`

### [src/modules/duplicates/calibration.ts](../src/modules/duplicates/calibration.ts)

- L67 â€” variÃ¡vel: `HIGH_WEIGHT`
- L68 â€” variÃ¡vel: `ANY_WEIGHT`
- L70 â€” variÃ¡vel: `CALIBRATION_FLOOR_MIN`
- L71 â€” variÃ¡vel: `CALIBRATION_FLOOR_MAX`
- L72 â€” variÃ¡vel: `CALIBRATION_FLOOR_STEP`
- L73 â€” variÃ¡vel: `CALIBRATION_MARGIN_MIN`
- L74 â€” variÃ¡vel: `CALIBRATION_MARGIN_MAX`
- L75 â€” variÃ¡vel: `CALIBRATION_MARGIN_STEP`
- L77 â€” variÃ¡vel: `CALIBRATION_FLOOR_COUNT`
- L80 â€” variÃ¡vel: `CALIBRATION_MARGIN_COUNT`
- L89 â€” variÃ¡vel: `DEFAULT_CALIBRATION_GRID`
- L90 â€” parÃ¢metro: `_`
- L90 â€” parÃ¢metro: `index`
- L90 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L93 â€” parÃ¢metro: `_`
- L93 â€” parÃ¢metro: `index`
- L93 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L107 â€” variÃ¡vel: `sum`
- L131 â€” variÃ¡vel: `predicted`
- L132 â€” variÃ¡vel: `truePositives`
- L133 â€” variÃ¡vel: `falsePositives`
- L134 â€” variÃ¡vel: `actualPositive`
- L135 â€” variÃ¡vel: `selectedItems`
- L136 â€” variÃ¡vel: `relevantSelectedItems`
- L138 â€” variÃ¡vel: `observation`
- L139 â€” variÃ¡vel: `relevant`
- L140 â€” variÃ¡vel: `confidence`
- L141 â€” parÃ¢metro: `hit`
- L141 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L144 â€” variÃ¡vel: `inBand`
- L151 â€” variÃ¡vel: `selected`
- L152 â€” parÃ¢metro: `hit`
- L152 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L152 â€” variÃ¡vel: `relevantSelected`
- L166 â€” variÃ¡vel: `precision`
- L167 â€” variÃ¡vel: `recall`
- L188 â€” variÃ¡vel: `high`
- L189 â€” variÃ¡vel: `any`
- L204 â€” variÃ¡vel: `floor`
- L210 â€” variÃ¡vel: `margin`
- L225 â€” variÃ¡vel: `grid`
- L230 â€” variÃ¡vel: `floor`
- L231 â€” variÃ¡vel: `margin`
- L242 â€” parÃ¢metro: `left`
- L242 â€” parÃ¢metro: `right`
- L242 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L253 â€” variÃ¡vel: `best`
- L263 â€” parÃ¢metro: `observation`
- L263 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L265 â€” parÃ¢metro: `observation`
- L265 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/duplicates/completedWindow.ts](../src/modules/duplicates/completedWindow.ts)

- L8 â€” variÃ¡vel: `DUPLICATE_COMPLETED_WINDOW_MONTHS`
- L30 â€” variÃ¡vel: `DEFAULT_DUPLICATE_COMPLETED_WINDOW`
- L57 â€” variÃ¡vel: `hasWarned`
- L59 â€” parÃ¢metro: `message`
- L59 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L71 â€” variÃ¡vel: `warnDuplicateCompletedWindowFallback`
- L72 â€” parÃ¢metro: `message`
- L72 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/duplicates/completedWindowSweep.ts](../src/modules/duplicates/completedWindowSweep.ts)

- L25 â€” variÃ¡vel: `SWEEP_BATCH_SIZE`
- L28 â€” variÃ¡vel: `window`
- L33 â€” variÃ¡vel: `candidates`
- L35 â€” variÃ¡vel: `start`
- L36 â€” variÃ¡vel: `batch`
- L38 â€” parÃ¢metro: `trx`
- L38 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L39 â€” variÃ¡vel: `requestId`

### [src/modules/duplicates/concludedAtReplay.ts](../src/modules/duplicates/concludedAtReplay.ts)

- L26 â€” variÃ¡vel: `event`
- L70 â€” variÃ¡vel: `{ exitStatus }`

### [src/modules/duplicates/confidence.ts](../src/modules/duplicates/confidence.ts)

- L26 â€” variÃ¡vel: `DUPLICATE_CONFIDENCE_CONFIG`
- L36 â€” variÃ¡vel: `DUPLICATE_CONFIDENCE_ITEM_LIMITS`
- L60 â€” variÃ¡vel: `top`
- L64 â€” variÃ¡vel: `normalizedTop`
- L67 â€” variÃ¡vel: `second`
- L68 â€” variÃ¡vel: `normalizedSecond`
- L69 â€” variÃ¡vel: `marginSatisfied`

### [src/modules/duplicates/duplicates.controller.ts](../src/modules/duplicates/duplicates.controller.ts)

- L15 â€” variÃ¡vel: `parsed`
- L18 â€” variÃ¡vel: `{ message, fields }`
- L26 â€” variÃ¡vel: `error`

### [src/modules/duplicates/duplicates.rateLimit.ts](../src/modules/duplicates/duplicates.rateLimit.ts)

- L10 â€” variÃ¡vel: `RATE_LIMIT_MESSAGE`
- L13 â€” variÃ¡vel: `perTenSeconds`
- L14 â€” variÃ¡vel: `perMinute`
- L17 â€” variÃ¡vel: `ip`
- L28 â€” variÃ¡vel: `duplicateCheckRateLimit`
- L29 â€” variÃ¡vel: `duplicateTrackingRateLimit`

### [src/modules/duplicates/duplicates.repository.ts](../src/modules/duplicates/duplicates.repository.ts)

- L77 â€” variÃ¡vel: `PROJECTION_COLUMNS`
- L94 â€” variÃ¡vel: `PUBLISHED_PROJECTION_FILTER`
- L118 â€” variÃ¡vel: `{ request_id, public_id, public_title, public_summary, public_category, public_status, public_period, publication_status, is_publicly_listable, redaction_version, version, public_concluded_at, updated_at, }`
- L177 â€” variÃ¡vel: `{ request_id, created_at, title, need_description, problem_opportunity, concluded_at, is_within_window, handles_restricted_info, category_name, category_is_publicly_listable, status_id, status_is_active, status_is_terminal, status_is_restricted, status_is_duplicate_corpus_eligible, }`
- L235 â€” variÃ¡vel: `{ public_id, publication_status, published_at, suppressed_at, version }`
- L299 â€” variÃ¡vel: `rows`
- L323 â€” parÃ¢metro: `row`
- L323 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L324 â€” variÃ¡vel: `{ request_id }`
- L337 â€” variÃ¡vel: `rows`
- L353 â€” variÃ¡vel: `source`
- L393 â€” variÃ¡vel: `source`
- L398 â€” variÃ¡vel: `window`
- L417 â€” variÃ¡vel: `source`
- L418 â€” variÃ¡vel: `window`
- L425 â€” parÃ¢metro: `builder`
- L425 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L447 â€” variÃ¡vel: `part`
- L472 â€” variÃ¡vel: `source`
- L500 â€” variÃ¡vel: `source`
- L511 â€” parÃ¢metro: `row`
- L511 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L512 â€” variÃ¡vel: `{ request_id }`
- L529 â€” variÃ¡vel: `source`
- L540 â€” parÃ¢metro: `row`
- L540 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L541 â€” variÃ¡vel: `{ request_id }`
- L563 â€” parÃ¢metro: `builder`
- L563 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/duplicates/duplicates.republish.ts](../src/modules/duplicates/duplicates.republish.ts)

- L25 â€” variÃ¡vel: `REPUBLISH_BATCH_SIZE`
- L34 â€” variÃ¡vel: `requestIds`
- L37 â€” variÃ¡vel: `completedWindow`
- L42 â€” variÃ¡vel: `start`
- L43 â€” variÃ¡vel: `batch`
- L44 â€” variÃ¡vel: `[sources, existing]`
- L49 â€” parÃ¢metro: `source`
- L49 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L49 â€” variÃ¡vel: `rows`

### [src/modules/duplicates/duplicates.schema.ts](../src/modules/duplicates/duplicates.schema.ts)

- L10 â€” variÃ¡vel: `duplicateCheckPayloadSchema`

### [src/modules/duplicates/duplicates.service.ts](../src/modules/duplicates/duplicates.service.ts)

- L51 â€” parÃ¢metro: `hit`
- L51 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L51 â€” variÃ¡vel: `confidence`
- L73 â€” variÃ¡vel: `query`
- L95 â€” variÃ¡vel: `query`
- L101 â€” variÃ¡vel: `ownPublicId`
- L107 â€” variÃ¡vel: `hits`
- L108 â€” parÃ¢metro: `hit`
- L108 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/duplicates/indexLifecycle.ts](../src/modules/duplicates/indexLifecycle.ts)

- L24 â€” variÃ¡vel: `ready`
- L51 â€” variÃ¡vel: `enabled`
- L62 â€” variÃ¡vel: `projections`
- L91 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L92 â€” variÃ¡vel: `projections`
- L95 â€” parÃ¢metro: `since`
- L95 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L96 â€” variÃ¡vel: `changes`
- L97 â€” parÃ¢metro: `change`
- L97 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L107 â€” parÃ¢metro: `document`
- L107 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L110 â€” parÃ¢metro: `publicId`
- L110 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L113 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L117 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L120 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/duplicates/indexPoller.ts](../src/modules/duplicates/indexPoller.ts)

- L45 â€” variÃ¡vel: `DUPLICATE_INDEX_POLL_INTERVAL_MS`
- L46 â€” variÃ¡vel: `DUPLICATE_INDEX_OVERLAP_MS`
- L49 â€” variÃ¡vel: `intervalMs`
- L50 â€” variÃ¡vel: `overlapMs`
- L51 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L51 â€” variÃ¡vel: `now`
- L59 â€” variÃ¡vel: `enabled`
- L70 â€” variÃ¡vel: `runAt`
- L75 â€” variÃ¡vel: `documents`
- L77 â€” variÃ¡vel: `document`
- L86 â€” variÃ¡vel: `since`
- L87 â€” variÃ¡vel: `changes`
- L89 â€” variÃ¡vel: `change`
- L104 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L107 â€” variÃ¡vel: `error`
- L122 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/duplicates/miniSearchIndex.ts](../src/modules/duplicates/miniSearchIndex.ts)

- L16 â€” variÃ¡vel: `INDEXED_FIELDS`
- L17 â€” variÃ¡vel: `STORED_FIELDS`
- L19 â€” variÃ¡vel: `SEARCH_OPTIONS`
- L64 â€” variÃ¡vel: `cappedLimit`
- L70 â€” parÃ¢metro: `result`
- L70 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L71 â€” variÃ¡vel: `publicId`
- L89 â€” variÃ¡vel: `indexedDocument`

### [src/modules/duplicates/normalize.ts](../src/modules/duplicates/normalize.ts)

- L10 â€” variÃ¡vel: `STOPWORDS`
- L33 â€” variÃ¡vel: `SYNONYM_GROUPS`
- L76 â€” parÃ¢metro: `term`
- L76 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L92 â€” variÃ¡vel: `SYNONYM_MAP`
- L93 â€” variÃ¡vel: `group`
- L94 â€” variÃ¡vel: `canonical`
- L95 â€” variÃ¡vel: `variant`
- L96 â€” variÃ¡vel: `key`
- L102 â€” variÃ¡vel: `normalized`
- L105 â€” variÃ¡vel: `stemmed`
- L106 â€” variÃ¡vel: `canonical`

### [src/modules/duplicates/projection.ts](../src/modules/duplicates/projection.ts)

- L117 â€” variÃ¡vel: `isCompleted`
- L126 â€” variÃ¡vel: `fallback`
- L135 â€” variÃ¡vel: `redacted`
- L164 â€” variÃ¡vel: `suppressionReason`
- L165 â€” variÃ¡vel: `template`
- L166 â€” variÃ¡vel: `isPubliclyListable`
- L173 â€” variÃ¡vel: `now`
- L174 â€” variÃ¡vel: `publishedAt`
- L178 â€” variÃ¡vel: `suppressedAt`
- L223 â€” variÃ¡vel: `resolvedWindow`
- L226 â€” variÃ¡vel: `source`
- L231 â€” variÃ¡vel: `existing`
- L232 â€” variÃ¡vel: `row`

### [src/modules/duplicates/query.ts](../src/modules/duplicates/query.ts)

- L13 â€” variÃ¡vel: `DUPLICATE_QUERY_TERM_LIMIT`
- L26 â€” variÃ¡vel: `rawTerm`
- L27 â€” variÃ¡vel: `processed`
- L30 â€” variÃ¡vel: `candidates`
- L31 â€” variÃ¡vel: `candidate`
- L46 â€” variÃ¡vel: `seen`
- L48 â€” variÃ¡vel: `field`

### [src/modules/duplicates/redact.ts](../src/modules/duplicates/redact.ts)

- L61 â€” parÃ¢metro: `pattern`
- L61 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L86 â€” variÃ¡vel: `title`
- L87 â€” variÃ¡vel: `summary`
- L88 â€” parÃ¢metro: `part`
- L88 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L97 â€” variÃ¡vel: `template`

### [src/modules/duplicates/similarityIndex.ts](../src/modules/duplicates/similarityIndex.ts)

- L9 â€” variÃ¡vel: `DUPLICATE_SEARCH_LIMIT`

### [src/modules/duplicates/template.ts](../src/modules/duplicates/template.ts)

- L11 â€” variÃ¡vel: `OPEN_REQUEST_PUBLIC_STATUS`
- L12 â€” variÃ¡vel: `OPEN_REQUEST_REDACTION_VERSION`
- L13 â€” variÃ¡vel: `COMPLETED_REQUEST_PUBLIC_STATUS`
- L15 â€” variÃ¡vel: `COMPLETED_REQUEST_REDACTION_VERSION`
- L17 â€” variÃ¡vel: `COMPLETED_REQUEST_TEMPLATE_VERSION`
- L24 â€” variÃ¡vel: `COMPLETED_TEMPLATE_COLUMNS`
- L39 â€” variÃ¡vel: `COMPLETED_TITLE_TEMPLATE`
- L45 â€” variÃ¡vel: `COMPLETED_SUMMARY_TEMPLATE`
- L66 â€” parÃ¢metro: `part`
- L66 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L74 â€” variÃ¡vel: `dateOnly`
- L80 â€” variÃ¡vel: `[yearPart, monthPart]`
- L81 â€” variÃ¡vel: `year`
- L82 â€” variÃ¡vel: `month`
- L95 â€” variÃ¡vel: `period`
- L116 â€” variÃ¡vel: `period`
- L117 â€” variÃ¡vel: `values`

### [src/modules/internalNotes/internalNotes.controller.ts](../src/modules/internalNotes/internalNotes.controller.ts)

- L14 â€” variÃ¡vel: `parsed`
- L26 â€” variÃ¡vel: `userId`
- L38 â€” variÃ¡vel: `listInternalNotes`
- L39 â€” variÃ¡vel: `parsed`
- L44 â€” variÃ¡vel: `actor`
- L45 â€” variÃ¡vel: `response`
- L53 â€” variÃ¡vel: `createInternalNote`
- L54 â€” variÃ¡vel: `parsed`
- L59 â€” variÃ¡vel: `response`
- L67 â€” variÃ¡vel: `markInternalNotesRead`
- L68 â€” variÃ¡vel: `parsed`
- L73 â€” variÃ¡vel: `actor`

### [src/modules/internalNotes/internalNotes.repository.ts](../src/modules/internalNotes/internalNotes.repository.ts)

- L30 â€” variÃ¡vel: `MAPPING_RECORD_ACTIONS`
- L32 â€” variÃ¡vel: `NOTE_COLUMNS`
- L53 â€” variÃ¡vel: `query`
- L59 â€” parÃ¢metro: `builder`
- L59 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L60 â€” parÃ¢metro: `nested`
- L60 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L84 â€” variÃ¡vel: `query`
- L87 â€” parÃ¢metro: `scope`
- L87 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L89 â€” parÃ¢metro: `requestScope`
- L89 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L95 â€” parÃ¢metro: `mappingScope`
- L95 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L108 â€” variÃ¡vel: `auditId`
- L109 â€” parÃ¢metro: `builder`
- L109 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L110 â€” parÃ¢metro: `nested`
- L110 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L143 â€” variÃ¡vel: `query`
- L151 â€” variÃ¡vel: `row`
- L158 â€” variÃ¡vel: `TRIAGE_HISTORY_COLUMNS`
- L205 â€” variÃ¡vel: `latestAudit`
- L214 â€” variÃ¡vel: `rows`
- L216 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L242 â€” parÃ¢metro: `row`
- L242 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L242 â€” variÃ¡vel: `mappingIds`
- L243 â€” variÃ¡vel: `professionalIds`
- L244 â€” parÃ¢metro: `id`
- L244 â€” parÃ¢metro: `row`
- L244 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L247 â€” variÃ¡vel: `[participantRows, assigneeRows]`
- L274 â€” variÃ¡vel: `participantsByMapping`
- L275 â€” variÃ¡vel: `participant`
- L276 â€” variÃ¡vel: `list`
- L285 â€” parÃ¢metro: `assignee`
- L285 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L285 â€” variÃ¡vel: `assigneeById`
- L287 â€” parÃ¢metro: `row`
- L287 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L304 â€” parÃ¢metro: `row`
- L304 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L312 â€” variÃ¡vel: `rows`
- L316 â€” parÃ¢metro: `row`
- L316 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L333 â€” parÃ¢metro: `row`
- L333 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L350 â€” variÃ¡vel: `rows`
- L359 â€” variÃ¡vel: `row`

### [src/modules/internalNotes/internalNotes.router.ts](../src/modules/internalNotes/internalNotes.router.ts)

- L10 â€” variÃ¡vel: `internalNotesRoutes`

### [src/modules/internalNotes/internalNotes.schema.ts](../src/modules/internalNotes/internalNotes.schema.ts)

- L3 â€” variÃ¡vel: `protocolParamsSchema`
- L7 â€” variÃ¡vel: `createInternalNoteSchema`
- L15 â€” variÃ¡vel: `markInternalNotesReadSchema`
- L22 â€” variÃ¡vel: `cursorPayloadSchema`
- L28 â€” parÃ¢metro: `ctx`
- L28 â€” parÃ¢metro: `cursor`
- L28 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L29 â€” variÃ¡vel: `pattern`
- L37 â€” variÃ¡vel: `listTimelineQuerySchema`
- L48 â€” parÃ¢metro: `ctx`
- L48 â€” parÃ¢metro: `raw`
- L61 â€” variÃ¡vel: `payload`

### [src/modules/internalNotes/internalNotes.service.ts](../src/modules/internalNotes/internalNotes.service.ts)

- L27 â€” variÃ¡vel: `EVENT_ID_PREFIX`
- L28 â€” variÃ¡vel: `NOTE_RANK`
- L29 â€” variÃ¡vel: `EVENT_RANK`
- L46 â€” variÃ¡vel: `request`
- L61 â€” variÃ¡vel: `payload`
- L99 â€” variÃ¡vel: `entries`
- L100 â€” variÃ¡vel: `page`
- L101 â€” variÃ¡vel: `oldest`
- L102 â€” variÃ¡vel: `nextCursor`
- L104 â€” parÃ¢metro: `entry`
- L104 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L109 â€” variÃ¡vel: `parsed`
- L139 â€” variÃ¡vel: `numericId`
- L140 â€” variÃ¡vel: `statusName`
- L144 â€” variÃ¡vel: `userId`
- L145 â€” variÃ¡vel: `name`
- L149 â€” variÃ¡vel: `userId`
- L150 â€” variÃ¡vel: `name`
- L157 â€” variÃ¡vel: `name`
- L177 â€” variÃ¡vel: `role`
- L188 â€” variÃ¡vel: `date`
- L232 â€” parÃ¢metro: `participant`
- L232 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L256 â€” variÃ¡vel: `userIds`
- L257 â€” variÃ¡vel: `professionalIds`
- L258 â€” variÃ¡vel: `statusIds`
- L260 â€” variÃ¡vel: `row`
- L262 â€” variÃ¡vel: `userId`
- L267 â€” variÃ¡vel: `statusId`
- L276 â€” variÃ¡vel: `[userNames, professionalNames, statusNames]`
- L282 â€” parÃ¢metro: `row`
- L282 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L304 â€” variÃ¡vel: `requestId`
- L305 â€” variÃ¡vel: `cursor`
- L306 â€” variÃ¡vel: `pageLimit`
- L308 â€” variÃ¡vel: `readState`
- L310 â€” variÃ¡vel: `[noteRows, eventRows, unseenCount, triageRows, mappingRows]`
- L318 â€” variÃ¡vel: `events`
- L319 â€” variÃ¡vel: `notes`
- L320 â€” variÃ¡vel: `{ items, nextCursor }`
- L336 â€” variÃ¡vel: `requestId`
- L337 â€” variÃ¡vel: `internalNoteId`
- L338 â€” variÃ¡vel: `note`
- L351 â€” variÃ¡vel: `requestId`
- L352 â€” variÃ¡vel: `note`

### [src/modules/notifications/notifications.controller.ts](../src/modules/notifications/notifications.controller.ts)

- L16 â€” variÃ¡vel: `HEARTBEAT_INTERVAL_MS`
- L17 â€” variÃ¡vel: `SSE_RETRY_MS`
- L24 â€” variÃ¡vel: `userId`
- L34 â€” variÃ¡vel: `parsed`
- L40 â€” variÃ¡vel: `result`
- L45 â€” variÃ¡vel: `result`
- L50 â€” variÃ¡vel: `parsed`
- L56 â€” variÃ¡vel: `result`
- L61 â€” variÃ¡vel: `result`
- L66 â€” variÃ¡vel: `header`
- L67 â€” variÃ¡vel: `raw`
- L83 â€” variÃ¡vel: `userId`
- L95 â€” variÃ¡vel: `sentIds`
- L97 â€” variÃ¡vel: `writeNotification`
- L104 â€” variÃ¡vel: `deliver`
- L105 â€” variÃ¡vel: `items`
- L106 â€” variÃ¡vel: `item`
- L111 â€” variÃ¡vel: `isReplaying`
- L112 â€” variÃ¡vel: `isClosed`
- L115 â€” parÃ¢metro: `payload`
- L115 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L115 â€” variÃ¡vel: `unsubscribe`
- L123 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L129 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L129 â€” variÃ¡vel: `heartbeat`
- L151 â€” variÃ¡vel: `lastEventId`
- L154 â€” variÃ¡vel: `missed`
- L155 â€” variÃ¡vel: `item`
- L162 â€” variÃ¡vel: `payload`
- L165 â€” variÃ¡vel: `error`

### [src/modules/notifications/notifications.repository.ts](../src/modules/notifications/notifications.repository.ts)

- L16 â€” variÃ¡vel: `NOTIFICATION_COLUMNS`
- L29 â€” variÃ¡vel: `query`
- L44 â€” variÃ¡vel: `anchor`
- L86 â€” variÃ¡vel: `anchor`
- L106 â€” variÃ¡vel: `row`
- L124 â€” variÃ¡vel: `updated`
- L133 â€” variÃ¡vel: `row`
- L137 â€” variÃ¡vel: `existing`
- L148 â€” variÃ¡vel: `updated`

### [src/modules/notifications/notifications.router.ts](../src/modules/notifications/notifications.router.ts)

- L11 â€” variÃ¡vel: `notificationsRoutes`

### [src/modules/notifications/notifications.schema.ts](../src/modules/notifications/notifications.schema.ts)

- L3 â€” variÃ¡vel: `notificationIdSchema`
- L5 â€” variÃ¡vel: `CURSOR_SEPARATOR`
- L7 â€” variÃ¡vel: `notificationCursorPayloadSchema`
- L14 â€” variÃ¡vel: `listNotificationsQuerySchema`
- L26 â€” parÃ¢metro: `ctx`
- L26 â€” parÃ¢metro: `raw`
- L34 â€” variÃ¡vel: `text`
- L35 â€” variÃ¡vel: `separatorIndex`
- L50 â€” variÃ¡vel: `payload`
- L61 â€” variÃ¡vel: `notificationIdParamSchema`

### [src/modules/notifications/notifications.service.ts](../src/modules/notifications/notifications.service.ts)

- L15 â€” variÃ¡vel: `CURSOR_SEPARATOR`
- L18 â€” variÃ¡vel: `payload`
- L19 â€” variÃ¡vel: `createdAt`
- L53 â€” variÃ¡vel: `rows`
- L59 â€” variÃ¡vel: `hasNextPage`
- L60 â€” variÃ¡vel: `pageRows`
- L61 â€” variÃ¡vel: `items`
- L62 â€” variÃ¡vel: `lastItem`
- L80 â€” variÃ¡vel: `row`
- L86 â€” variÃ¡vel: `readAt`
- L104 â€” variÃ¡vel: `rows`
- L112 â€” variÃ¡vel: `rows`

### [src/modules/pendingItems/pendingItems.controller.ts](../src/modules/pendingItems/pendingItems.controller.ts)

- L8 â€” variÃ¡vel: `{ checkRateLimit }`
- L22 â€” variÃ¡vel: `p`
- L30 â€” variÃ¡vel: `id`
- L36 â€” variÃ¡vel: `protocol`
- L37 â€” variÃ¡vel: `parsed`
- L39 â€” variÃ¡vel: `result`
- L49 â€” variÃ¡vel: `protocol`
- L50 â€” variÃ¡vel: `result`
- L55 â€” variÃ¡vel: `protocol`
- L56 â€” variÃ¡vel: `pendingItemId`
- L59 â€” variÃ¡vel: `isInternal`
- L60 â€” variÃ¡vel: `actorEmail`
- L61 â€” variÃ¡vel: `item`
- L74 â€” variÃ¡vel: `protocol`
- L75 â€” variÃ¡vel: `pendingItemId`
- L78 â€” variÃ¡vel: `file`
- L80 â€” variÃ¡vel: `result`
- L91 â€” variÃ¡vel: `protocol`
- L92 â€” variÃ¡vel: `parsed`
- L94 â€” variÃ¡vel: `result`
- L104 â€” variÃ¡vel: `protocol`
- L105 â€” variÃ¡vel: `body`
- L110 â€” variÃ¡vel: `key`
- L114 â€” variÃ¡vel: `parsed`

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

- L25 â€” variÃ¡vel: `conn`
- L26 â€” variÃ¡vel: `row`
- L46 â€” variÃ¡vel: `conn`
- L47 â€” variÃ¡vel: `row`
- L64 â€” variÃ¡vel: `conn`
- L65 â€” variÃ¡vel: `row`
- L76 â€” variÃ¡vel: `conn`
- L87 â€” variÃ¡vel: `conn`
- L88 â€” variÃ¡vel: `row`
- L97 â€” variÃ¡vel: `grouped`
- L100 â€” variÃ¡vel: `conn`
- L101 â€” variÃ¡vel: `rows`
- L106 â€” variÃ¡vel: `row`
- L107 â€” variÃ¡vel: `key`
- L108 â€” variÃ¡vel: `list`
- L120 â€” variÃ¡vel: `conn`
- L121 â€” variÃ¡vel: `row`
- L134 â€” variÃ¡vel: `conn`
- L135 â€” variÃ¡vel: `rows`
- L141 â€” parÃ¢metro: `r`
- L141 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L141 â€” variÃ¡vel: `map`
- L142 â€” variÃ¡vel: `requested`
- L143 â€” variÃ¡vel: `responded`
- L144 â€” variÃ¡vel: `validated`
- L157 â€” variÃ¡vel: `conn`
- L159 â€” variÃ¡vel: `rows`
- L169 â€” variÃ¡vel: `byBatch`
- L170 â€” variÃ¡vel: `row`
- L171 â€” variÃ¡vel: `entry`
- L172 â€” variÃ¡vel: `count`
- L179 â€” variÃ¡vel: `candidates`
- L180 â€” parÃ¢metro: `[, s]`
- L180 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L184 â€” variÃ¡vel: `requiresAttachment`
- L188 â€” parÃ¢metro: `[batchId]`
- L188 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L192 â€” parÃ¢metro: `r`
- L192 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L192 â€” variÃ¡vel: `requiresSet`
- L194 â€” variÃ¡vel: `attachmentCounts`
- L196 â€” variÃ¡vel: `counts`
- L206 â€” variÃ¡vel: `c`
- L209 â€” variÃ¡vel: `[batchId, summary]`
- L220 â€” variÃ¡vel: `conn`
- L221 â€” variÃ¡vel: `row`
- L227 â€” variÃ¡vel: `count`
- L229 â€” variÃ¡vel: `lastUnreadAt`
- L234 â€” variÃ¡vel: `row`
- L284 â€” variÃ¡vel: `row`
- L312 â€” variÃ¡vel: `row`
- L317 â€” variÃ¡vel: `row`
- L326 â€” variÃ¡vel: `conn`
- L341 â€” parÃ¢metro: `trx`
- L341 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L342 â€” parÃ¢metro: `row`
- L342 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L342 â€” variÃ¡vel: `toInsert`
- L358 â€” variÃ¡vel: `current`
- L359 â€” variÃ¡vel: `pendingStatusId`
- L414 â€” parÃ¢metro: `trx`
- L414 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L415 â€” variÃ¡vel: `row`
- L442 â€” variÃ¡vel: `requestedCount`
- L446 â€” variÃ¡vel: `requestedRemaining`
- L448 â€” variÃ¡vel: `requiresAttachment`
- L451 â€” variÃ¡vel: `attachmentSatisfied`
- L455 â€” variÃ¡vel: `current`
- L456 â€” variÃ¡vel: `nextStatusName`
- L463 â€” variÃ¡vel: `statusId`
- L489 â€” parÃ¢metro: `trx`
- L489 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L525 â€” parÃ¢metro: `trx`
- L525 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L532 â€” variÃ¡vel: `hasReopen`
- L533 â€” variÃ¡vel: `appliedField`
- L535 â€” variÃ¡vel: `dec`
- L536 â€” variÃ¡vel: `row`
- L540 â€” variÃ¡vel: `currentStatus`
- L593 â€” variÃ¡vel: `nextStatusName`
- L595 â€” variÃ¡vel: `statusId`
- L612 â€” parÃ¢metro: `d`
- L612 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L634 â€” variÃ¡vel: `col`
- L636 â€” variÃ¡vel: `v`
- L640 â€” variÃ¡vel: `requesterRow`
- L662 â€” variÃ¡vel: `col`
- L665 â€” variÃ¡vel: `category`
- L708 â€” variÃ¡vel: `col`
- L735 â€” variÃ¡vel: `entry`

### [src/modules/pendingItems/pendingItems.router.ts](../src/modules/pendingItems/pendingItems.router.ts)

- L17 â€” variÃ¡vel: `router`
- L19 â€” variÃ¡vel: `upload`
- L22 â€” parÃ¢metro: `_req`
- L22 â€” parÃ¢metro: `cb`
- L22 â€” parÃ¢metro: `file`
- L22 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L33 â€” variÃ¡vel: `uploadSingle`
- L53 â€” parÃ¢metro: `next`
- L53 â€” parÃ¢metro: `req`
- L53 â€” parÃ¢metro: `res`
- L53 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L54 â€” parÃ¢metro: `err`
- L54 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L69 â€” variÃ¡vel: `publicVerifyRouter`

### [src/modules/pendingItems/pendingItems.schema.ts](../src/modules/pendingItems/pendingItems.schema.ts)

- L7 â€” variÃ¡vel: `createPendingItemsSchema`
- L21 â€” parÃ¢metro: `ctx`
- L21 â€” parÃ¢metro: `data`
- L21 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L22 â€” variÃ¡vel: `hasObservation`
- L24 â€” variÃ¡vel: `hasItems`
- L34 â€” variÃ¡vel: `verifySchema`
- L40 â€” variÃ¡vel: `reviewSchema`

### [src/modules/pendingItems/pendingItems.service.ts](../src/modules/pendingItems/pendingItems.service.ts)

- L22 â€” variÃ¡vel: `TERMINAL_STATUSES`
- L51 â€” parÃ¢metro: `row`
- L51 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L51 â€” variÃ¡vel: `bases`
- L52 â€” variÃ¡vel: `base`
- L56 â€” parÃ¢metro: `b`
- L56 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L56 â€” variÃ¡vel: `attachmentsByItem`
- L59 â€” variÃ¡vel: `base`
- L60 â€” variÃ¡vel: `atts`
- L61 â€” parÃ¢metro: `a`
- L61 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L61 â€” variÃ¡vel: `attachments`
- L69 â€” variÃ¡vel: `currentValue`
- L85 â€” variÃ¡vel: `request`
- L94 â€” variÃ¡vel: `observation`
- L95 â€” variÃ¡vel: `items`
- L96 â€” variÃ¡vel: `hasObservation`
- L97 â€” variÃ¡vel: `hasItems`
- L108 â€” variÃ¡vel: `raw`
- L112 â€” variÃ¡vel: `item`
- L113 â€” variÃ¡vel: `fieldKey`
- L138 â€” variÃ¡vel: `batchId`
- L139 â€” variÃ¡vel: `requestAttachment`
- L156 â€” variÃ¡vel: `{ item, fieldKey }`
- L157 â€” variÃ¡vel: `snapshot`
- L174 â€” variÃ¡vel: `createdRows`
- L183 â€” variÃ¡vel: `mapped`
- L202 â€” variÃ¡vel: `professionalId`
- L203 â€” variÃ¡vel: `requestProfessionalId`
- L210 â€” variÃ¡vel: `request`
- L214 â€” variÃ¡vel: `nameOk`
- L215 â€” variÃ¡vel: `emailOk`
- L225 â€” variÃ¡vel: `identity`
- L227 â€” variÃ¡vel: `nameOk`
- L228 â€” variÃ¡vel: `emailOk`
- L239 â€” variÃ¡vel: `request`
- L241 â€” variÃ¡vel: `rows`
- L242 â€” variÃ¡vel: `items`
- L251 â€” variÃ¡vel: `openRow`
- L252 â€” parÃ¢metro: `row`
- L252 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L254 â€” variÃ¡vel: `targetRow`
- L255 â€” variÃ¡vel: `batchId`
- L256 â€” variÃ¡vel: `requestAttachment`
- L258 â€” parÃ¢metro: `row`
- L258 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L273 â€” variÃ¡vel: `request`
- L275 â€” variÃ¡vel: `row`
- L283 â€” variÃ¡vel: `type`
- L301 â€” variÃ¡vel: `response`
- L314 â€” variÃ¡vel: `updated`
- L323 â€” parÃ¢metro: `facts`
- L323 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L331 â€” variÃ¡vel: `list`
- L349 â€” variÃ¡vel: `request`
- L351 â€” variÃ¡vel: `row`
- L367 â€” variÃ¡vel: `[saved]`
- L377 â€” variÃ¡vel: `err`
- L417 â€” variÃ¡vel: `date`
- L439 â€” variÃ¡vel: `nullableComplement`
- L469 â€” variÃ¡vel: `request`
- L474 â€” variÃ¡vel: `batchId`
- L475 â€” variÃ¡vel: `batchRows`
- L478 â€” parÃ¢metro: `row`
- L478 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L478 â€” variÃ¡vel: `byId`
- L480 â€” variÃ¡vel: `decision`
- L481 â€” variÃ¡vel: `row`
- L483 â€” variÃ¡vel: `status`
- L495 â€” parÃ¢metro: `decision`
- L495 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L499 â€” variÃ¡vel: `row`
- L500 â€” variÃ¡vel: `fieldKey`
- L509 â€” variÃ¡vel: `decidedRows`
- L518 â€” parÃ¢metro: `facts`
- L518 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L521 â€” variÃ¡vel: `mapped`
- L531 â€” variÃ¡vel: `mode`
- L536 â€” variÃ¡vel: `found`
- L538 â€” variÃ¡vel: `nameOk`
- L539 â€” variÃ¡vel: `emailOk`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L28 â€” variÃ¡vel: `id`
- L51 â€” variÃ¡vel: `getConfig`
- L52 â€” variÃ¡vel: `response`
- L60 â€” variÃ¡vel: `updateAccess`
- L61 â€” variÃ¡vel: `parsed`
- L66 â€” variÃ¡vel: `response`
- L74 â€” variÃ¡vel: `updateIdentity`
- L75 â€” variÃ¡vel: `parsed`
- L80 â€” variÃ¡vel: `response`
- L88 â€” variÃ¡vel: `updateTheme`
- L89 â€” variÃ¡vel: `parsed`
- L94 â€” variÃ¡vel: `response`
- L102 â€” variÃ¡vel: `updateAssets`
- L107 â€” variÃ¡vel: `rawAssets`
- L108 â€” variÃ¡vel: `filesMap`
- L109 â€” parÃ¢metro: `list`
- L109 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L109 â€” variÃ¡vel: `hasBinary`
- L122 â€” variÃ¡vel: `validated`
- L130 â€” variÃ¡vel: `files`
- L138 â€” variÃ¡vel: `[fieldName, fileArray]`
- L140 â€” variÃ¡vel: `file`
- L146 â€” variÃ¡vel: `targetDir`
- L148 â€” variÃ¡vel: `saved`
- L149 â€” parÃ¢metro: `[, file]`
- L149 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L151 â€” parÃ¢metro: `[fieldName]`
- L151 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L155 â€” parÃ¢metro: `attachment`
- L155 â€” parÃ¢metro: `index`
- L155 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L156 â€” variÃ¡vel: `fieldName`
- L166 â€” variÃ¡vel: `response`
- L168 â€” variÃ¡vel: `err`
- L181 â€” variÃ¡vel: `updateCategories`
- L182 â€” variÃ¡vel: `parsed`
- L187 â€” variÃ¡vel: `response`
- L195 â€” variÃ¡vel: `updateStatuses`
- L196 â€” variÃ¡vel: `parsed`
- L201 â€” variÃ¡vel: `response`
- L209 â€” variÃ¡vel: `updatePrioritizationWeights`
- L213 â€” variÃ¡vel: `parsed`
- L218 â€” variÃ¡vel: `response`
- L229 â€” variÃ¡vel: `updateDuplicateDetection`
- L230 â€” variÃ¡vel: `parsed`
- L235 â€” variÃ¡vel: `response`

### [src/modules/portalConfig/portalConfig.mappers.ts](../src/modules/portalConfig/portalConfig.mappers.ts)

- L27 â€” variÃ¡vel: `TONES`
- L121 â€” variÃ¡vel: `palette`
- L122 â€” variÃ¡vel: `tokens`
- L123 â€” variÃ¡vel: `token`
- L130 â€” variÃ¡vel: `tone`
- L131 â€” variÃ¡vel: `{ color, background, backgroundLocked }`
- L151 â€” variÃ¡vel: `read`
- L155 â€” variÃ¡vel: `readGradient`
- L159 â€” variÃ¡vel: `readAngle`
- L163 â€” variÃ¡vel: `readStatus`
- L167 â€” variÃ¡vel: `{ color, background, backgroundLocked }`
- L181 â€” variÃ¡vel: `buildPalette`
- L182 â€” parÃ¢metro: `token`
- L182 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L182 â€” variÃ¡vel: `tokenEntries`

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

- L23 â€” variÃ¡vel: `source`
- L24 â€” variÃ¡vel: `row`
- L47 â€” variÃ¡vel: `source`
- L55 â€” variÃ¡vel: `source`
- L61 â€” variÃ¡vel: `source`
- L74 â€” variÃ¡vel: `source`
- L130 â€” variÃ¡vel: `now`
- L148 â€” variÃ¡vel: `now`
- L176 â€” variÃ¡vel: `category`
- L196 â€” parÃ¢metro: `c`
- L196 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L196 â€” variÃ¡vel: `keepIds`
- L219 â€” parÃ¢metro: `index`
- L219 â€” parÃ¢metro: `status`
- L219 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L219 â€” variÃ¡vel: `orderById`
- L221 â€” variÃ¡vel: `status`
- L222 â€” variÃ¡vel: `orderNumber`
- L223 â€” variÃ¡vel: `triageMode`
- L224 â€” variÃ¡vel: `mappingMode`
- L225 â€” variÃ¡vel: `isTerminal`
- L226 â€” variÃ¡vel: `row`
- L248 â€” parÃ¢metro: `status`
- L248 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L248 â€” variÃ¡vel: `keepIds`
- L250 â€” variÃ¡vel: `omitted`
- L255 â€” variÃ¡vel: `nextOrder`
- L256 â€” variÃ¡vel: `row`
- L285 â€” variÃ¡vel: `[contractKey, weight]`
- L286 â€” variÃ¡vel: `criterionId`
- L299 â€” variÃ¡vel: `now`

### [src/modules/portalConfig/portalConfig.router.ts](../src/modules/portalConfig/portalConfig.router.ts)

- L17 â€” variÃ¡vel: `portalConfigRoutes`

### [src/modules/portalConfig/portalConfig.schema.ts](../src/modules/portalConfig/portalConfig.schema.ts)

- L23 â€” variÃ¡vel: `hexColorSchema`
- L27 â€” variÃ¡vel: `ThemeGradientSchema`
- L40 â€” variÃ¡vel: `StatusToneSchema`
- L48 â€” variÃ¡vel: `statusTonesShape`
- L49 â€” parÃ¢metro: `tone`
- L49 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L52 â€” variÃ¡vel: `tokenShape`
- L53 â€” parÃ¢metro: `key`
- L53 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L56 â€” variÃ¡vel: `ThemePaletteSchema`
- L64 â€” variÃ¡vel: `updateThemeSchema`
- L75 â€” variÃ¡vel: `updateAccessSchema`
- L83 â€” variÃ¡vel: `updateIdentitySchema`
- L100 â€” parÃ¢metro: `identity`
- L100 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L107 â€” variÃ¡vel: `portalCategorySchema`
- L119 â€” variÃ¡vel: `updateCategoriesSchema`
- L125 â€” parÃ¢metro: `categories`
- L125 â€” parÃ¢metro: `ctx`
- L125 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L126 â€” variÃ¡vel: `seen`
- L127 â€” parÃ¢metro: `category`
- L127 â€” parÃ¢metro: `index`
- L127 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L128 â€” variÃ¡vel: `key`
- L138 â€” parÃ¢metro: `category`
- L138 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L149 â€” variÃ¡vel: `StatusModeSchema`
- L153 â€” variÃ¡vel: `portalStatusSchema`
- L175 â€” parÃ¢metro: `ctx`
- L175 â€” parÃ¢metro: `status`
- L175 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L185 â€” variÃ¡vel: `updateStatusesSchema`
- L191 â€” parÃ¢metro: `ctx`
- L191 â€” parÃ¢metro: `statuses`
- L191 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L192 â€” variÃ¡vel: `seenNames`
- L193 â€” parÃ¢metro: `index`
- L193 â€” parÃ¢metro: `status`
- L193 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L194 â€” variÃ¡vel: `nameKey`
- L222 â€” parÃ¢metro: `status`
- L222 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L238 â€” variÃ¡vel: `prioritizationWeightSchema`
- L244 â€” variÃ¡vel: `updatePrioritizationWeightsSchema`
- L252 â€” parÃ¢metro: `ctx`
- L252 â€” parÃ¢metro: `{ prioritizationWeights }`
- L252 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L253 â€” variÃ¡vel: `missing`
- L254 â€” parÃ¢metro: `criterion`
- L254 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L271 â€” variÃ¡vel: `assetUrlSchema`
- L277 â€” parÃ¢metro: `url`
- L277 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L281 â€” variÃ¡vel: `portalAssetsPatchSchema`
- L295 â€” parÃ¢metro: `assets`
- L295 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L300 â€” variÃ¡vel: `updateDuplicateDetectionSchema`

### [src/modules/portalConfig/portalConfig.service.ts](../src/modules/portalConfig/portalConfig.service.ts)

- L36 â€” retorno da funÃ§Ã£o: `assetsFromRow()`
- L90 â€” parÃ¢metro: `row`
- L90 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L90 â€” variÃ¡vel: `previousById`
- L91 â€” variÃ¡vel: `incomingIds`
- L92 â€” variÃ¡vel: `affected`
- L94 â€” variÃ¡vel: `after`
- L95 â€” variÃ¡vel: `before`
- L98 â€” variÃ¡vel: `before`
- L110 â€” variÃ¡vel: `[settings, themeRow, categories, statuses, criteria]`
- L118 â€” variÃ¡vel: `theme`
- L129 â€” parÃ¢metro: `c`
- L129 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L130 â€” variÃ¡vel: `key`
- L145 â€” parÃ¢metro: `trx`
- L145 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L148 â€” variÃ¡vel: `settings`
- L149 â€” variÃ¡vel: `previous`
- L174 â€” parÃ¢metro: `trx`
- L174 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L177 â€” variÃ¡vel: `settings`
- L178 â€” variÃ¡vel: `previous`
- L185 â€” variÃ¡vel: `updated`
- L186 â€” variÃ¡vel: `newValue`
- L212 â€” parÃ¢metro: `trx`
- L212 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L216 â€” variÃ¡vel: `themeRow`
- L217 â€” variÃ¡vel: `previousTheme`
- L218 â€” variÃ¡vel: `columns`
- L243 â€” parÃ¢metro: `trx`
- L243 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L246 â€” variÃ¡vel: `settings`
- L247 â€” variÃ¡vel: `previous`
- L251 â€” variÃ¡vel: `updated`
- L252 â€” variÃ¡vel: `newValue`
- L275 â€” parÃ¢metro: `trx`
- L275 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L278 â€” variÃ¡vel: `prevRows`
- L279 â€” variÃ¡vel: `previous`
- L285 â€” variÃ¡vel: `affectedIds`
- L288 â€” parÃ¢metro: `row`
- L288 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L289 â€” parÃ¢metro: `category`
- L289 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L290 â€” parÃ¢metro: `after`
- L290 â€” parÃ¢metro: `before`
- L290 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L295 â€” variÃ¡vel: `updatedRows`
- L296 â€” variÃ¡vel: `newValue`
- L319 â€” parÃ¢metro: `trx`
- L319 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L322 â€” variÃ¡vel: `prevRows`
- L323 â€” variÃ¡vel: `previous`
- L324 â€” parÃ¢metro: `st`
- L324 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L324 â€” variÃ¡vel: `prevById`
- L325 â€” parÃ¢metro: `s`
- L325 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L325 â€” variÃ¡vel: `incomingById`
- L327 â€” variÃ¡vel: `coreId`
- L328 â€” variÃ¡vel: `existing`
- L337 â€” variÃ¡vel: `incoming`
- L401 â€” variÃ¡vel: `affectedStatusIds`
- L404 â€” parÃ¢metro: `row`
- L404 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L405 â€” parÃ¢metro: `status`
- L405 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L406 â€” parÃ¢metro: `after`
- L406 â€” parÃ¢metro: `before`
- L406 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L414 â€” variÃ¡vel: `updatedRows`
- L415 â€” variÃ¡vel: `newValue`
- L438 â€” parÃ¢metro: `trx`
- L438 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L441 â€” variÃ¡vel: `prevRows`
- L442 â€” variÃ¡vel: `previous`
- L443 â€” parÃ¢metro: `c`
- L443 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L444 â€” variÃ¡vel: `key`
- L472 â€” parÃ¢metro: `trx`
- L472 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L475 â€” variÃ¡vel: `current`
- L484 â€” variÃ¡vel: `updated`

### [src/modules/prioritization/prioritization.controller.ts](../src/modules/prioritization/prioritization.controller.ts)

- L12 â€” variÃ¡vel: `id`
- L20 â€” variÃ¡vel: `protocolParamsSchema`
- L24 â€” variÃ¡vel: `listCriteria`
- L25 â€” variÃ¡vel: `response`
- L30 â€” variÃ¡vel: `evaluateScore`
- L31 â€” variÃ¡vel: `parsedParams`
- L36 â€” variÃ¡vel: `parsed`
- L42 â€” variÃ¡vel: `response`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L17 â€” variÃ¡vel: `row`
- L24 â€” variÃ¡vel: `row`
- L38 â€” variÃ¡vel: `scoreRounded`
- L57 â€” variÃ¡vel: `row`
- L72 â€” variÃ¡vel: `data`
- L82 â€” variÃ¡vel: `rows`
- L88 â€” variÃ¡vel: `row`

### [src/modules/prioritization/prioritization.router.ts](../src/modules/prioritization/prioritization.router.ts)

- L6 â€” variÃ¡vel: `prioritizationRoutes`

### [src/modules/prioritization/prioritization.schema.ts](../src/modules/prioritization/prioritization.schema.ts)

- L5 â€” variÃ¡vel: `noteSchema`
- L12 â€” variÃ¡vel: `criterionKeySchema`
- L24 â€” variÃ¡vel: `evaluateScoreSchema`
- L25 â€” parÃ¢metro: `notes`
- L25 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/prioritization/prioritization.service.ts](../src/modules/prioritization/prioritization.service.ts)

- L18 â€” variÃ¡vel: `rows`
- L19 â€” parÃ¢metro: `row`
- L19 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L49 â€” variÃ¡vel: `exists`
- L54 â€” variÃ¡vel: `assigneeUserId`
- L62 â€” variÃ¡vel: `criteria`
- L66 â€” variÃ¡vel: `score`
- L67 â€” variÃ¡vel: `classification`
- L75 â€” parÃ¢metro: `trx`
- L75 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L75 â€” variÃ¡vel: `evaluation`
- L76 â€” variÃ¡vel: `previous`
- L85 â€” variÃ¡vel: `row`
- L132 â€” parÃ¢metro: `row`
- L132 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L132 â€” variÃ¡vel: `validIds`
- L134 â€” parÃ¢metro: `row`
- L134 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L134 â€” variÃ¡vel: `missing`
- L136 â€” parÃ¢metro: `row`
- L136 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L136 â€” variÃ¡vel: `list`
- L140 â€” parÃ¢metro: `key`
- L140 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L140 â€” variÃ¡vel: `unknown`
- L148 â€” variÃ¡vel: `shown`
- L154 â€” variÃ¡vel: `somaPonderada`
- L155 â€” parÃ¢metro: `acc`
- L155 â€” parÃ¢metro: `row`
- L155 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L158 â€” parÃ¢metro: `acc`
- L158 â€” parÃ¢metro: `row`
- L158 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L158 â€” variÃ¡vel: `somaPesos`
- L169 â€” variÃ¡vel: `range`

### [src/modules/queue/mapping.controller.ts](../src/modules/queue/mapping.controller.ts)

- L13 â€” variÃ¡vel: `protocol`
- L28 â€” variÃ¡vel: `id`
- L36 â€” variÃ¡vel: `getMappingController`
- L37 â€” variÃ¡vel: `protocol`
- L42 â€” variÃ¡vel: `putMappingController`
- L43 â€” variÃ¡vel: `protocol`
- L47 â€” variÃ¡vel: `actor`
- L54 â€” variÃ¡vel: `parsed`
- L56 â€” variÃ¡vel: `{ message, fields }`
- L60 â€” variÃ¡vel: `response`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L82 â€” variÃ¡vel: `findMappingRequestContext`
- L86 â€” variÃ¡vel: `row`
- L125 â€” variÃ¡vel: `resolveMappingTarget`
- L135 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L147 â€” variÃ¡vel: `findMappingAssigneeCandidate`
- L155 â€” variÃ¡vel: `row`
- L174 â€” variÃ¡vel: `findCurrentMapping`
- L178 â€” variÃ¡vel: `row`
- L188 â€” variÃ¡vel: `findLatestOpenMapping`
- L192 â€” variÃ¡vel: `row`
- L202 â€” variÃ¡vel: `findMappingById`
- L207 â€” variÃ¡vel: `row`
- L221 â€” variÃ¡vel: `findMappingParticipants`
- L243 â€” variÃ¡vel: `resolveParticipantUsers`
- L251 â€” variÃ¡vel: `rows`
- L262 â€” parÃ¢metro: `id`
- L262 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L262 â€” variÃ¡vel: `invalid`
- L263 â€” parÃ¢metro: `r`
- L263 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L263 â€” variÃ¡vel: `row`
- L272 â€” parÃ¢metro: `row`
- L272 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L279 â€” variÃ¡vel: `insertMapping`
- L291 â€” variÃ¡vel: `[row]`
- L312 â€” variÃ¡vel: `updateMapping`
- L350 â€” variÃ¡vel: `clearRequestMappingAssignee`
- L363 â€” variÃ¡vel: `replaceMappingParticipants`
- L375 â€” parÃ¢metro: `participant`
- L375 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/queue/mapping.schemas.ts](../src/modules/queue/mapping.schemas.ts)

- L20 â€” variÃ¡vel: `participantIdSchema`
- L30 â€” parÃ¢metro: `value`
- L30 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L33 â€” parÃ¢metro: `value`
- L33 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L35 â€” variÃ¡vel: `mappingParticipantSchema`
- L41 â€” variÃ¡vel: `noDuplicateParticipants`
- L42 â€” variÃ¡vel: `seen`
- L44 â€” variÃ¡vel: `participant`
- L48 â€” variÃ¡vel: `key`
- L62 â€” variÃ¡vel: `mappingPayloadSchema`

### [src/modules/queue/mapping.service.ts](../src/modules/queue/mapping.service.ts)

- L43 â€” parÃ¢metro: `trx`
- L43 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L62 â€” variÃ¡vel: `date`
- L125 â€” parÃ¢metro: `participant`
- L125 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L157 â€” parÃ¢metro: `participant`
- L157 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L188 â€” variÃ¡vel: `textField`
- L189 â€” variÃ¡vel: `next`
- L190 â€” variÃ¡vel: `normalized`
- L237 â€” parÃ¢metro: `participant`
- L237 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L237 â€” variÃ¡vel: `userIds`
- L241 â€” variÃ¡vel: `usersById`
- L243 â€” parÃ¢metro: `participant`
- L243 â€” variÃ¡vel: `resolved`
- L248 â€” variÃ¡vel: `user`
- L255 â€” variÃ¡vel: `seenEmails`
- L256 â€” variÃ¡vel: `seenUserIds`
- L257 â€” variÃ¡vel: `participant`
- L258 â€” variÃ¡vel: `emailKey`
- L285 â€” variÃ¡vel: `getMappingService`
- L286 â€” variÃ¡vel: `context`
- L291 â€” variÃ¡vel: `mapping`
- L296 â€” variÃ¡vel: `[participants, assigneeCandidate]`
- L309 â€” variÃ¡vel: `upsertMappingService`
- L315 â€” parÃ¢metro: `trx`
- L315 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L318 â€” variÃ¡vel: `context`
- L357 â€” variÃ¡vel: `isAdmin`
- L358 â€” variÃ¡vel: `isRequestAssignee`
- L360 â€” variÃ¡vel: `isRequestMappingAssignee`
- L364 â€” variÃ¡vel: `mapping`
- L375 â€” variÃ¡vel: `previousProfessionalId`
- L386 â€” variÃ¡vel: `explicitDesignation`
- L387 â€” variÃ¡vel: `isNullOnCreate`
- L388 â€” variÃ¡vel: `designationAction`
- L390 â€” variÃ¡vel: `priorDesigneeUserId`
- L395 â€” variÃ¡vel: `isPriorMappingAssignee`
- L399 â€” variÃ¡vel: `canCreateByInheritance`
- L403 â€” variÃ¡vel: `isCurrentMappingAssignee`
- L407 â€” variÃ¡vel: `canDesignate`
- L408 â€” variÃ¡vel: `canEditContent`
- L413 â€” variÃ¡vel: `contentAction`
- L461 â€” variÃ¡vel: `candidate`
- L481 â€” variÃ¡vel: `currentValues`
- L482 â€” variÃ¡vel: `values`
- L484 â€” variÃ¡vel: `concluding`
- L494 â€” variÃ¡vel: `target`
- L525 â€” variÃ¡vel: `missing`
- L535 â€” variÃ¡vel: `resolvedParticipants`
- L542 â€” variÃ¡vel: `designationChanged`
- L581 â€” variÃ¡vel: `changeOrigin`
- L585 â€” variÃ¡vel: `previousAuditValues`
- L592 â€” variÃ¡vel: `nextAuditValues`
- L696 â€” parÃ¢metro: `participant`
- L696 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L703 â€” variÃ¡vel: `assigneeCandidate`

### [src/modules/queue/queue.controller.ts](../src/modules/queue/queue.controller.ts)

- L7 â€” variÃ¡vel: `getMetricsController`
- L8 â€” variÃ¡vel: `metrics`
- L13 â€” variÃ¡vel: `centralizedQueue`
- L14 â€” variÃ¡vel: `parsed`
- L20 â€” variÃ¡vel: `result`

### [src/modules/queue/queue.filters.ts](../src/modules/queue/queue.filters.ts)

- L14 â€” variÃ¡vel: `{ search, status, priority, assigneeId, unassigned, scopedUserId }`
- L17 â€” parÃ¢metro: `builder`
- L17 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L45 â€” parÃ¢metro: `builder`
- L45 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/queue/queue.repository.ts](../src/modules/queue/queue.repository.ts)

- L16 â€” variÃ¡vel: `IN_PROGRESS_STATUS_NAMES`
- L24 â€” variÃ¡vel: `fetchQueueMetrics`
- L25 â€” variÃ¡vel: `query`
- L43 â€” parÃ¢metro: `builder`
- L43 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L50 â€” variÃ¡vel: `result`
- L57 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L76 â€” variÃ¡vel: `findQueueRequests`
- L79 â€” variÃ¡vel: `{ limit, offset }`
- L81 â€” variÃ¡vel: `baseQuery`
- L100 â€” variÃ¡vel: `countQuery`
- L102 â€” variÃ¡vel: `itemsQuery`
- L119 â€” variÃ¡vel: `[countResult, items]`
- L120 â€” variÃ¡vel: `total`
- L125 â€” variÃ¡vel: `fetchAllAssignees`
- L126 â€” variÃ¡vel: `rows`

### [src/modules/queue/queue.router.ts](../src/modules/queue/queue.router.ts)

- L7 â€” variÃ¡vel: `queueRoutes`

### [src/modules/queue/queue.schemas.ts](../src/modules/queue/queue.schemas.ts)

- L5 â€” variÃ¡vel: `queueFilterShape`
- L25 â€” parÃ¢metro: `value`
- L25 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L38 â€” variÃ¡vel: `queueFilterQuerySchema`
- L50 â€” variÃ¡vel: `queueQuerySchema`

### [src/modules/queue/queue.service.ts](../src/modules/queue/queue.service.ts)

- L17 â€” variÃ¡vel: `resolveQueueScope`
- L20 â€” variÃ¡vel: `userId`
- L24 â€” variÃ¡vel: `getQueueMetricsService`
- L35 â€” variÃ¡vel: `listQueueService`
- L39 â€” variÃ¡vel: `{ page, pageSize, search, status, priority, assigneeId, unassigned }`
- L40 â€” variÃ¡vel: `offset`
- L42 â€” variÃ¡vel: `repoUnassigned`
- L43 â€” variÃ¡vel: `repoAssigneeId`
- L46 â€” variÃ¡vel: `[{ items, total }, assignees]`
- L60 â€” variÃ¡vel: `totalPages`
- L63 â€” variÃ¡vel: `effectivePage`
- L65 â€” parÃ¢metro: `item`
- L65 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L65 â€” variÃ¡vel: `formattedData`

### [src/modules/reports/reports.controller.ts](../src/modules/reports/reports.controller.ts)

- L9 â€” variÃ¡vel: `parsed`
- L19 â€” variÃ¡vel: `parsed`
- L25 â€” variÃ¡vel: `file`

### [src/modules/reports/reports.repository.ts](../src/modules/reports/reports.repository.ts)

- L8 â€” variÃ¡vel: `BUSINESS_TIME_ZONE`
- L9 â€” variÃ¡vel: `OPENED_MONTH_SQL`
- L112 â€” variÃ¡vel: `query`
- L140 â€” variÃ¡vel: `query`
- L159 â€” variÃ¡vel: `query`
- L174 â€” variÃ¡vel: `query`
- L188 â€” variÃ¡vel: `query`
- L202 â€” variÃ¡vel: `[statuses, categories, priorities]`
- L221 â€” variÃ¡vel: `query`

### [src/modules/reports/reports.router.ts](../src/modules/reports/reports.router.ts)

- L6 â€” variÃ¡vel: `reportsRoutes`

### [src/modules/reports/reports.schema.ts](../src/modules/reports/reports.schema.ts)

- L4 â€” variÃ¡vel: `optionalDate`
- L5 â€” variÃ¡vel: `optionalId`
- L7 â€” variÃ¡vel: `dashboardQuerySchema`
- L17 â€” parÃ¢metro: `query`
- L17 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/reports/reports.service.ts](../src/modules/reports/reports.service.ts)

- L12 â€” variÃ¡vel: `BUSINESS_TIME_ZONE`
- L13 â€” variÃ¡vel: `CSV_HEADERS`
- L28 â€” variÃ¡vel: `dateTimeFormatter`
- L38 â€” variÃ¡vel: `filenameDateFormatter`
- L46 â€” variÃ¡vel: `[summary, byStatus, byPriority, byCategory, openedOverTime, filterOptions]`
- L66 â€” parÃ¢metro: `item`
- L66 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L70 â€” parÃ¢metro: `item`
- L70 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L74 â€” parÃ¢metro: `item`
- L74 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L86 â€” parÃ¢metro: `item`
- L86 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L93 â€” parÃ¢metro: `item`
- L98 â€” parÃ¢metro: `item`
- L98 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L103 â€” parÃ¢metro: `item`
- L103 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L113 â€” variÃ¡vel: `date`
- L124 â€” variÃ¡vel: `record`
- L125 â€” variÃ¡vel: `assessment`
- L138 â€” variÃ¡vel: `raw`
- L139 â€” variÃ¡vel: `protectedValue`
- L163 â€” variÃ¡vel: `rows`
- L164 â€” variÃ¡vel: `lines`

### [src/modules/requests/requests.controller.ts](../src/modules/requests/requests.controller.ts)

- L28 â€” variÃ¡vel: `userId`
- L42 â€” variÃ¡vel: `getRequestsByProtocol`
- L43 â€” variÃ¡vel: `protocol`
- L45 â€” variÃ¡vel: `foundRequest`
- L53 â€” variÃ¡vel: `getTracking`
- L54 â€” variÃ¡vel: `response`
- L62 â€” variÃ¡vel: `getRequestDuplicates`
- L65 â€” variÃ¡vel: `response`
- L76 â€” variÃ¡vel: `getInternalRequestByProtocol`
- L80 â€” variÃ¡vel: `protocol`
- L82 â€” variÃ¡vel: `request`
- L89 â€” variÃ¡vel: `protocol`
- L103 â€” variÃ¡vel: `id`
- L113 â€” variÃ¡vel: `patchInternalRequestByProtocol`
- L117 â€” variÃ¡vel: `protocol`
- L119 â€” variÃ¡vel: `parsed`
- L121 â€” variÃ¡vel: `{ message, fields }`
- L125 â€” variÃ¡vel: `updated`
- L135 â€” variÃ¡vel: `postRequest`
- L149 â€” variÃ¡vel: `parsed`
- L153 â€” variÃ¡vel: `multerFiles`
- L154 â€” variÃ¡vel: `attachments`
- L156 â€” variÃ¡vel: `savedAttachments`
- L158 â€” variÃ¡vel: `response`
- L167 â€” variÃ¡vel: `getRequestsByEmail`
- L174 â€” variÃ¡vel: `parsed`
- L180 â€” variÃ¡vel: `requests`
- L192 â€” variÃ¡vel: `parsed`
- L198 â€” variÃ¡vel: `requests`
- L203 â€” variÃ¡vel: `getAssignees`
- L207 â€” variÃ¡vel: `patchAssignee`
- L208 â€” variÃ¡vel: `protocol`
- L210 â€” variÃ¡vel: `parsed`
- L215 â€” variÃ¡vel: `response`
- L225 â€” variÃ¡vel: `patchInternalAssignee`
- L226 â€” variÃ¡vel: `protocol`
- L228 â€” variÃ¡vel: `parsed`
- L233 â€” variÃ¡vel: `response`
- L243 â€” variÃ¡vel: `patchRequestStatus`
- L244 â€” variÃ¡vel: `protocol`
- L246 â€” variÃ¡vel: `parsed`
- L251 â€” variÃ¡vel: `response`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L40 â€” variÃ¡vel: `INITIAL_STATUS`
- L80 â€” variÃ¡vel: `email`
- L127 â€” variÃ¡vel: `row`
- L141 â€” variÃ¡vel: `requesterId`
- L164 â€” variÃ¡vel: `result`
- L168 â€” variÃ¡vel: `row`
- L185 â€” variÃ¡vel: `email`
- L186 â€” variÃ¡vel: `requestId`
- L188 â€” variÃ¡vel: `manualControls`
- L189 â€” variÃ¡vel: `processDocumentation`
- L190 â€” variÃ¡vel: `similarSolution`
- L191 â€” variÃ¡vel: `otherAreas`
- L192 â€” variÃ¡vel: `restrictedInfo`
- L194 â€” variÃ¡vel: `insertedRows`
- L253 â€” variÃ¡vel: `row`
- L272 â€” parÃ¢metro: `scheduledFor`
- L272 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L291 â€” parÃ¢metro: `attachment`
- L291 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L308 â€” parÃ¢metro: `trx`
- L308 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L309 â€” variÃ¡vel: `categoryId`
- L315 â€” variÃ¡vel: `statusId`
- L316 â€” variÃ¡vel: `requesterId`
- L317 â€” variÃ¡vel: `saved`
- L326 â€” variÃ¡vel: `email`
- L344 â€” variÃ¡vel: `row`
- L359 â€” variÃ¡vel: `PUBLIC_STATUS_SUMMARY_SQL`
- L362 â€” retorno da funÃ§Ã£o: `baseSummaryQuery()`
- L379 â€” parÃ¢metro: `builder`
- L379 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L389 â€” variÃ¡vel: `countRows`
- L395 â€” variÃ¡vel: `total`
- L397 â€” variÃ¡vel: `rows`
- L412 â€” parÃ¢metro: `row`
- L412 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L437 â€” variÃ¡vel: `response`
- L469 â€” variÃ¡vel: `meetingScheduledFor`
- L471 â€” variÃ¡vel: `meeting`
- L475 â€” variÃ¡vel: `openedAt`
- L516 â€” variÃ¡vel: `hasMapping`
- L518 â€” variÃ¡vel: `query`
- L546 â€” variÃ¡vel: `baseSelect`
- L613 â€” variÃ¡vel: `mappingSelect`
- L657 â€” variÃ¡vel: `row`
- L670 â€” variÃ¡vel: `ASSIGNABLE_PROFILES`
- L693 â€” variÃ¡vel: `numericId`
- L738 â€” variÃ¡vel: `hasMapping`
- L754 â€” variÃ¡vel: `query`
- L765 â€” variÃ¡vel: `row`
- L809 â€” variÃ¡vel: `statusId`
- L857 â€” variÃ¡vel: `hasMappingColumn`
- L874 â€” variÃ¡vel: `query`
- L885 â€” variÃ¡vel: `row`
- L910 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L975 â€” variÃ¡vel: `manualControls`
- L976 â€” variÃ¡vel: `processDocumentation`
- L977 â€” variÃ¡vel: `similarSolution`
- L978 â€” variÃ¡vel: `otherAreas`
- L979 â€” variÃ¡vel: `restrictedInfo`

### [src/modules/requests/requests.router.ts](../src/modules/requests/requests.router.ts)

- L26 â€” variÃ¡vel: `requestsRoutes`

### [src/modules/requests/requests.schema.ts](../src/modules/requests/requests.schema.ts)

- L15 â€” variÃ¡vel: `yesNoDetailSchema`
- L25 â€” variÃ¡vel: `requesterSchema`
- L34 â€” variÃ¡vel: `demandSchema`
- L45 â€” variÃ¡vel: `operationalSchema`
- L72 â€” variÃ¡vel: `complementarySchema`
- L80 â€” variÃ¡vel: `isRealCalendarDateTime`
- L81 â€” variÃ¡vel: `[datePart, timePart]`
- L82 â€” variÃ¡vel: `[year, month, day]`
- L83 â€” variÃ¡vel: `[hour = 0, minute = 0]`
- L86 â€” variÃ¡vel: `lastDay`
- L90 â€” variÃ¡vel: `createRequestPayloadSchema`
- L109 â€” parÃ¢metro: `preferences`
- L109 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L126 â€” variÃ¡vel: `todaySaoPauloYmd`
- L128 â€” variÃ¡vel: `desiredDeadlineUpdateSchema`
- L131 â€” parÃ¢metro: `value`
- L131 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L135 â€” variÃ¡vel: `operationalUpdateSchema`
- L141 â€” variÃ¡vel: `updateRequesterSchema`
- L143 â€” variÃ¡vel: `updateRequestPayloadSchema`
- L152 â€” variÃ¡vel: `listRequestsQuerySchema`
- L173 â€” variÃ¡vel: `listAuthenticatedRequestsQuerySchema`
- L175 â€” variÃ¡vel: `assignRequestSchema`
- L186 â€” variÃ¡vel: `analystIdSchema`
- L188 â€” variÃ¡vel: `assignAnalystSchema`
- L193 â€” parÃ¢metro: `ctx`
- L193 â€” parÃ¢metro: `data`
- L193 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L194 â€” variÃ¡vel: `hasAssignee`
- L195 â€” variÃ¡vel: `hasMapping`
- L214 â€” variÃ¡vel: `updateStatusSchema`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L78 â€” variÃ¡vel: `user`
- L91 â€” variÃ¡vel: `normalizedProtocol`
- L93 â€” variÃ¡vel: `found`
- L102 â€” variÃ¡vel: `identity`
- L111 â€” retorno da funÃ§Ã£o: `registerRequest()`
- L119 â€” variÃ¡vel: `payload`
- L125 â€” variÃ¡vel: `err`
- L135 â€” variÃ¡vel: `identity`
- L152 â€” variÃ¡vel: `email`
- L161 â€” variÃ¡vel: `normalizedEmail`
- L197 â€” parÃ¢metro: `value`
- L197 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L204 â€” variÃ¡vel: `request`
- L214 â€” variÃ¡vel: `assigneeUserId`
- L215 â€” variÃ¡vel: `mappingUserId`
- L216 â€” variÃ¡vel: `isAssignee`
- L222 â€” variÃ¡vel: `requestId`
- L223 â€” variÃ¡vel: `[attachments, schedulePreferences, evaluation]`
- L232 â€” variÃ¡vel: `meeting`
- L241 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L241 â€” variÃ¡vel: `pendingSummary`
- L243 â€” variÃ¡vel: `summary`
- L244 â€” variÃ¡vel: `correctionAlert`
- L245 â€” variÃ¡vel: `unreadRaw`
- L281 â€” variÃ¡vel: `openedAt`
- L282 â€” variÃ¡vel: `lastUpdate`
- L284 â€” variÃ¡vel: `assigneeUserId`
- L285 â€” variÃ¡vel: `mappingUserId`
- L287 â€” variÃ¡vel: `assignee`
- L296 â€” variÃ¡vel: `mappingAssignee`
- L361 â€” parÃ¢metro: `row`
- L361 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L365 â€” parÃ¢metro: `attachment`
- L365 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L391 â€” variÃ¡vel: `trimmed`
- L398 â€” variÃ¡vel: `record`
- L402 â€” variÃ¡vel: `{ __triage: _triage, observations: _obs, ...rest }`
- L427 â€” variÃ¡vel: `TRACKING_INVALID_IDENTITY`
- L437 â€” variÃ¡vel: `scheduledFor`
- L494 â€” variÃ¡vel: `openedAt`
- L513 â€” variÃ¡vel: `requestId`
- L514 â€” variÃ¡vel: `[attachments, schedulePreferences]`
- L519 â€” variÃ¡vel: `meeting`
- L520 â€” variÃ¡vel: `complementary`
- L523 â€” variÃ¡vel: `{ impacts, ...base }`
- L542 â€” parÃ¢metro: `preference`
- L542 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L547 â€” parÃ¢metro: `attachment`
- L547 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L566 â€” variÃ¡vel: `requesterUserId`
- L580 â€” variÃ¡vel: `normalizedProtocol`
- L612 â€” variÃ¡vel: `row`
- L623 â€” variÃ¡vel: `mode`
- L629 â€” variÃ¡vel: `identity`
- L636 â€” variÃ¡vel: `row`
- L638 â€” variÃ¡vel: `nameOk`
- L640 â€” variÃ¡vel: `emailOk`
- L661 â€” variÃ¡vel: `access`
- L679 â€” variÃ¡vel: `access`
- L755 â€” variÃ¡vel: `request`
- L766 â€” variÃ¡vel: `professional`
- L767 â€” variÃ¡vel: `canEdit`
- L774 â€” parÃ¢metro: `trx`
- L774 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L803 â€” variÃ¡vel: `RN010_ELIGIBLE_SCREENING`
- L811 â€” variÃ¡vel: `candidate`
- L833 â€” variÃ¡vel: `candidate`
- L854 â€” variÃ¡vel: `request`
- L869 â€” variÃ¡vel: `assignee`
- L874 â€” variÃ¡vel: `previousId`
- L875 â€” variÃ¡vel: `nextId`
- L878 â€” parÃ¢metro: `c`
- L878 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L881 â€” variÃ¡vel: `auditNext`
- L882 â€” variÃ¡vel: `auditPrev`
- L885 â€” variÃ¡vel: `action`
- L887 â€” variÃ¡vel: `shouldAdvanceStatus`
- L892 â€” parÃ¢metro: `trx`
- L892 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L935 â€” variÃ¡vel: `request`
- L950 â€” variÃ¡vel: `hasAssignee`
- L951 â€” variÃ¡vel: `hasMapping`
- L954 â€” variÃ¡vel: `raw`
- L956 â€” variÃ¡vel: `previous`
- L957 â€” variÃ¡vel: `auditPrev`
- L960 â€” parÃ¢metro: `trx`
- L960 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L977 â€” variÃ¡vel: `resolved`
- L978 â€” variÃ¡vel: `previous`
- L979 â€” variÃ¡vel: `auditPrev`
- L982 â€” variÃ¡vel: `previousMapping`
- L983 â€” variÃ¡vel: `auditPrevMapping`
- L986 â€” variÃ¡vel: `action`
- L987 â€” variÃ¡vel: `shouldAdvance`
- L990 â€” parÃ¢metro: `trx`
- L990 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L1039 â€” variÃ¡vel: `raw`
- L1041 â€” variÃ¡vel: `previous`
- L1042 â€” variÃ¡vel: `auditPrev`
- L1045 â€” parÃ¢metro: `trx`
- L1045 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L1062 â€” variÃ¡vel: `resolved`
- L1063 â€” variÃ¡vel: `previous`
- L1064 â€” variÃ¡vel: `auditPrev`
- L1067 â€” variÃ¡vel: `previousAssignee`
- L1068 â€” variÃ¡vel: `auditPrevAssignee`
- L1071 â€” variÃ¡vel: `action`
- L1072 â€” parÃ¢metro: `trx`
- L1072 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L1121 â€” variÃ¡vel: `isTriageAssignee`
- L1123 â€” variÃ¡vel: `isMappingAssignee`
- L1149 â€” parÃ¢metro: `trx`
- L1149 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L1170 â€” variÃ¡vel: `request`
- L1175 â€” variÃ¡vel: `target`
- L1180 â€” variÃ¡vel: `isAdmin`
- L1194 â€” variÃ¡vel: `isAssignee`
- L1196 â€” variÃ¡vel: `isMappingAssignee`
- L1199 â€” variÃ¡vel: `isAnalystAssignee`
- L1265 â€” variÃ¡vel: `changeOrigin`
- L1267 â€” parÃ¢metro: `trx`
- L1267 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L1267 â€” variÃ¡vel: `{ lastUpdate, committed }`
- L1268 â€” variÃ¡vel: `persistedAt`
- L1280 â€” variÃ¡vel: `auditId`
- L1298 â€” variÃ¡vel: `requesterUserId`
- L1300 â€” variÃ¡vel: `committedNotifications`

### [src/modules/requests/statusTransition.ts](../src/modules/requests/statusTransition.ts)

- L32 â€” variÃ¡vel: `lastTechnicalMessage`
- L41 â€” variÃ¡vel: `query`
- L45 â€” variÃ¡vel: `rows`
- L46 â€” variÃ¡vel: `row`

### [src/modules/requests/triage/triage.controller.ts](../src/modules/requests/triage/triage.controller.ts)

- L9 â€” variÃ¡vel: `protocolParamsSchema`
- L18 â€” variÃ¡vel: `id`
- L32 â€” variÃ¡vel: `parsed`
- L40 â€” variÃ¡vel: `getTriage`
- L41 â€” variÃ¡vel: `protocol`
- L42 â€” variÃ¡vel: `actor`
- L44 â€” variÃ¡vel: `triage`
- L49 â€” variÃ¡vel: `saveTriage`
- L50 â€” variÃ¡vel: `protocol`
- L51 â€” variÃ¡vel: `actor`
- L53 â€” variÃ¡vel: `parsed`
- L55 â€” variÃ¡vel: `{ message, fields }`
- L59 â€” variÃ¡vel: `triage`

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

- L71 â€” variÃ¡vel: `TRIAGE_COLUMNS`
- L124 â€” variÃ¡vel: `row`
- L154 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L165 â€” variÃ¡vel: `raw`
- L212 â€” variÃ¡vel: `updatedRows`
- L280 â€” parÃ¢metro: `trx`
- L280 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/requests/triage/triage.router.ts](../src/modules/requests/triage/triage.router.ts)

- L6 â€” variÃ¡vel: `triageRoutes`

### [src/modules/requests/triage/triage.schema.ts](../src/modules/requests/triage/triage.schema.ts)

- L33 â€” variÃ¡vel: `triageChoice`
- L35 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L35 â€” variÃ¡vel: `textField`
- L42 â€” variÃ¡vel: `createTriagePayloadSchema`
- L81 â€” parÃ¢metro: `ctx`
- L81 â€” parÃ¢metro: `value`
- L81 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/modules/requests/triage/triage.service.ts](../src/modules/requests/triage/triage.service.ts)

- L28 â€” parÃ¢metro: `trx`
- L28 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L44 â€” variÃ¡vel: `request`
- L51 â€” variÃ¡vel: `canAccess`
- L66 â€” variÃ¡vel: `request`
- L88 â€” variÃ¡vel: `canAccess`
- L103 â€” variÃ¡vel: `exitStatus`
- L124 â€” variÃ¡vel: `categoryName`
- L126 â€” variÃ¡vel: `newCategory`

### [src/modules/users/users.controller.ts](../src/modules/users/users.controller.ts)

- L18 â€” variÃ¡vel: `id`
- L25 â€” variÃ¡vel: `getUserMetrics`
- L26 â€” variÃ¡vel: `metrics`
- L31 â€” variÃ¡vel: `listAnalysts`
- L32 â€” variÃ¡vel: `analysts`
- L36 â€” variÃ¡vel: `listUsers`
- L37 â€” variÃ¡vel: `parsed`
- L43 â€” variÃ¡vel: `users`
- L48 â€” variÃ¡vel: `createUser`
- L49 â€” variÃ¡vel: `parsed`
- L52 â€” variÃ¡vel: `{ message, fields }`
- L56 â€” variÃ¡vel: `created`
- L61 â€” variÃ¡vel: `updateUser`
- L62 â€” variÃ¡vel: `parsed`
- L65 â€” variÃ¡vel: `{ message, fields }`
- L69 â€” variÃ¡vel: `updated`
- L79 â€” variÃ¡vel: `getUser`
- L80 â€” variÃ¡vel: `user`
- L85 â€” variÃ¡vel: `changeUserStatus`
- L86 â€” variÃ¡vel: `parsed`
- L92 â€” variÃ¡vel: `updated`
- L102 â€” variÃ¡vel: `resetUserPassword`
- L103 â€” variÃ¡vel: `reset`
- L112 â€” variÃ¡vel: `getMyProfile`
- L113 â€” variÃ¡vel: `profile`
- L124 â€” variÃ¡vel: `updateMyProfile`
- L145 â€” variÃ¡vel: `rawReq`
- L162 â€” variÃ¡vel: `parsed`
- L167 â€” variÃ¡vel: `updated`

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

- L27 â€” variÃ¡vel: `row`
- L57 â€” variÃ¡vel: `PROFESSIONAL_PROFILES`
- L92 â€” variÃ¡vel: `inserted`
- L102 â€” variÃ¡vel: `row`
- L136 â€” variÃ¡vel: `corporateEmail`
- L140 â€” variÃ¡vel: `hasRequester`
- L201 â€” variÃ¡vel: `user`
- L208 â€” variÃ¡vel: `[requester, professional]`
- L236 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L269 â€” variÃ¡vel: `updated`
- L280 â€” variÃ¡vel: `adopted`
- L317 â€” variÃ¡vel: `specialties`
- L318 â€” variÃ¡vel: `attendedCategoryIds`
- L321 â€” variÃ¡vel: `updated`
- L359 â€” retorno da funÃ§Ã£o: `baseQuery()`
- L362 â€” parÃ¢metro: `builder`
- L362 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L367 â€” variÃ¡vel: `escapedSearch`
- L368 â€” parÃ¢metro: `inner`
- L368 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L378 â€” variÃ¡vel: `countRows`
- L381 â€” variÃ¡vel: `total`
- L383 â€” variÃ¡vel: `rows`
- L400 â€” parÃ¢metro: `row`
- L400 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L423 â€” variÃ¡vel: `updated`
- L444 â€” variÃ¡vel: `updated`
- L473 â€” variÃ¡vel: `updated`
- L496 â€” variÃ¡vel: `rows`
- L506 â€” parÃ¢metro: `builder`
- L506 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L522 â€” variÃ¡vel: `categoryMap`
- L523 â€” variÃ¡vel: `categories`
- L526 â€” variÃ¡vel: `cat`
- L534 â€” variÃ¡vel: `professionalIds`
- L535 â€” parÃ¢metro: `r`
- L535 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L536 â€” parÃ¢metro: `id`
- L537 â€” variÃ¡vel: `counts`
- L542 â€” variÃ¡vel: `countByProfessional`
- L543 â€” variÃ¡vel: `c`
- L547 â€” parÃ¢metro: `row`
- L547 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L550 â€” variÃ¡vel: `part`
- L551 â€” variÃ¡vel: `id`
- L553 â€” variÃ¡vel: `name`
- L574 â€” variÃ¡vel: `fetchUserMetrics`
- L575 â€” variÃ¡vel: `result`
- L616 â€” variÃ¡vel: `next`
- L634 â€” variÃ¡vel: `anon`
- L668 â€” retorno da funÃ§Ã£o: `findRequesterByUserId()`

### [src/modules/users/users.router.ts](../src/modules/users/users.router.ts)

- L18 â€” variÃ¡vel: `usersRoutes`

### [src/modules/users/users.schema.ts](../src/modules/users/users.schema.ts)

- L14 â€” variÃ¡vel: `professionalSchema`
- L24 â€” variÃ¡vel: `PROFESSIONAL_ROLE`
- L26 â€” variÃ¡vel: `requesterSchema`
- L33 â€” variÃ¡vel: `createUserSchema`
- L41 â€” parÃ¢metro: `ctx`
- L41 â€” parÃ¢metro: `value`
- L41 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L42 â€” variÃ¡vel: `isAnalyst`
- L59 â€” variÃ¡vel: `listUsersQuerySchema`
- L81 â€” variÃ¡vel: `requesterPatchSchema`
- L88 â€” variÃ¡vel: `changeUserStatusSchema`
- L92 â€” variÃ¡vel: `updateUserSchema`
- L105 â€” parÃ¢metro: `ctx`
- L105 â€” parÃ¢metro: `value`
- L105 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L107 â€” variÃ¡vel: `isAnalyst`

### [src/modules/users/users.service.ts](../src/modules/users/users.service.ts)

- L35 â€” variÃ¡vel: `AVATAR_DIR`
- L36 â€” variÃ¡vel: `ROLE_ANALYST`
- L38 â€” variÃ¡vel: `CHANGE_ORIGIN_ADMIN`
- L47 â€” variÃ¡vel: `id`
- L70 â€” variÃ¡vel: `profileId`
- L83 â€” variÃ¡vel: `getUserMetrics`
- L95 â€” variÃ¡vel: `profileId`
- L103 â€” variÃ¡vel: `temporaryPassword`
- L104 â€” variÃ¡vel: `passwordHash`
- L111 â€” parÃ¢metro: `trx`
- L111 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L112 â€” variÃ¡vel: `created`
- L125 â€” variÃ¡vel: `professional`
- L148 â€” variÃ¡vel: `error`
- L177 â€” variÃ¡vel: `id`
- L183 â€” variÃ¡vel: `user`
- L192 â€” parÃ¢metro: `trx`
- L192 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L215 â€” variÃ¡vel: `id`
- L221 â€” variÃ¡vel: `user`
- L228 â€” variÃ¡vel: `temporaryPassword`
- L229 â€” variÃ¡vel: `passwordHash`
- L233 â€” parÃ¢metro: `trx`
- L233 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L282 â€” variÃ¡vel: `row`
- L336 â€” variÃ¡vel: `user`
- L342 â€” variÃ¡vel: `snapshot`
- L343 â€” variÃ¡vel: `previousValue`
- L350 â€” parÃ¢metro: `trx`
- L350 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L362 â€” variÃ¡vel: `changesAdministrativeFields`
- L397 â€” variÃ¡vel: `url`
- L400 â€” variÃ¡vel: `url`
- L428 â€” variÃ¡vel: `saved`
- L429 â€” variÃ¡vel: `attachment`
- L437 â€” variÃ¡vel: `key`
- L438 â€” variÃ¡vel: `storagePath`
- L439 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L456 â€” variÃ¡vel: `id`
- L462 â€” variÃ¡vel: `target`
- L467 â€” variÃ¡vel: `isTargetAdmin`
- L468 â€” variÃ¡vel: `hasNonRequesterPatch`
- L481 â€” variÃ¡vel: `pid`
- L485 â€” variÃ¡vel: `role`
- L490 â€” variÃ¡vel: `finalRoleName`
- L491 â€” variÃ¡vel: `isFinalAnalyst`
- L492 â€” variÃ¡vel: `wasAnalyst`
- L510 â€” variÃ¡vel: `before`
- L513 â€” parÃ¢metro: `trx`
- L513 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L523 â€” variÃ¡vel: `fullName`
- L524 â€” variÃ¡vel: `corporateEmail`
- L537 â€” variÃ¡vel: `fullName`
- L538 â€” variÃ¡vel: `corporateEmail`
- L558 â€” variÃ¡vel: `error`
- L565 â€” variÃ¡vel: `updated`
- L576 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/router.ts](../src/router.ts)

- L17 â€” variÃ¡vel: `router`

### [src/server.ts](../src/server.ts)

- L6 â€” variÃ¡vel: `PORT`
- L9 â€” parÃ¢metro: `e`
- L9 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L11 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/audit/auditCatalog.ts](../src/shared/audit/auditCatalog.ts)

- L13 â€” variÃ¡vel: `auditCatalog`
- L88 â€” parÃ¢metro: `action`
- L88 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/audit/auditLogger.ts](../src/shared/audit/auditLogger.ts)

- L66 â€” variÃ¡vel: `rows`
- L81 â€” variÃ¡vel: `row`

### [src/shared/audit/statusAuditActions.ts](../src/shared/audit/statusAuditActions.ts)

- L7 â€” variÃ¡vel: `STATUS_AUDIT_ACTIONS`
- L16 â€” parÃ¢metro: `action`
- L16 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/catalog/fieldCatalog.ts](../src/shared/catalog/fieldCatalog.ts)

- L6 â€” variÃ¡vel: `FIELD_KEYS`
- L162 â€” variÃ¡vel: `value`
- L164 â€” variÃ¡vel: `date`

### [src/shared/errors/AppError.ts](../src/shared/errors/AppError.ts)

- L5 â€” parÃ¢metro: `statusCode`

### [src/shared/middleware/accessMode.ts](../src/shared/middleware/accessMode.ts)

- L19 â€” retorno da funÃ§Ã£o: `requireAccessMode()`
- L27 â€” variÃ¡vel: `error`

### [src/shared/middleware/auth.ts](../src/shared/middleware/auth.ts)

- L9 â€” variÃ¡vel: `{ JsonWebTokenError, NotBeforeError, TokenExpiredError }`
- L10 â€” variÃ¡vel: `COOKIE_NAME`
- L25 â€” variÃ¡vel: `token`
- L35 â€” variÃ¡vel: `userState`
- L47 â€” variÃ¡vel: `scope`
- L54 â€” variÃ¡vel: `isPendingChangeAllowedRoute`
- L66 â€” variÃ¡vel: `tokenPasswordChangedAt`
- L67 â€” variÃ¡vel: `currentPasswordChangedAt`
- L87 â€” variÃ¡vel: `error`

### [src/shared/middleware/dualAuth.ts](../src/shared/middleware/dualAuth.ts)

- L24 â€” variÃ¡vel: `hasCookie`
- L31 â€” variÃ¡vel: `identity`

### [src/shared/middleware/errorHandler.ts](../src/shared/middleware/errorHandler.ts)

- L25 â€” variÃ¡vel: `fields`
- L34 â€” variÃ¡vel: `maybeHttp`
- L35 â€” variÃ¡vel: `statusCode`

### [src/shared/middleware/rateLimit.ts](../src/shared/middleware/rateLimit.ts)

- L7 â€” retorno da funÃ§Ã£o: `createRateLimiter()`
- L8 â€” variÃ¡vel: `{ windowMs, limit, keyGenerator }`
- L9 â€” variÃ¡vel: `buckets`
- L12 â€” variÃ¡vel: `normalized`
- L13 â€” variÃ¡vel: `now`
- L14 â€” variÃ¡vel: `arr`
- L15 â€” parÃ¢metro: `t`
- L15 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L15 â€” variÃ¡vel: `recent`

### [src/shared/middleware/requireRole.ts](../src/shared/middleware/requireRole.ts)

- L9 â€” retorno da funÃ§Ã£o: `requireRole()`
- L21 â€” variÃ¡vel: `expected`

### [src/shared/middleware/upload.ts](../src/shared/middleware/upload.ts)

- L6 â€” variÃ¡vel: `ALLOWED_MIMES`
- L14 â€” variÃ¡vel: `ALLOWED_EXTENSIONS`
- L16 â€” variÃ¡vel: `MAX_FILE_SIZE_BYTES`
- L17 â€” variÃ¡vel: `MAX_ATTACHMENT_COUNT`
- L18 â€” variÃ¡vel: `MAX_FIELD_SIZE_BYTES`
- L20 â€” variÃ¡vel: `upload`
- L27 â€” parÃ¢metro: `_req`
- L27 â€” parÃ¢metro: `cb`
- L27 â€” parÃ¢metro: `file`
- L27 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L28 â€” variÃ¡vel: `extension`
- L43 â€” variÃ¡vel: `multerFields`
- L57 â€” parÃ¢metro: `err`
- L57 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/middleware/uploadAssets.ts](../src/shared/middleware/uploadAssets.ts)

- L58 â€” parÃ¢metro: `r`
- L58 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L58 â€” variÃ¡vel: `MAX_FILE_SIZE`
- L59 â€” variÃ¡vel: `MAX_FIELD_SIZE`
- L61 â€” variÃ¡vel: `upload`
- L69 â€” parÃ¢metro: `_req`
- L69 â€” parÃ¢metro: `cb`
- L69 â€” parÃ¢metro: `file`
- L69 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L70 â€” variÃ¡vel: `rules`
- L76 â€” variÃ¡vel: `ext`
- L101 â€” variÃ¡vel: `multerFields`
- L125 â€” parÃ¢metro: `err`
- L125 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L132 â€” variÃ¡vel: `message`
- L133 â€” variÃ¡vel: `statusCode`
- L148 â€” variÃ¡vel: `files`
- L154 â€” variÃ¡vel: `[fieldName, fileArray]`
- L155 â€” variÃ¡vel: `rules`
- L158 â€” variÃ¡vel: `file`
- L160 â€” variÃ¡vel: `maxMb`

### [src/shared/middleware/uploadAvatar.ts](../src/shared/middleware/uploadAvatar.ts)

- L14 â€” variÃ¡vel: `avatarRules`
- L20 â€” variÃ¡vel: `MAX_FIELD_SIZE`
- L22 â€” variÃ¡vel: `upload`
- L30 â€” parÃ¢metro: `_req`
- L30 â€” parÃ¢metro: `cb`
- L30 â€” parÃ¢metro: `file`
- L30 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L36 â€” variÃ¡vel: `ext`
- L61 â€” variÃ¡vel: `single`
- L70 â€” parÃ¢metro: `err`
- L70 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L77 â€” variÃ¡vel: `message`
- L78 â€” variÃ¡vel: `statusCode`

### [src/shared/notifications/emitNotification.ts](../src/shared/notifications/emitNotification.ts)

- L32 â€” variÃ¡vel: `parsed`
- L38 â€” variÃ¡vel: `data`
- L39 â€” variÃ¡vel: `recipients`
- L40 â€” parÃ¢metro: `userId`
- L40 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L45 â€” variÃ¡vel: `recipientUserId`
- L46 â€” variÃ¡vel: `channel`
- L47 â€” variÃ¡vel: `delivery`

### [src/shared/notifications/inAppNotificationChannel.ts](../src/shared/notifications/inAppNotificationChannel.ts)

- L25 â€” variÃ¡vel: `rows`
- L37 â€” variÃ¡vel: `row`

### [src/shared/notifications/notificationEmitter.ts](../src/shared/notifications/notificationEmitter.ts)

- L4 â€” variÃ¡vel: `NOTIFICATIONS_COMMITTED`
- L15 â€” variÃ¡vel: `emitter`
- L23 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L27 â€” variÃ¡vel: `idsByUser`
- L29 â€” variÃ¡vel: `notification`
- L30 â€” variÃ¡vel: `ids`
- L39 â€” variÃ¡vel: `[userId, notificationIds]`

### [src/shared/notifications/notificationEvents.ts](../src/shared/notifications/notificationEvents.ts)

- L11 â€” variÃ¡vel: `statusChangedPayloadSchema`
- L20 â€” variÃ¡vel: `notificationPayloadSchema`
- L25 â€” variÃ¡vel: `statusChangedEventSchema`
- L40 â€” variÃ¡vel: `notificationEventSchema`

### [src/shared/protocol/generateProtocol.ts](../src/shared/protocol/generateProtocol.ts)

- L4 â€” variÃ¡vel: `ALPHABET`
- L5 â€” variÃ¡vel: `CODE_LENGTH`
- L6 â€” variÃ¡vel: `CODE_BITS`
- L7 â€” variÃ¡vel: `HALF_BITS`
- L8 â€” variÃ¡vel: `HALF_MASK`
- L9 â€” variÃ¡vel: `DOMAIN`
- L10 â€” variÃ¡vel: `ROUNDS`
- L15 â€” variÃ¡vel: `digest`
- L18 â€” variÃ¡vel: `chunk`
- L23 â€” variÃ¡vel: `left`
- L24 â€” variÃ¡vel: `right`
- L26 â€” variÃ¡vel: `round`
- L27 â€” variÃ¡vel: `nextLeft`
- L28 â€” variÃ¡vel: `nextRight`
- L37 â€” variÃ¡vel: `code`
- L38 â€” variÃ¡vel: `index`
- L39 â€” variÃ¡vel: `shift`
- L40 â€” variÃ¡vel: `charIndex`
- L50 â€” variÃ¡vel: `value`
- L56 â€” variÃ¡vel: `code`

### [src/shared/storage/fileStorage.ts](../src/shared/storage/fileStorage.ts)

- L22 â€” variÃ¡vel: `dir`
- L27 â€” variÃ¡vel: `i`
- L28 â€” variÃ¡vel: `file`
- L30 â€” variÃ¡vel: `prefix`
- L31 â€” variÃ¡vel: `filename`
- L32 â€” variÃ¡vel: `storagePath`
- L42 â€” variÃ¡vel: `err`
- L52 â€” parÃ¢metro: `attachment`
- L52 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/types/criteria.ts](../src/shared/types/criteria.ts)

- L22 â€” parÃ¢metro: `[key, id]`
- L22 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/types/portalConfig.ts](../src/shared/types/portalConfig.ts)

- L34 â€” variÃ¡vel: `ASSET_KEYS`
- L56 â€” variÃ¡vel: `THEME_TOKEN_KEYS`
- L123 â€” variÃ¡vel: `STATUS_MODES`
- L155 â€” variÃ¡vel: `PRIORITIZATION_CRITERIA`

### [src/shared/types/requests.ts](../src/shared/types/requests.ts)

- L10 â€” variÃ¡vel: `REQUEST_PRIORITIES`
- L21 â€” variÃ¡vel: `TERMINAL_STATUSES`

### [src/shared/types/role.ts](../src/shared/types/role.ts)

- L1 â€” variÃ¡vel: `ROLES`

### [src/shared/types/status.ts](../src/shared/types/status.ts)

- L10 â€” variÃ¡vel: `STATUS_IDS`
- L28 â€” variÃ¡vel: `CORE_STATUS_IDS`

### [src/shared/types/systemTheme.ts](../src/shared/types/systemTheme.ts)

- L2 â€” variÃ¡vel: `STATUS_TONES`
- L6 â€” variÃ¡vel: `THEME_TOKEN_KEYS`

### [src/shared/utils/date.ts](../src/shared/utils/date.ts)

- L13 â€” variÃ¡vel: `date`
- L32 â€” variÃ¡vel: `date`
- L38 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L38 â€” variÃ¡vel: `pad`
- L49 â€” variÃ¡vel: `date`
- L69 â€” variÃ¡vel: `year`
- L70 â€” variÃ¡vel: `month`
- L71 â€” variÃ¡vel: `day`
- L81 â€” variÃ¡vel: `year`
- L82 â€” variÃ¡vel: `month`
- L83 â€” variÃ¡vel: `day`
- L84 â€” variÃ¡vel: `hours`
- L85 â€” variÃ¡vel: `minutes`

### [src/shared/utils/describeFailure.ts](../src/shared/utils/describeFailure.ts)

- L9 â€” variÃ¡vel: `MAX_DESCRIPTION_LENGTH`
- L40 â€” variÃ¡vel: `{ code }`
- L54 â€” variÃ¡vel: `record`
- L55 â€” variÃ¡vel: `message`
- L56 â€” variÃ¡vel: `name`
- L57 â€” variÃ¡vel: `code`
- L67 â€” variÃ¡vel: `sanitized`
- L70 â€” variÃ¡vel: `separatorIndex`
- L72 â€” variÃ¡vel: `head`
- L73 â€” variÃ¡vel: `tail`
- L75 â€” parÃ¢metro: `pattern`
- L75 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L80 â€” variÃ¡vel: `pattern`
- L84 â€” variÃ¡vel: `[pattern, replacement]`
- L98 â€” variÃ¡vel: `details`
- L108 â€” variÃ¡vel: `name`
- L109 â€” variÃ¡vel: `code`
- L110 â€” variÃ¡vel: `message`
- L111 â€” variÃ¡vel: `prefix`

### [src/shared/utils/ensureDefaultAssets.ts](../src/shared/utils/ensureDefaultAssets.ts)

- L19 â€” variÃ¡vel: `uploadRoot`
- L20 â€” variÃ¡vel: `assetsRootCandidates`
- L30 â€” variÃ¡vel: `p`
- L46 â€” variÃ¡vel: `[srcName, destRel]`
- L47 â€” variÃ¡vel: `src`
- L48 â€” variÃ¡vel: `dest`
- L58 â€” variÃ¡vel: `e`
- L66 â€” variÃ¡vel: `destToColumn`
- L76 â€” variÃ¡vel: `[, destRel]`
- L77 â€” variÃ¡vel: `column`
- L79 â€” variÃ¡vel: `url`
- L81 â€” variÃ¡vel: `hasCol`
- L85 â€” parÃ¢metro: `qb`
- L85 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L89 â€” variÃ¡vel: `e`

### [src/shared/utils/json.ts](../src/shared/utils/json.ts)

- L8 â€” parÃ¢metro: `_`
- L8 â€” parÃ¢metro: `v`
- L8 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L11 â€” parÃ¢metro: `[a]`
- L11 â€” parÃ¢metro: `[b]`
- L11 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/utils/jwtUtil.ts](../src/shared/utils/jwtUtil.ts)

- L7 â€” variÃ¡vel: `{ sign, verify }`
- L23 â€” variÃ¡vel: `secret`
- L24 â€” variÃ¡vel: `expiresIn`
- L34 â€” variÃ¡vel: `secret`
- L40 â€” variÃ¡vel: `decoded`
- L54 â€” variÃ¡vel: `scope`

### [src/shared/utils/passwordHandler.ts](../src/shared/utils/passwordHandler.ts)

- L7 â€” variÃ¡vel: `salt`
- L9 â€” variÃ¡vel: `hashedPassword`
- L19 â€” variÃ¡vel: `match`
- L31 â€” parÃ¢metro: `length`

### [src/shared/utils/requesterIdentity.ts](../src/shared/utils/requesterIdentity.ts)

- L1 â€” variÃ¡vel: `EMAIL_PATTERN`
- L9 â€” variÃ¡vel: `obj`
- L12 â€” variÃ¡vel: `name`
- L13 â€” variÃ¡vel: `email`

### [src/shared/utils/roleUtils.ts](../src/shared/utils/roleUtils.ts)

- L15 â€” variÃ¡vel: `role`

### [src/shared/validation/fieldSchemas.ts](../src/shared/validation/fieldSchemas.ts)

- L3 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L3 â€” variÃ¡vel: `ptNumber`
- L5 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L5 â€” variÃ¡vel: `requiredString`
- L12 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L12 â€” variÃ¡vel: `optionalString`
- L17 â€” parÃ¢metro: `value`
- L17 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L20 â€” variÃ¡vel: `emailSchema`
- L27 â€” variÃ¡vel: `passwordSchema`
- L30 â€” parÃ¢metro: `value`
- L30 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L32 â€” variÃ¡vel: `TEXT_PATTERN`
- L38 â€” variÃ¡vel: `PROFILE_AREA_MAX_LENGTH`
- L39 â€” variÃ¡vel: `PROFILE_DEPARTMENT_MAX_LENGTH`
- L40 â€” variÃ¡vel: `PROFILE_MANAGER_MAX_LENGTH`
- L41 â€” variÃ¡vel: `PROFILE_ADDITIONAL_CONTACT_MAX_LENGTH`
- L43 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L43 â€” variÃ¡vel: `requiredText`
- L44 â€” parÃ¢metro: `value`
- L44 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L48 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L48 â€” variÃ¡vel: `optionalText`
- L53 â€” parÃ¢metro: `value`
- L53 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L56 â€” parÃ¢metro: `value`
- L56 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L59 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L59 â€” variÃ¡vel: `nullableOptionalString`
- L66 â€” parÃ¢metro: `value`
- L66 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`

### [src/shared/validation/zodErrors.ts](../src/shared/validation/zodErrors.ts)

- L11 â€” variÃ¡vel: `MAX_PATH_LENGTH`
- L28 â€” variÃ¡vel: `isMissing`
- L34 â€” variÃ¡vel: `match`
- L35 â€” variÃ¡vel: `translated`
- L41 â€” variÃ¡vel: `raw`
- L46 â€” variÃ¡vel: `key`
- L53 â€” parÃ¢metro: `issue`
- L53 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L62 â€” variÃ¡vel: `seen`
- L66 â€” variÃ¡vel: `missingFields`
- L67 â€” parÃ¢metro: `issue`
- L67 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L72 â€” variÃ¡vel: `details`
- L73 â€” parÃ¢metro: `issue`
- L73 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L77 â€” parÃ¢metro: `detail`
- L77 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L82 â€” parÃ¢metro: `detail`
- L82 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
- L89 â€” parÃ¢metro: `rootLabel`
- L102 â€” parÃ¢metro: `rootLabel`
- L104 â€” variÃ¡vel: `grouped`
- L107 â€” variÃ¡vel: `issue`
- L110 â€” variÃ¡vel: `issue`
- L111 â€” variÃ¡vel: `key`

## 3. DeclaraÃ§Ãµes com tipo efetivo `any`

### [src/modules/auth/auth.repository.ts](../src/modules/auth/auth.repository.ts)

- L87 â€” variÃ¡vel: `passwordChangedAt`

### [src/modules/pendingItems/pendingItems.repository.ts](../src/modules/pendingItems/pendingItems.repository.ts)

- L26 â€” variÃ¡vel: `row`
- L47 â€” variÃ¡vel: `row`
- L65 â€” variÃ¡vel: `row`
- L88 â€” variÃ¡vel: `row`
- L234 â€” variÃ¡vel: `row`
- L284 â€” variÃ¡vel: `row`
- L312 â€” variÃ¡vel: `row`
- L317 â€” variÃ¡vel: `row`
- L448 â€” variÃ¡vel: `requiresAttachment`
- L640 â€” variÃ¡vel: `requesterRow`
- L665 â€” variÃ¡vel: `category`

### [src/modules/pendingItems/pendingItems.router.ts](../src/modules/pendingItems/pendingItems.router.ts)

- L54 â€” parÃ¢metro: `err`

### [src/modules/portalConfig/portalConfig.controller.ts](../src/modules/portalConfig/portalConfig.controller.ts)

- L107 â€” variÃ¡vel: `rawAssets`

### [src/modules/portalConfig/portalConfig.repository.ts](../src/modules/portalConfig/portalConfig.repository.ts)

- L256 â€” variÃ¡vel: `row`

### [src/modules/prioritization/prioritization.repository.ts](../src/modules/prioritization/prioritization.repository.ts)

- L17 â€” variÃ¡vel: `row`
- L24 â€” variÃ¡vel: `row`
- L57 â€” variÃ¡vel: `row`

### [src/modules/queue/mapping.repository.ts](../src/modules/queue/mapping.repository.ts)

- L86 â€” variÃ¡vel: `row`
- L155 â€” variÃ¡vel: `row`
- L178 â€” variÃ¡vel: `row`
- L192 â€” variÃ¡vel: `row`
- L207 â€” variÃ¡vel: `row`
- L263 â€” parÃ¢metro: `r`
- L263 â€” variÃ¡vel: `row`
- L272 â€” parÃ¢metro: `row`
- L291 â€” variÃ¡vel: `[row]`

### [src/modules/queue/queue.repository.ts](../src/modules/queue/queue.repository.ts)

- L50 â€” variÃ¡vel: `result`

### [src/modules/requests/requests.repository.ts](../src/modules/requests/requests.repository.ts)

- L127 â€” variÃ¡vel: `row`
- L344 â€” variÃ¡vel: `row`
- L437 â€” variÃ¡vel: `response`
- L657 â€” variÃ¡vel: `row`
- L765 â€” variÃ¡vel: `row`
- L885 â€” variÃ¡vel: `row`

### [src/modules/requests/requests.service.ts](../src/modules/requests/requests.service.ts)

- L197 â€” parÃ¢metro: `value`

### [src/modules/requests/triage/triage.repository.ts](../src/modules/requests/triage/triage.repository.ts)

- L124 â€” variÃ¡vel: `row`

### [src/modules/users/users.repository.ts](../src/modules/users/users.repository.ts)

- L27 â€” variÃ¡vel: `row`
- L201 â€” variÃ¡vel: `user`
- L208 â€” variÃ¡vel: `[requester, professional]`
- L575 â€” variÃ¡vel: `result`
- L634 â€” variÃ¡vel: `anon`

### [src/server.ts](../src/server.ts)

- L9 â€” parÃ¢metro: `e`

### [src/shared/middleware/auth.ts](../src/shared/middleware/auth.ts)

- L25 â€” variÃ¡vel: `token`

### [src/shared/middleware/upload.ts](../src/shared/middleware/upload.ts)

- L57 â€” parÃ¢metro: `err`

### [src/shared/middleware/uploadAssets.ts](../src/shared/middleware/uploadAssets.ts)

- L125 â€” parÃ¢metro: `err`

### [src/shared/middleware/uploadAvatar.ts](../src/shared/middleware/uploadAvatar.ts)

- L70 â€” parÃ¢metro: `err`

### [src/shared/utils/json.ts](../src/shared/utils/json.ts)

- L8 â€” parÃ¢metro: `v`
- L8 â€” retorno da funÃ§Ã£o: `<anÃ´nima>()`
