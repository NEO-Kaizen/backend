import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import type { AuthUserRow, UserRow } from "../../src/shared/types/user.ts";
import type { AuthState } from "../../src/modules/auth/auth.repository.ts";
import { generateToken, type TokenPayload } from "../../src/shared/utils/jwtUtil.ts";
import type { CriterionRow } from "../../src/shared/types/prioritization.ts";
import type { LoginResponseDTO } from "../../src/modules/DTOs/auth/LoginResponse.dto.ts";
import type {
  CreateRequestPayload,
  RequestDraftPayload,
} from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type { CreateSlaPolicyVersionInput } from "../../src/modules/sla/sla.schema.ts";
import type { CreateRequestResponse } from "../../src/modules/DTOs/requests/RequestResponse.dto.ts";
import type { TrackingDetailsResponse } from "../../src/modules/DTOs/requests/RequestTracking.dto.ts";
import type {
  AssignableProfessional,
  UserSummary,
} from "../../src/modules/DTOs/users/UserResponse.dto.ts";
import type { UserProfileResponseDTO } from "../../src/modules/DTOs/users/UserProfileResponse.dto.ts";
import type { PaginatedResponse } from "../../src/shared/types/pagination.ts";
import type {
  PortalConfig,
  PortalStatus,
  StatusToneTokens,
  ThemeTokens,
} from "../../src/shared/types/portalConfig.ts";
import type { StatusTone } from "../../src/shared/types/systemTheme.ts";
import Config from "../../src/configs.ts";
import type {
  InsertOperationInput,
  UpsertConfigInput,
} from "../../src/modules/connectors/connectors.repository.ts";

/** Ids das seeds de referência (`seeds/requester_request/004_users.js`). */
export const PROFILE_IDS: Record<BaseProfileName, number> = {
  Solicitante: 1,
  Analista: 2,
  Administrador: 3,
  Visualizador: 4,
  "Admin Root": 5,
};

export type BaseProfileName =
  "Solicitante" | "Analista" | "Visualizador" | "Administrador" | "Admin Root";

const PROFILE_NAMES: Record<BaseProfileName, string> = {
  Solicitante: "solicitante",
  Analista: "analista",
  Visualizador: "visualizador",
  Administrador: "administrador",
  "Admin Root": "admin root",
};

export const PROFILE_LABEL_BY_ID: Record<number, BaseProfileName> = Object.fromEntries(
  Object.entries(PROFILE_IDS).map(([label, id]) => [id, label as BaseProfileName]),
);

export function profileLabelForName(profileName: string): BaseProfileName {
  const match = Object.entries(PROFILE_NAMES).find(
    ([, value]) => value === profileName.trim().toLowerCase(),
  );
  return (match?.[0] as BaseProfileName | undefined) ?? "Analista";
}

function profileIdForName(profileName: string): number {
  return PROFILE_IDS[profileLabelForName(profileName)];
}

/** Linha completa de `users` (retorno direto do Knex). */
export function makeUserRow(overrides: Partial<UserRow> = {}): UserRow {
  const now = new Date("2026-01-01T00:00:00.000Z");

  return {
    user_id: 1,
    full_name: "Usuário de Teste",
    email: "teste@neo.com",
    avatar_url: null,
    password_hash: "$2b$10$abcdefghijklmnopqrstuvabcdefghijklmnopqrstuvwxyz01234",
    profile_id: PROFILE_IDS.Analista as number,
    is_active: true,
    must_change_password: false,
    password_changed_at: now,
    created_at: now,
    updated_at: now,
    ...overrides,
  };
}

/** Linha completa de autenticação (`users` JOIN `profiles`). */
export function makeAuthUser(overrides: Partial<AuthUserRow> = {}): AuthUserRow {
  const profileName = overrides.profile_name ?? "Analista";

  return {
    ...makeUserRow({
      profile_id: overrides.profile_id ?? profileIdForName(profileName),
    }),
    profile_name: profileName,
    profile_is_active: true,
    profile_is_root: false,
    ...overrides,
  };
}

