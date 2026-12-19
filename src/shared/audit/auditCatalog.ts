/**
 * Catálogo único de auditoria — fonte de verdade para entidades e ações.
 *
 * COMO USAR: ao chamar `recordAudit`, o autocomplete do editor mostra as
 * entidades (`entityType`) e restringe as ações (`actionType`) válidas da
 * entidade escolhida. Digitar algo fora do catálogo é erro de tipo (e o
 * guard de runtime rejeita valores dinâmicos antes do INSERT).
 *
 * Convenção de `actionType`: sempre `<entidade>.<ação>`, e o valor é
 * COMPOSTO automaticamente a partir deste catálogo — nunca digite
 * `"user.deactivate"` na mão em outro lugar.
 */
export const auditCatalog = {
  user: {
    label: "Usuários",
    actions: [
      "create",
      "activate",
      "deactivate",
      "reset_password",
      "change_password",
      "update_profile",
      "update",
    ],
  },
  prioritization: {
    label: "Priorização",
    actions: ["evaluate", "access_denied"],
  },
  request: {
    label: "Solicitações",
    actions: [
      "assign",
      "reassign",
      "unassign",
      "status_change",
      "reopen",
      "update",
      "triage",
      // RF25 (issue #304): vínculo Solicitação duplicada → principal.
      "mark_duplicate",
      // Motor de Status v4 (issue #124): bypass de perfil/restrição do
      // `PATCH /requests/:protocol/status` e tentativas de acesso negado.
      "override_status_admin",
      "status_override",
      "access_denied",
      // RF09 + RN13: visualização e download de Anexos da solicitação.
      "view_attachment",
      "download_attachment",
      "download_attachments",
    ],
  },
  sla_pause: {
    label: "Pausas de SLA",
    actions: ["pause", "resume"],
  },
  queue: {
    label: "Fila",
    actions: ["access_denied"],
  },
  // `reports` (plural) registra recusas de acesso das rotas de relatórios;
  // `report` (singular) preserva o namespace das ações de exportação XLSX
  // publicado no contrato (`report.export_queue`/`report.export_audit_logs`).
  reports: {
    label: "Relatórios",
    actions: ["access_denied"],
  },
  report: {
    label: "Relatórios",
    actions: ["export_queue", "export_audit_logs"],
  },
  mapping: {
    label: "Mapeamento",
    actions: [
      "assign",
      "save",
      "complete",
      // Ciclo de vida do agendamento de reunião (RF06 / issue #263).
      "appointment_confirmed",
      "appointment_cancelled",
      "appointment_rescheduled",
    ],
  },
  settings: {
    label: "Configuração do portal",
    actions: ["update"],
  },
  pending_item: {
    label: "Pendências",
    actions: ["create", "respond", "attach", "validate", "reopen"],
  },
  profile: {
    label: "Perfis",
    actions: ["create", "update", "activate", "deactivate", "duplicate"],
  },
  conversation: {
    label: "Conversas",
    actions: ["unlock", "lock"],
  },
  conversation_message: {
    label: "Mensagens da Conversa",
    actions: ["create", "edit", "delete", "moderate"],
  },
  sla_policy: {
    label: "Política de SLA",
    actions: ["create", "activate"],
  },
  sla_calendar: {
    label: "Calendário oficial",
    actions: ["update"],
  },
  sla_holiday: {
    label: "Feriados de SLA",
    actions: ["create", "remove"],
  },
  // Chave de auditoria mantida como `sla_alert_rule` pela issue #293 e pela
  // tabela `sla_alert_rules`; o termo de domínio público é Gatilho de consumo.
  sla_alert_rule: {
    label: "Gatilhos de consumo",
    actions: ["update"],
  },
  // RF31: atos de ator sobre a configuração global dos Conectores. As
  // tentativas/resultados de entrega ficam no registro operacional próprio,
  // não nesta trilha.
  connector: {
    label: "Conectores",
    actions: ["configure", "credential_update", "activate", "deactivate", "test", "reprocess"],
  },
} as const;

/** Nome de entidade auditável — ex.: "user". */
export type AuditEntityType = keyof typeof auditCatalog;

/**
 * Origens de alteração gravadas em `audit_history.change_origin`.
 *
 * Restrito na escrita (via `recordAudit`). Na leitura, o contrato expõe
 * `string` porque o banco pode conter valores históricos fora desta lista.
 */
export type ChangeOrigin =
  "user" | "admin" | "system" | "requester" | "manual" | "internal" | "self";

/** Ação curta válida de uma entidade — ex.: "deactivate". */
export type AuditActionOf<E extends AuditEntityType> = (typeof auditCatalog)[E]["actions"][number];

/** `actionType` composto e já restrito — ex.: "user.deactivate". */
export type ComposedAuditAction<E extends AuditEntityType> = `${E}.${AuditActionOf<E>}`;

/** Guard de runtime para `entityType` (protege valores dinâmicos). */
export function isAuditEntityName(value: string): value is AuditEntityType {
  return Object.prototype.hasOwnProperty.call(auditCatalog, value);
}

/** Guard de runtime para `actionType` composto de uma determinada entidade. */
export function isComposedAuditAction<E extends AuditEntityType>(
  entity: E,
  value: string,
): value is ComposedAuditAction<E> {
  return (auditCatalog[entity].actions as readonly string[]).some(
    (action) => value === `${entity}.${action}`,
  );
}
