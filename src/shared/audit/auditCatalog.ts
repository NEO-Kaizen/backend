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
    actions: ["evaluate"],
  },
  request: {
    label: "Solicitações",
    actions: [
      "assign",
      "reassign",
      "unassign",
      "status_change",
      "update",
      "triage",
      // Motor de Status v4 (issue #124): bypass de perfil/restrição do
      // `PATCH /requests/:protocol/status` e tentativas de acesso negado.
      "override_status_admin",
      "access_denied",
    ],
  },
  mapping: {
    label: "Mapeamento",
    actions: ["assign", "save", "complete"],
  },
  settings: {
    label: "Configuração do portal",
    actions: ["update"],
  },
  pending_item: {
    label: "Pendências",
    actions: ["create", "respond", "attach", "validate", "reopen"],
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

/** União de todas as ações compostas válidas, por entidade. */
export type AuditActionName = {
  [E in AuditEntityType]: ComposedAuditAction<E>;
}[AuditEntityType];

/**
 * Rótulos de exibição das ações auditáveis.
 *
 * A UI usa este vocabulário para exibir os eventos; a busca textual consulta
 * os rótulos além dos códigos persistidos, para encontrar o que está na tela.
 */
export const auditActionLabels: Record<AuditActionName, string> = {
  "user.create": "Usuário criado",
  "user.activate": "Usuário ativado",
  "user.deactivate": "Usuário desativado",
  "user.reset_password": "Senha redefinida",
  "user.change_password": "Senha alterada",
  "user.update_profile": "Perfil de usuário atualizado",
  "user.update": "Usuário atualizado",
  "prioritization.evaluate": "Priorização avaliada",
  "request.assign": "Solicitação atribuída",
  "request.reassign": "Responsável alterado",
  "request.unassign": "Atribuição removida",
  "request.status_change": "Status alterado",
  "request.update": "Solicitação atualizada",
  "request.triage": "Triagem registrada",
  "request.override_status_admin": "Status definido por override (Administrador)",
  "request.access_denied": "Acesso negado à mudança de status",
  "mapping.assign": "Mapeamento atribuído",
  "mapping.save": "Mapeamento salvo",
  "mapping.complete": "Mapeamento concluído",
  "settings.update": "Configuração do portal atualizada",
  "pending_item.create": "Pendência criada",
  "pending_item.respond": "Pendência respondida",
  "pending_item.attach": "Anexo adicionado à pendência",
  "pending_item.validate": "Pendência validada",
  "pending_item.reopen": "Pendência reaberta",
};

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