/** Corpo de login/`GET /auth/me` com todos os campos do contrato. */
export function makeSessionResponse(overrides: Partial<LoginResponseDTO> = {}): LoginResponseDTO {
  return {
    id: "1",
    name: "Usuário de Teste",
    email: "teste@neo.com",
    avatarUrl: null,
    profile: { id: String(PROFILE_IDS.Analista as number), name: "Analista", isRoot: false },
    mustChangePassword: false,
    ...overrides,
  };
}

/** Estado de autenticação lido pelo `authMiddleware` a cada request. */
export function makeAuthState(overrides: Partial<AuthState> = {}): AuthState {
  return {
    is_active: true,
    full_name: "Usuário de Teste",
    email: "teste@neo.com",
    avatar_url: null,
    profile_id: PROFILE_IDS.Analista as number,
    profile_is_active: true,
    profile_name: "analista",
    profile_is_root: false,
    must_change_password: false,
    password_changed_at: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
}

/** Payload de JWT padrão, casando com um `AuthState` emitido no mesmo instante. */
export function makeTokenPayload(overrides: Partial<TokenPayload> = {}): TokenPayload {
  return {
    id: "1",
    name: "Usuário de Teste",
    email: "teste@neo.com",
    password_changed_at: new Date("2026-01-01T00:00:00.000Z").getTime(),
    sid: randomUUID(),
    scope: "session",
    ...overrides,
  };
}

/** Emite um JWT real (assinado com `JWT_SECRET` dos testes). */
export function makeToken(overrides: Partial<TokenPayload> = {}): string {
  return generateToken(makeTokenPayload(overrides));
}

/** JWT já expirado — exercita o caminho de token inválido em `verifyToken`. */
export function makeExpiredToken(overrides: Partial<TokenPayload> = {}): string {
  const secret = Config.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET ausente no ambiente de teste");

  return jwt.sign(makeTokenPayload(overrides), secret, { expiresIn: -1 });
}

/** JWT com assinatura adulterada (sufixo extra invalida a assinatura sempre). */
export function makeTamperedToken(overrides: Partial<TokenPayload> = {}): string {
  return `${makeToken(overrides)}x`;
}

/** Payload válido de `POST /requests` (multipart, parte `payload`). */
export function makeRequestPayload(): CreateRequestPayload {
  return {
    requester: {
      fullName: "Maria Solicitante",
      corporateEmail: "maria@neo.com",
      area: "Financeiro",
      department: "Contas a Pagar",
      manager: "Carlos Gestor",
      additionalContact: "11999999999",
    },
    demand: {
      title: "Automatizar conciliação",
      requestType: "Automação",
      category: "Automação",
      processName: "Conciliação bancária",
      description: "Descrição detalhada do processo e do problema.",
      problem: "Processo manual e sujeito a erros.",
      expectedResult: "Conciliação automática diária.",
      justification: "Reduzir esforço manual e erros.",
    },
    operational: {
      processDescription: "Descrição operacional do processo.",
      processSteps: "Passo 1, passo 2 e passo 3.",
      systemsUsed: "ERP, planilhas",
      executionFrequency: "Diário",
      volumetry: "500 lançamentos/dia",
      peopleInvolved: 3,
      averageExecutionTime: "2h",
      monthlyEffortHours: 40,
      hasManualControls: "Controle em planilha",
      mainRisks: "Erros de digitação.",
      clientImpact: "Impacto baixo.",
      operationalImpact: "Médio",
      desiredDeadline: "2099-12-31",
      perceivedCriticality: "Alta",
    },
    complementary: {
      hasProcessDocumentation: "Documentado em SOP",
      hasSimilarSolution: false,
      dependsOnOtherAreas: "Depende de TI",
      handlesRestrictedInfo: false,
      additionalNotes: "Observações adicionais.",
    },
    schedulePreferences: ["2099-12-30T10:00", "2099-12-31T14:00"],
  };
}

/** Resposta de sucesso de `POST /requests` com contrato completo. */
export function makeCreateRequestResponse(
  overrides: Partial<CreateRequestResponse> = {},
): CreateRequestResponse {
  return {
    protocol: "MAAT-ABCD-EFGH",
    status: "Solicitação enviada",
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/** Resposta pública de `GET /requests/:protocol/tracking`. */
export function makeTrackingResponse(
  overrides: Partial<Extract<TrackingDetailsResponse, { mode: "public" }>["details"]> = {},
): TrackingDetailsResponse {
  return {
    mode: "public",
    details: {
      protocol: "MAAT-ABCD-EFGH",
      status: "Em triagem",
      duplicateOfProtocol: null,
      openedAt: "2026-01-01T00:00:00.000Z",
      lastUpdate: "2026-01-02T00:00:00.000Z",
      lastTechnicalMessage: null,
      meeting: null,
      requester: {
        fullName: "Maria Solicitante",
        corporateEmail: "maria@neo.com",
        area: "Financeiro",
        department: "Contas a Pagar",
        manager: "Carlos Gestor",
        additionalContact: "11999999999",
      },
      demand: {
        title: "Automatizar conciliação",
        requestType: "Automação",
        category: "Automação",
        processName: "Conciliação bancária",
        description: "Descrição detalhada do processo.",
        problem: "Processo manual.",
        expectedResult: "Conciliação automática.",
        justification: "Reduzir esforço.",
      },
      impacts: {
        mainRisks: "Erros manuais.",
        clientImpact: "Baixo.",
        operationalImpact: "Médio",
        perceivedCriticality: "Alta",
        desiredDeadline: "2099-12-31",
      },
      attachments: [],
      ...overrides,
    },
  };
}

export function makeUserSummary(overrides: Partial<UserSummary> = {}): UserSummary {
  return {
    id: "1",
    fullName: "Usuário de Teste",
    email: "teste@neo.com",
    avatarUrl: null,
    profile: { id: String(PROFILE_IDS.Analista as number), name: "Analista" },
    isActive: true,
    mustChangePassword: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

export function makeAnalyst(
  overrides: Partial<AssignableProfessional> = {},
): AssignableProfessional {
  return {
    id: "2",
    fullName: "Ana Analista",
    email: "ana@neo.com",
    specialty: "Automação",
    categories: ["Automação"],
    notes: null,
    requestLoad: 0,
    ...overrides,
  };
}

export function makeUserProfile(
  overrides: Partial<UserProfileResponseDTO> = {},
): UserProfileResponseDTO {
  return {
    id: "7",
    fullName: "Maria",
    email: "maria@neo.com",
    profile: { id: String(PROFILE_IDS.Solicitante as number), name: "Solicitante" },
    avatarUrl: null,
    requester: {
      area: "Financeiro",
      department: null,
      manager: "Gestor",
      additionalContact: null,
    },
    professional: null,
    ...overrides,
  };
}

export function makeUserPage(
  overrides: Partial<PaginatedResponse<UserSummary>> = {},
): PaginatedResponse<UserSummary> {
  return {
    data: [makeUserSummary()],
    page: 1,
    pageSize: 10,
    total: 1,
    totalPages: 1,
    ...overrides,
  };
}

const STATUS_TONE_FIXTURE = {
  color: "#0055ff",
  background: "#eef2ff",
  backgroundLocked: false,
} satisfies StatusToneTokens;

function makeThemeTokens(): ThemeTokens {
  return {
    background: "#ffffff",
    surface: "#ffffff",
    border: "#dddddd",
    textPrimary: "#111111",
    textSecondary: "#555555",
    heading: "#111111",
    richBlack: "#000000",
    primary: "#0055ff",
    secondary: "#00aa88",
    tint: "#eef2ff",
    onPrimary: "#ffffff",
    onDark: "#ffffff",
    onGradient: "#ffffff",
    gradient: { from: "#ffffff", to: "#eeeeee", angle: 143 },
    statuses: {
      error: STATUS_TONE_FIXTURE,
      success: STATUS_TONE_FIXTURE,
      info: STATUS_TONE_FIXTURE,
      warning: STATUS_TONE_FIXTURE,
      neutral: STATUS_TONE_FIXTURE,
    } satisfies Record<StatusTone, StatusToneTokens>,
  };
}

function makePortalStatus(overrides: Partial<PortalStatus> = {}): PortalStatus {
  return {
    id: 2,
    name: "Em análise",
    isCore: false,
    isPublic: true,
    isTerminal: false,
    isPaused: false,
    triageMode: "free",
    mappingMode: "none",
    isRestricted: false,
    tone: "info",
    isActive: true,
    isDuplicateCorpusEligible: true,
    ...overrides,
  };
}

/** Configuração pública completa, com a forma real do `GET /portal-config`. */
export function makePortalConfig(overrides: Partial<PortalConfig> = {}): PortalConfig {
  return {
    platformName: "NEO",
    solicitationMode: "PUBLIC",
    protocolMask: "MAAT-XXXX-XXXX",
    theme: { light: makeThemeTokens(), dark: makeThemeTokens() },
    assets: {
      logoLightUrl: "",
      logoDarkUrl: "",
      logoUsePrimaryColor: false,
      avatarLightUrl: "",
      avatarDarkUrl: "",
      loginImageLightUrl: "",
      loginImageDarkUrl: "",
      faviconLightUrl: "",
      faviconDarkUrl: "",
    },
    categories: [
      { id: 1, name: "Automação", description: "", isActive: true, isPubliclyListable: true },
    ],
    statuses: [makePortalStatus()],
    prioritizationWeights: {
      operationalImpact: 5,
      operationalRisk: 5,
      urgency: 5,
      volumetry: 5,
      manualEffort: 5,
      clientImpact: 5,
      regulatoryDeadline: 5,
      affectedAreas: 5,
      strategicAlignment: 5,
      estimatedComplexity: 5,
    },
    ...overrides,
  };
}

/** Os 10 critérios oficiais da RN-007, com pesos padrão. */
export function makeCriteria(
  weights: number[] = Array(10).fill(5),
  ids?: readonly string[],
): CriterionRow[] {
  return Array.from({ length: 10 }, (_, index) => ({
    criterion_id: ids?.[index] ?? `criterion_${index + 1}`,
    name: `Critério ${index + 1}`,
    weight: weights[index] ?? 5,
    active: true,
    display_order: index + 1,
  }));
}

const SLA_TARGET_STAGES = ["assignment", "triage", "mapping", "homologation"] as const;
const SLA_PRIORITIES = [1, 2, 3, 4] as const;
const SLA_MINUTES: Record<string, readonly number[]> = {
  triage: [2400, 1440, 960, 480],
  mapping: [4800, 3360, 2400, 1440],
  homologation: [2400, 1440, 960, 480],
};

/** Grade livre da #295: fuso diferente, sábado, horários deslocados e feriados. */
export function makeSlaPolicyFreeCalendar(): CreateSlaPolicyVersionInput["calendar"] {
  return {
    timezone: "America/Manaus",
    intervals: [1, 2, 3, 4, 5, 6].flatMap((weekday) => [
      { weekday, startTime: "08:00", endTime: "12:00" },
      { weekday, startTime: "13:00", endTime: "17:00" },
    ]),
    holidays: [
      {
        date: "2026-12-25",
        name: "Natal",
        scope: "national",
        scopeValue: null,
        description: "Feriado nacional",
      },
      {
        date: "2027-01-25",
        name: "Aniversário da cidade de São Paulo",
        scope: "municipal",
        scopeValue: "3550308",
        description: null,
      },
    ],
  };
}

/** Limiares diferentes do padrão 70/90/100, um conjunto por etapa. */
export function makeSlaPolicyCustomTriggers(): CreateSlaPolicyVersionInput["consumptionTriggers"] {
  return ["assignment", "triage", "mapping", "development", "homologation"].flatMap((stageKey) =>
    [50, 80, 95].map((thresholdPercent) => ({ stageKey, thresholdPercent })),
  );
}

/** Payload de fábrica da Política de SLA, base para os testes de escrita da #294. */
export function makeSlaPolicyPayload(): CreateSlaPolicyVersionInput {
  const targets = SLA_TARGET_STAGES.flatMap((stageKey) => {
    const contexts =
      stageKey === "assignment" ? ["assignment_triage", "assignment_mapping"] : [null];

    return contexts.flatMap((context) =>
      SLA_PRIORITIES.map((priorityId) => ({
        stageKey,
        context,
        priorityId,
        targetMinutes:
          stageKey === "assignment" ? 240 : (SLA_MINUTES[stageKey]?.[priorityId - 1] ?? 240),
      })),
    );
  });

  const intervals = [1, 2, 3, 4, 5].flatMap((weekday) => [
    { weekday, startTime: "09:00", endTime: "12:00" },
    { weekday, startTime: "13:00", endTime: "18:00" },
  ]);

  const consumptionTriggers = [
    "assignment",
    "triage",
    "mapping",
    "development",
    "homologation",
  ].flatMap((stageKey) =>
    [70, 90, 100].map((thresholdPercent) => ({ stageKey, thresholdPercent })),
  );

  return {
    justification: "Ajuste trimestral das metas",
    stages: ["assignment", "triage", "mapping", "development", "homologation"].map((stageKey) => ({
      stageKey,
      slaEnabled: true,
    })),
    targets,
    development: { defaultHours: 40, minHours: 4, maxHours: 160 },
    calendar: { timezone: "America/Sao_Paulo", intervals, holidays: [] },
    consumptionTriggers,
  };
}

/** Rascunho do formulário de solicitação no formato trafegado pelo frontend (RF19). */
export function makeRequestDraftPayload(
  overrides: Partial<RequestDraftPayload> = {},
): RequestDraftPayload {
  return {
    version: 1,
    identification: {
      fullName: "",
      corporateEmail: "",
      area: "",
      department: "",
      manager: "",
      additionalContact: "",
    },
    demand: {
      title: "",
      category: "",
      processName: "",
      requestType: "",
      description: "",
      problem: "",
      justification: "",
      expectedResult: "",
    },
    operational: {
      processDescription: "",
      processSteps: "",
      systemsUsed: "",
      executionFrequency: "",
      volumetry: "",
      peopleInvolved: "",
      averageExecutionTime: "",
      monthlyEffortHours: "",
      hasManualControls: "",
      hasManualControlsDetail: "",
      mainRisks: "",
      clientImpact: "",
      operationalImpact: "",
      desiredDeadline: "",
      perceivedCriticality: "",
    },
    complementary: {
      hasProcessDocumentation: "",
      hasProcessDocumentationDetail: "",
      hasSimilarSolution: "",
      hasSimilarSolutionDetail: "",
      dependsOnOtherAreas: "",
      dependsOnOtherAreasDetail: "",
      handlesRestrictedInfo: "",
      handlesRestrictedInfoDetail: "",
      additionalNotes: "",
      files: [],
      preferredSchedule: [],
    },
    currentStep: 1,
    completedSteps: [],
    visitedSteps: [1],
    ...overrides,
  };
}

/** Fábricas do Conector de e-mail — evitam duplicar o formato das linhas. */
export function makeConnectorConfig(overrides: Partial<UpsertConfigInput> = {}): UpsertConfigInput {
  return {
    provider: "smtp",
    host: "smtp.example.com",
    port: 587,
    senderEmail: "maat@example.com",
    senderName: "MAAT",
    credential: null,
    isActive: true,
    updatedBy: null,
    ...overrides,
  };
}

export function makeEmailOperation(
  overrides: Partial<InsertOperationInput> = {},
): InsertOperationInput {
  return {
    eventType: "status_changed",
    eventKey: "request.status_change:1",
    dedupKey: "email:request.status_change:1:7",
    recipientEmail: "solicitante@example.com",
    recipientUserId: null,
    requestId: "1",
    protocol: "MAAT-8K3P-9X2M",
    payload: {
      type: "status_changed",
      protocol: "MAAT-8K3P-9X2M",
      title: "Automatizar conciliação",
      newStatus: "Em mapeamento",
    },
    ...overrides,
  };
}
