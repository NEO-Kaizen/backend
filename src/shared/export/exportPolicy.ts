import type { Role } from "../types/role.ts";

export type ExportResource = "queue" | "audit_logs";

export interface FieldDef<T> {
  key: string;
  header: string;
  width?: number;
  /** Perfis que podem ver este campo. Ausente = todos os perfis exportadores. */
  roles?: readonly Role[];
  value: (row: T) => string | number | Date | null | undefined;
}

const ADMIN_ONLY: readonly Role[] = ["Administrador"];
const MANAGER_AND_ADMIN: readonly Role[] = ["Gestor", "Administrador"];

/**
 * Campos da exportação da fila (ordem padrão).
 * A lista de "sensíveis por perfil" fica em `roles`: omita/ajuste aqui.
 */
export const queueExportFields = [
  { key: "protocol", header: "Protocolo", width: 20, roles: MANAGER_AND_ADMIN, value: (r) => r.protocol },
  { key: "createdAt", header: "Data de Abertura", width: 20, roles: MANAGER_AND_ADMIN, value: (r) => r.createdAt },
  { key: "area", header: "Área", width: 20, roles: MANAGER_AND_ADMIN, value: (r) => r.area },
  { key: "processName", header: "Processo", width: 28, roles: MANAGER_AND_ADMIN, value: (r) => r.processName },
  { key: "category", header: "Categoria", width: 24, roles: MANAGER_AND_ADMIN, value: (r) => r.category },
  { key: "status", header: "Status", width: 22, roles: MANAGER_AND_ADMIN, value: (r) => r.status },
  { key: "priority", header: "Prioridade", width: 16, roles: MANAGER_AND_ADMIN, value: (r) => r.priority },
  { key: "assignee", header: "Responsável", width: 24, roles: MANAGER_AND_ADMIN, value: (r) => r.assignee },
  { key: "mappingScheduledFor", header: "Data de Mapeamento", width: 20, roles: MANAGER_AND_ADMIN, value: (r) => r.mappingScheduledFor },
  { key: "updatedAt", header: "Data da Última Atualização", width: 24, roles: MANAGER_AND_ADMIN, value: (r) => r.updatedAt },
  { key: "triageResult", header: "Resultado da Triagem", width: 28, roles: MANAGER_AND_ADMIN, value: (r) => r.triageResult },
  { key: "completedAt", header: "Data de Conclusão", width: 20, roles: MANAGER_AND_ADMIN, value: (r) => r.completedAt },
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

/** Campos da exportação do histórico de logs (ordem padrão). */
export const auditLogExportFields = [
  { key: "audit_id", header: "ID", width: 10, roles: MANAGER_AND_ADMIN, value: (r) => r.audit_id },
  { key: "occurred_at", header: "Data/Hora", width: 22, roles: MANAGER_AND_ADMIN, value: (r) => r.occurred_at },
  { key: "entity_type", header: "Entidade", width: 18, roles: MANAGER_AND_ADMIN, value: (r) => r.entity_type },
  { key: "action_type", header: "Ação", width: 28, roles: MANAGER_AND_ADMIN, value: (r) => r.action_type },
  { key: "actor_name", header: "Usuário (ator)", width: 26, roles: MANAGER_AND_ADMIN, value: (r) => r.actor_name },
  { key: "entity_id", header: "ID da Entidade", width: 24, roles: MANAGER_AND_ADMIN, value: (r) => r.entity_id },
  // Sensíveis: apenas Administrador
  { key: "previous_value", header: "Valor Anterior", width: 36, roles: ADMIN_ONLY, value: (r) => r.previous_value },
  { key: "new_value", header: "Valor Novo", width: 36, roles: ADMIN_ONLY, value: (r) => r.new_value },
  { key: "note", header: "Nota/Justificativa", width: 36, roles: ADMIN_ONLY, value: (r) => r.note },
  { key: "last_technical_message", header: "Mensagem Técnica", width: 36, roles: ADMIN_ONLY, value: (r) => r.last_technical_message },
  { key: "ip_address", header: "IP", width: 18, roles: ADMIN_ONLY, value: (r) => r.ip_address },
  { key: "change_origin", header: "Origem", width: 18, roles: MANAGER_AND_ADMIN, value: (r) => r.change_origin },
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

export function isFieldAllowed<T>(field: FieldDef<T>, role: Role): boolean {
  return !field.roles || field.roles.includes(role);
}

/** Chaves válidas (whitelist do recurso), independente de perfil. */
export function allowedKeys<T>(defs: readonly FieldDef<T>[]): Set<string> {
  return new Set(defs.map((d) => d.key));
}

/**
 * Resolve as colunas efetivas: interseção (solicitadas ∩ whitelist ∩ permitidas ao perfil).
 * - requested=null/undefined => todas permitidas ao perfil (na ordem padrão).
 * - campo solicitado não permitido => omitido silenciosamente.
 */
export function resolveFields<T>(
  defs: readonly FieldDef<T>[],
  role: Role,
  requested: readonly string[] | null | undefined,
): FieldDef<T>[] {
  const byRole = defs.filter((d) => isFieldAllowed(d, role));
  if (!requested || requested.length === 0) return byRole;

  const wanted = new Set(requested);
  return byRole.filter((d) => wanted.has(d.key));
}

/** Parse de `fields` vindo da query: "a,b,c" ou string[] -> string[] normalizado. */
export function parseFieldsParam(value: unknown): string[] | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const raw = Array.isArray(value) ? value : String(value).split(",");
  const fields = raw
    .map((v) => String(v).trim())
    .filter((v) => v.length > 0);
  return fields.length > 0 ? Array.from(new Set(fields)) : undefined;
}