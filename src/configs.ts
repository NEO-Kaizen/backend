import { randomBytes } from "node:crypto";
import { resolveAttachmentDir, resolveUploadDir } from "./shared/storage/storagePaths.ts";

const NODE_ENV = process.env.NODE_ENV ?? "development";
const UPLOAD_DIR = resolveUploadDir();

function resolveProtocolFpeKey(): string {
  const key = process.env.PROTOCOL_FPE_KEY;
  if (key) return key;

  if (NODE_ENV === "production") {
    throw new Error("A variável de ambiente PROTOCOL_FPE_KEY é obrigatória em produção.");
  }

  return "neo-kaizen-dev-protocol-key";
}

/** Ambientes onde uma chave efêmera é aceitável (não sobrevive a restart). */
const EPHEMERAL_KEY_ENVIRONMENTS = new Set(["development", "test"]);

/** O provedor falso é apenas para desenvolvimento/teste, nunca deploy. */
function resolveEmailProvider(): "smtp" | "fake" {
  const provider = process.env.EMAIL_PROVIDER?.trim();
  if (provider === "fake") {
    if (!EPHEMERAL_KEY_ENVIRONMENTS.has(NODE_ENV)) {
      throw new Error("EMAIL_PROVIDER=fake só é permitido em development/test.");
    }
    return "fake";
  }
  return "smtp";
}

/**
 * Chave-mestra de cifragem das credenciais dos Conectores (RF31). Base64 de 32
 * bytes. Só vive no ambiente — nunca no banco, na tela ou no repositório.
 * Fail-fast no boot: chave inválida nunca chega ao primeiro envio.
 */
function resolveConnectorEncryptionKey(): string {
  const key = process.env.CONNECTOR_ENCRYPTION_KEY?.trim();

  if (!key) {
    if (!EPHEMERAL_KEY_ENVIRONMENTS.has(NODE_ENV)) {
      throw new Error(
        "CONNECTOR_ENCRYPTION_KEY é obrigatória fora de development/test. Gere 32 bytes aleatórios em base64.",
      );
    }
    return randomBytes(32).toString("base64");
  }

  const decoded = Buffer.from(key, "base64");
  if (decoded.length !== 32 || decoded.toString("base64") !== key) {
    throw new Error("CONNECTOR_ENCRYPTION_KEY deve ser base64 de exatamente 32 bytes.");
  }

  return key;
}

function positiveIntegerEnv(
  name: string,
  fallback: number,
  env: NodeJS.ProcessEnv = process.env,
): number {
  const raw = env[name]?.trim();

  if (!raw) return fallback;

  const value = Number(raw);

  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`A variável de ambiente ${name} deve ser um inteiro positivo.`);
  }

  return value;
}

export interface SessionIdleConfig {
  idleTimeoutSeconds: number;
  warningBeforeSeconds: number;
}

/**
 * Janela de inatividade da sessão. O aviso precisa caber dentro da janela:
 * um `warningBeforeSeconds` maior ou igual ao timeout nunca chegaria a ser
 * exibido antes da expiração.
 */
export function resolveSessionIdleConfig(env: NodeJS.ProcessEnv = process.env): SessionIdleConfig {
  const idleTimeoutSeconds = positiveIntegerEnv("SESSION_IDLE_TIMEOUT_SECONDS", 1800, env);
  const warningBeforeSeconds = positiveIntegerEnv("SESSION_WARNING_BEFORE_SECONDS", 60, env);

  if (warningBeforeSeconds >= idleTimeoutSeconds) {
    throw new Error(
      "A variável de ambiente SESSION_WARNING_BEFORE_SECONDS deve ser menor que SESSION_IDLE_TIMEOUT_SECONDS.",
    );
  }

  return { idleTimeoutSeconds, warningBeforeSeconds };
}

const sessionIdle = resolveSessionIdleConfig();

