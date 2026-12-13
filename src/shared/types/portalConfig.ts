import type { StatusTone } from "./systemTheme.ts";

/**
 * Tipos de domínio da configuração do portal (regras em
 * `docs/rules/portal-config.md`, issue #90), mantendo a mesma nomenclatura
 * (camelCase em inglês).
 *
 * Reutiliza `StatusTone` (e, indiretamente, `STATUS_TONES`) de `systemTheme.ts`
 * para não haver drift entre a Aparência (DB) e a API. `THEME_TOKEN_KEYS` aqui é
 * o espelho do contrato (camelCase); a forma snake_case das colunas do banco vive
 * em `SystemThemeRow`/`systemTheme.ts` e é ponteada pelos mappers.
 */

// Modo de acesso ao formulário de solicitação.
export type SolicitationMode = "PUBLIC" | "AUTHENTICATED";

// Assets do portal — URLs de imagem (relativa do próprio app ou http(s)), em
// par claro/escuro, mais o flag de apresentação do logo. `*DarkUrl` vazio cai
// para a variante clara (regras em `docs/rules/portal-config.md`, seção Assets).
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

// Chaves de URL de asset (sem a flag — o flag é booleano separado no patch).
export const ASSET_KEYS = [
  "logoLightUrl",
  "logoDarkUrl",
  "avatarLightUrl",
  "avatarDarkUrl",
  "loginImageLightUrl",
  "loginImageDarkUrl",
  "faviconLightUrl",
  "faviconDarkUrl",
] as const;

export type AssetKey = (typeof ASSET_KEYS)[number];

// Atualização parcial de assets do card: apenas as chaves alteradas (URLs) +
// o flag opcional de cor primária do logo.
export type PortalAssetsPatch = Partial<Record<AssetKey, string>> & {
  logoUsePrimaryColor?: boolean;
};

export type { StatusTone };

// Tokens de cor da paleta — allowlist do contrato, em camelCase.
export const THEME_TOKEN_KEYS = [
  "background",
  "surface",
  "border",
  "textPrimary",
  "textSecondary",
  // Cor dos títulos (h1–h6). Default = `primary` da paleta, mas configurável
  // para permitir títulos neutros com a marca reservada a CTAs/links.
  "heading",
  "richBlack",
  "primary",
  "secondary",
  "tint",
  "onPrimary",
  "onDark",
  "onGradient",
] as const;

export type ThemeTokenKey = (typeof THEME_TOKEN_KEYS)[number];

// Cores de um tom (modelo monocromático): acento (`color`) e fundo
// (`background`). `backgroundLocked` indica fundo manual/travado.
export interface StatusToneTokens {
  color: string;
  background: string;
  backgroundLocked: boolean;
}

// Gradiente de superfícies de destaque (hero/banner).
export interface ThemeGradient {
  from: string; // hex #RRGGBB / #RRGGBBAA
  to: string; // hex #RRGGBB / #RRGGBBAA
  angle?: number; // graus 0..360 (default 143 quando ausente)
}

// Combina os 13 tokens + `gradient` + `statuses` da paleta. A ordem de
// serialização é relevante para a comparação de rascunho no cliente: `gradient`
// é emitido antes de `statuses` (regras em `docs/rules/portal-config.md`).
export interface ThemeTokens extends Record<ThemeTokenKey, string> {
  gradient: ThemeGradient;
  statuses: Record<StatusTone, StatusToneTokens>;
}

// Paletas do portal — claro e escuro.
export interface PortalTheme {
  light: ThemeTokens;
  dark: ThemeTokens;
}

// Categoria da demanda. `id` é a chave estável; em itens novos é gerado pelo
// cliente (maior id atual + 1) e aceito pelo backend. A ordem do array é a
// ordem de exibição.
export interface PortalCategory {
  id: number;
  name: string;
  description: string;
  isActive: boolean;
  isPubliclyListable: boolean;
}

/**
 * Modo de uso de um status nos fluxos de triagem/mapeamento (Motor de Status
 * v4 — ver `docs/rules/requests-lifecycle.md`):
 * - `none`: nunca é alvo direto da etapa (ex.: transição de N para Concluído);
 * - `free`: pode ser alvo livremente pelo agente da etapa;
 * - `conclusion_only`: alvo apenas na etapa de conclusão (ex.: Concluído).
 */
export const STATUS_MODES = ["none", "free", "conclusion_only"] as const;
export type StatusMode = (typeof STATUS_MODES)[number];

/**
 * Ids de núcleo protegidos contra renomeação/remoção/desativação.
 * Reexportados de `./status.ts` (fonte única dos ids do seed).
 */
export { CORE_STATUS_IDS } from "./status.ts";

/**
 * Status do ciclo de vida — Motor de Status v4. A ordem de exibição é a
 * posição do array no PATCH. `isCore` marca statuses de núcleo (ids fixos
 * 1,3,4,6,7,16,17 — não podem ser removidos, renomeados, rebaixados ou
 * desativados). `isRestricted` limita o status a Administrador (Priorizado).
 * `isTerminal` encerra a solicitação. `isPublic` controla a exibição ao
 * solicitante. `triageMode`/`mappingMode` regem os alvos dos fluxos.
 */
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

export type PortalStatusPatch = Omit<PortalStatus, "isPaused">;

// Critérios fixos de priorização (allowlist das chaves aceitas).
export const PRIORITIZATION_CRITERIA = [
  "operationalImpact",
  "operationalRisk",
  "urgency",
  "volumetry",
  "manualEffort",
  "clientImpact",
  "regulatoryDeadline",
  "affectedAreas",
  "strategicAlignment",
  "estimatedComplexity",
] as const;

export type PrioritizationCriterion = (typeof PRIORITIZATION_CRITERIA)[number];

// Pesos da priorização — objeto completo, sempre com todas as chaves. Escala
// **inteira 1–10** (alinhada às regras em `docs/rules/portal-config.md` e ao
// `criteria.weight`).
export type PrioritizationWeights = Record<PrioritizationCriterion, number>;

// Config completa (GET) e recortes de cada seção editável.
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

/**
 * Resposta de `GET /portal-config/sections`: a mesma projeção da configuração,
 * recortada pelas chaves de leitura da seção. Membro ausente = seção que o ator
 * não pode ler (contrato RBAC § 7).
 */
export type PortalSections = Partial<PortalConfig>;

export type AccessSection = Pick<PortalConfig, "solicitationMode">;
export type IdentitySection = Pick<PortalConfig, "platformName" | "protocolMask">;
export type ThemeSection = Pick<PortalConfig, "theme">;
export type AssetsSection = Pick<PortalConfig, "assets">;
export type CategoriesSection = Pick<PortalConfig, "categories">;
export type StatusesSection = Pick<PortalConfig, "statuses">;
export type PrioritizationWeightsSection = Pick<PortalConfig, "prioritizationWeights">;

/**
 * Configuração da detecção de duplicidade editada pelo Administrador (#212).
 * O par `enabled`/`completedWindowMonths` viaja junto por controller, service e
 * repository; o tipo evita que os dois valores sejam passados separadamente.
 */
export interface DuplicateDetectionSettings {
  enabled: boolean;
  completedWindowMonths: number;
}

/** Linha da tabela `categories` — projeção usada pelo portal config. */
export interface CategoryRow {
  category_id: number;
  name: string;
  description: string | null;
  status: "active" | "inactive";
  display_order: number | null;
  is_publicly_listable: boolean;
}

/** Linha da tabela `statuses` — projeção usada pelo portal config (v4). */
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
