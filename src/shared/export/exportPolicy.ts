import type { EffectivePermission, PermissionKey } from "../catalog/permissionCatalog.ts";
import { AppError } from "../errors/AppError.ts";

export const EXPORT_RESOURCES = ["queue", "audit_logs"] as const;
export type ExportResource = (typeof EXPORT_RESOURCES)[number];

export interface ExportPresetConfig {
  filters?: Record<string, unknown>;
  fields?: string[];
}

export interface FieldDef<T> {
  key: string;
  header: string;
  width?: number;
  /** Campo sensível: exportado apenas para perfis com a capacidade administrativa. */
  sensitive?: boolean;
  value: (row: T) => string | number | boolean | Date | null | undefined;
}

/** Capacidade administrativa que libera os campos sensíveis da exportação. */
export const SENSITIVE_EXPORT_PERMISSION: PermissionKey = "user:manage";

/**
 * Campos da exportação da fila (ordem padrão).
 */
export const queueExportFields = [
  { key: "protocol", header: "Protocolo", width: 20, value: (r) => r.protocol },
  { key: "createdAt", header: "Data de Abertura", width: 20, value: (r) => r.createdAt },
  { key: "area", header: "Área", width: 20, value: (r) => r.area },
  { key: "processName", header: "Processo", width: 28, value: (r) => r.processName },
  { key: "category", header: "Categoria", width: 24, value: (r) => r.category },
  { key: "status", header: "Status", width: 22, value: (r) => r.status },
  { key: "priority", header: "Prioridade", width: 16, value: (r) => r.priority },
  { key: "assignee", header: "Responsável", width: 24, value: (r) => r.assignee },
  {
    key: "mappingScheduledFor",
    header: "Data de Mapeamento",
    width: 20,
    value: (r) => r.mappingScheduledFor,
  },
  {
    key: "updatedAt",
    header: "Data da Última Atualização",
    width: 24,
    value: (r) => r.updatedAt,
  },
  { key: "triageResult", header: "Resultado da Triagem", width: 28, value: (r) => r.triageResult },
  { key: "completedAt", header: "Data de Conclusão", width: 20, value: (r) => r.completedAt },
] as const satisfies readonly FieldDef<{
  protocol: string;
  createdAt: string;
  area: string | null;
  processName: string;
  category: string;
  status: string;
  priority: string | null;
  assignee: string | null;
  mappingScheduledFor: string | null;
  updatedAt: string;
  triageResult: string;
  completedAt: string | null;
}>[];

/**
 * Campos da exportação do histórico de logs (ordem padrão).
 */
export const auditLogExportFields = [
  { key: "audit_id", header: "ID", width: 10, value: (r) => r.audit_id },
  { key: "occurred_at", header: "Data/Hora", width: 22, value: (r) => r.occurred_at },
  { key: "entity_type", header: "Entidade", width: 18, value: (r) => r.entity_type },
  { key: "action_type", header: "Ação", width: 28, value: (r) => r.action_type },
  { key: "actor_name", header: "Usuário (ator)", width: 26, value: (r) => r.actor_name },
  { key: "entity_id", header: "ID da Entidade", width: 24, value: (r) => r.entity_id },
  // Sensíveis: apenas perfis com a capacidade administrativa.
  {
    key: "previous_value",
    header: "Valor Anterior",
    width: 36,
    sensitive: true,
    value: (r) => r.previous_value,
  },
  {
    key: "new_value",
    header: "Valor Novo",
    width: 36,
    sensitive: true,
    value: (r) => r.new_value,
  },
  { key: "note", header: "Nota/Justificativa", width: 36, sensitive: true, value: (r) => r.note },
  {
    key: "last_technical_message",
    header: "Mensagem Técnica",
    width: 36,
    sensitive: true,
    value: (r) => r.last_technical_message,
  },
  { key: "ip_address", header: "IP", width: 18, sensitive: true, value: (r) => r.ip_address },
  { key: "change_origin", header: "Origem", width: 18, value: (r) => r.change_origin },
] as const satisfies readonly FieldDef<{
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
}>[];

/**
 * Campos sensíveis são liberados pela chave administrativa `user:manage`
 * (Administrador/Admin Root na matriz base), sem comparar nome de Perfil.
 */
export function canViewSensitiveExportFields(permissions: readonly EffectivePermission[]): boolean {
  return permissions.some(
    (permission) =>
      permission.key === SENSITIVE_EXPORT_PERMISSION && permission.custody === "global",
  );
}

/** Chaves válidas (whitelist do recurso), independente de perfil. */
export function allowedKeys<T extends { key: string }>(defs: readonly T[]): Set<string> {
  return new Set(defs.map((field) => field.key));
}

/** Valida `fields` contra a whitelist do recurso, lançando `400` se houver chave desconhecida. */
export function assertExportFieldsKnown(
  requestedFields: unknown,
  defs: readonly { key: string }[],
): void {
  const fields = parseFieldsParam(requestedFields);
  if (!fields) return;

  const allowed = allowedKeys(defs);
  const unknown = fields.filter((field) => !allowed.has(field));
  if (unknown.length > 0) {
    throw new AppError(`Campos inválidos: ${unknown.join(", ")}`, 400);
  }
}

/**
 * Resolve as colunas efetivas: interseção (solicitadas ∩ whitelist ∩ permitidas ao perfil).
 * - requested ausente/vazio => todas permitidas ao perfil (na ordem padrão).
 * - campo solicitado não permitido => omitido silenciosamente.
 */
export function resolveFields<T>(
  defs: readonly FieldDef<T>[],
  canViewSensitive: boolean,
  requested: readonly string[] | null | undefined,
): FieldDef<T>[] {
  const allowed = defs.filter((field) => !field.sensitive || canViewSensitive);
  if (!requested || requested.length === 0) return allowed;

  const wanted = new Set(requested);
  return allowed.filter((field) => wanted.has(field.key));
}

/** Parse de `fields` vindo da query: "a,b,c" ou string[] -> string[] normalizado. */
export function parseFieldsParam(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const raw = Array.isArray(value) ? value : String(value).split(",");
  const fields = raw.map((item) => String(item).trim()).filter((item) => item.length > 0);
  return fields.length > 0 ? Array.from(new Set(fields)) : undefined;
}