const Config = {
  PORT: process.env.PORT ?? 3000,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN ?? "1d",
  NODE_ENV,
  CORS_ORIGINS: process.env.CORS_ORIGINS?.split(",").map((s) => s.trim()) ?? [
    "http://localhost:5173",
  ],
  COOKIE_MAX_AGE: jwtExpiryToMs(process.env.JWT_EXPIRES_IN ?? "1d"),
  COOKIE_NAME: process.env.COOKIE_NAME ?? "session_id",
  UPLOAD_DIR,
  /**
   * Diretório privado dos anexos de solicitação, Pendência e Conversa.
   * Fica fora das subpastas públicas servidas por `/uploads` e é preservado
   * pelo diretório `UPLOAD_DIR` no deploy.
   */
  ATTACHMENT_DIR: resolveAttachmentDir(),
  PROTOCOL_FPE_KEY: resolveProtocolFpeKey(),
  /** Conta Admin Root — criada apenas pelo seed, nunca por rota (contrato RBAC § 4.2). */
  ADMIN_ROOT_EMAIL: process.env.ADMIN_ROOT_EMAIL,
  ADMIN_ROOT_PASSWORD: process.env.ADMIN_ROOT_PASSWORD,
  ADMIN_ROOT_NAME: process.env.ADMIN_ROOT_NAME,
  SWAGGER_ENABLED: process.env.SWAGGER_ENABLED === "true",
  /** Cache em processo (ADR 0010). `false` desliga sem mudar os call sites. */
  CACHE_ENABLED: process.env.CACHE_ENABLED !== "false",
  /** Janela de staleness do estado de autenticação (revogação/desativação). */
  CACHE_TTL_AUTH_MS: positiveIntegerEnv("CACHE_TTL_AUTH_MS", 15_000),
  /** Concessões por Perfil — mudam só por edição de Perfil. */
  CACHE_TTL_RBAC_MS: positiveIntegerEnv("CACHE_TTL_RBAC_MS", 5 * 60_000),
  /** Configuração pública do portal — invalidada em todo PATCH. */
  CACHE_TTL_PORTAL_MS: positiveIntegerEnv("CACHE_TTL_PORTAL_MS", 5 * 60_000),
  /** Versão vigente da Política de SLA — invalidada após escrita confirmada. */
  CACHE_TTL_SLA_MS: positiveIntegerEnv("CACHE_TTL_SLA_MS", 5 * 60_000),
  /**
   * Ligação operacional do Motor de SLA à fila. Desabilitada por padrão e
   * habilitada explicitamente por ambiente; a ativação em produção é uma
   * decisão operacional separada, não uma impossibilidade de código.
   */
  SLA_OPERATIONAL_ENABLED: process.env.SLA_OPERATIONAL_ENABLED === "true",
  /**
   * Autoridade operacional do resultado corrente. Quando habilitada, o worker
   * anterior passa a operar somente a publicação e o produtor corrente assume
   * o universo de solicitações abertas.
   */
  SLA_CURRENT_PRODUCER_ENABLED: process.env.SLA_CURRENT_PRODUCER_ENABLED === "true",
  SLA_CURRENT_PRODUCER_INTERVAL_MS: positiveIntegerEnv("SLA_CURRENT_PRODUCER_INTERVAL_MS", 60_000),
  SLA_CURRENT_PRODUCER_BATCH_LIMIT: positiveIntegerEnv("SLA_CURRENT_PRODUCER_BATCH_LIMIT", 50),
  /** Intervalo de reverificação do testemunho de resultados válidos. */
  SLA_CURRENT_PRODUCER_VERIFICATION_INTERVAL_MS: positiveIntegerEnv(
    "SLA_CURRENT_PRODUCER_VERIFICATION_INTERVAL_MS",
    30_000,
  ),
  /** Frescor máximo dos quantitativos de um resultado determinado. */
  SLA_CURRENT_PRODUCER_RESULT_TTL_MS: positiveIntegerEnv(
    "SLA_CURRENT_PRODUCER_RESULT_TTL_MS",
    60_000,
  ),
  /** Frescor de uma indeterminação protegida pelo testemunho. */
  SLA_CURRENT_PRODUCER_INDETERMINATE_TTL_MS: positiveIntegerEnv(
    "SLA_CURRENT_PRODUCER_INDETERMINATE_TTL_MS",
    60_000,
  ),
  /** Espera inicial e teto da espera exponencial após falha/rejeição. */
  SLA_CURRENT_PRODUCER_FAILURE_BASE_MS: positiveIntegerEnv(
    "SLA_CURRENT_PRODUCER_FAILURE_BASE_MS",
    30_000,
  ),
  SLA_CURRENT_PRODUCER_FAILURE_MAX_MS: positiveIntegerEnv(
    "SLA_CURRENT_PRODUCER_FAILURE_MAX_MS",
    900_000,
  ),
  /** Janela de inatividade da sessão autenticada (RF23). */
  SESSION_IDLE_TIMEOUT_SECONDS: sessionIdle.idleTimeoutSeconds,
  SESSION_IDLE_TIMEOUT_MS: sessionIdle.idleTimeoutSeconds * 1000,
  /** Antecedência do aviso exibido pelo frontend antes de expirar. */
  SESSION_WARNING_BEFORE_SECONDS: sessionIdle.warningBeforeSeconds,
  /** Chave-mestra (base64, 32 bytes) usada apenas para cifrar credenciais. */
  CONNECTOR_ENCRYPTION_KEY: resolveConnectorEncryptionKey(),
  /** Transporte do Conector de e-mail; `fake` é a costura para testes locais. */
  EMAIL_PROVIDER: resolveEmailProvider(),
  /** Executor de Operações duráveis em processo (RF31). */
  EMAIL_OPERATIONS_ENABLED: process.env.EMAIL_OPERATIONS_ENABLED !== "false",
  EMAIL_OPERATIONS_POLL_MS: positiveIntegerEnv("EMAIL_OPERATIONS_POLL_MS", 15_000),
};

function jwtExpiryToMs(value: string): number {
  const num = Number(value.slice(0, -1));
  const unit = value.slice(-1);
  if (unit === "d") return num * 24 * 60 * 60 * 1000;
  if (unit === "h") return num * 60 * 60 * 1000;
  if (unit === "m") return num * 60 * 1000;
  return num * 1000;
}

export default Config;
