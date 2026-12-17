import { randomUUID } from "node:crypto";
import db from "../../../database/conection.ts";
import { recordAudit } from "../../../shared/audit/auditLogger.ts";
import { recordAccessDeniedAttempt } from "../../../shared/audit/accessDenied.ts";
import {
  hasAdministrativeAuditOrigin,
  hasPermissionCustody,
} from "../../../shared/access/custody.ts";
import type { PermissionKey } from "../../../shared/catalog/permissionCatalog.ts";
import { AppError } from "../../../shared/errors/AppError.ts";
import { ValidationError } from "../../../shared/errors/ValidationError.ts";
import type { CommittedNotification } from "../../../shared/notifications/emitNotification.ts";
import { publishCommittedNotifications } from "../../../shared/notifications/notificationEmitter.ts";
import {
  emitStatusChangedNotification,
  type StatusTarget,
} from "../../../shared/notifications/statusChangedNotification.ts";
import { publishRequestProjection } from "../../duplicates/projection.ts";
import { findEvaluationByProtocol, lockRequestForWrite } from "../requests.repository.ts";
import type { CreateTriagePayload, TriageAssessment } from "./triage.schema.ts";
import type { NamedPermissionActor } from "../../../shared/access/permissionActor.ts";
import * as repository from "./triage.repository.ts";
import type { RequestContextRow, ScreeningResult, StatusRow } from "./triage.repository.ts";

/**
 * Nomes canônicos dos Status de saída que carregam veredito de triagem.
 * `Elegível`/`Não elegível` são Status não-core e podem ser renomeados no
 * catálogo; a resolução por nome acompanha a dívida já registrada para a
 * transição automática (RN09).
 */
const ELIGIBLE_EXIT_STATUS = "Elegível";
const NOT_ELIGIBLE_EXIT_STATUS = "Não elegível";

/** Custódia de escrita da Triagem: user_id ligado a `requests.professional_id` (§5 RBAC). */
function hasTriageWriteCustody(
  actor: NamedPermissionActor,
  assigneeUserId: number | null,
): boolean {
  return hasPermissionCustody(
    actor.permissions,
    "triage:write",
    { userId: actor.id, email: actor.email },
    [assigneeUserId],
  );
}

/** Leitura da Triagem vale para o Responsável da triagem ou do mapeamento corrente. */
function hasTriageReadCustody(actor: NamedPermissionActor, request: RequestContextRow): boolean {
  return hasPermissionCustody(
    actor.permissions,
    "triage:read",
    { userId: actor.id, email: actor.email },
    [request.assignee_user_id, request.mapping_assignee_user_id],
  );
}

function recordTriageAccessDenied(
  protocol: string,
  actor: NamedPermissionActor,
  ipAddress: string | undefined,
  detail: string,
  deniedPermissionKeys: readonly PermissionKey[],
): Promise<void> {
  return recordAccessDeniedAttempt({
    entityType: "request",
    entityId: protocol,
    userId: actor.id,
    note: `Triagem negada: ${detail}`,
    ipAddress,
    deniedPermissionKeys,
  });
}

interface CommitTriageDecisionInput {
  protocol: string;
  request: RequestContextRow;
  triage: TriageAssessment;
  categoryId: number | null;
  exitStatus: StatusRow;
  screeningResult: ScreeningResult | null;
  actor: NamedPermissionActor;
  ipAddress?: string;
}

/**
 * Persiste o veredito da Triagem, a transição de Status, a auditoria e a
 * Notificação na mesma transação; devolve as Notificações gravadas para o
 * aviso pós-commit.
 */
async function commitTriageDecision(
  input: CommitTriageDecisionInput,
): Promise<CommittedNotification[]> {
  const { protocol, request, triage, categoryId, exitStatus, screeningResult, actor, ipAddress } =
    input;

  return db.transaction(async (trx) => {
    const current = await lockRequestForWrite(trx, request.request_id);
    if (
      !current ||
      current.status_id !== request.status_id ||
      current.reopen_ref !== request.reopen_ref ||
      current.professional_id !== request.professional_id
    ) {
      throw new AppError("Ciclo ou custódia da solicitação mudou.", 409, "request_triage_conflict");
    }

    // A ordem do fluxo é triagem → priorização → mapeamento: a priorização
    // precisa existir antes da conclusão. A leitura acontece na mesma
    // transação e depois do lock para não abrir janela entre a checagem e a
    // gravação. `findEvaluationByProtocol` mantém o filtro de ciclo
    // (`last_reopened_at`): avaliação anterior à reabertura não vale.
    const evaluation = await findEvaluationByProtocol(protocol, trx);
    if (!evaluation) {
      throw new AppError(
        "Conclua a priorização antes de finalizar a triagem.",
        409,
        "request_triage_conflict",
      );
    }

    await repository.insertTriage(request.request_id, triage, trx);
    await repository.applyRequestOutcome({
      protocol,
      categoryId,
      statusId: exitStatus.status_id,
      isStatusPublic: exitStatus.isPublic,
      lastTechnicalMessage: triage.lastTechnicalMessage,
      expectedStatusId: request.status_id,
      updatedBy: actor.email,
      screeningResult,
      trx,
    });

    // Status e Categoria da triagem são snapshots da projeção pública.
    await publishRequestProjection(trx, request.request_id);

    const triageAuditId = await recordAudit(trx, {
      entityType: "request",
      entityId: protocol,
      actionType: "request.triage",
      userId: actor.id,
      previousValue: JSON.stringify({
        status: request.status_name,
        category: request.category_name,
      }),
      newValue: JSON.stringify({
        triageId: triage.id,
        exitStatus: triage.exitStatus,
        status: exitStatus.name,
      }),
      // `note` = justificativa interna (conclusão da triagem); o retorno
      // público só é persistido quando o status de saída é público.
      note: triage.conclusionJustification,
      lastTechnicalMessage: exitStatus.isPublic ? triage.lastTechnicalMessage : null,
      ipAddress,
      changeOrigin: hasAdministrativeAuditOrigin(actor.permissions) ? "admin" : "internal",
    });

    // Liberação automática do responsável na conclusão da triagem. Evento só
    // quando havia vínculo; `previousValue` segue a convenção de
    // `request.unassign` (user_id do responsável anterior). Origem `system`.
    if (request.professional_id !== null) {
      await recordAudit(trx, {
        entityType: "request",
        entityId: protocol,
        actionType: "request.unassign",
        userId: actor.id,
        previousValue: request.assignee_user_id === null ? null : String(request.assignee_user_id),
        newValue: null,
        ipAddress,
        changeOrigin: "system",
      });
    }

    const statusTarget: StatusTarget = {
      statusId: exitStatus.status_id,
      isPublic: exitStatus.isPublic,
      // A query de `resolveExitStatus` garante `is_restricted=false`; o valor
      // projetado evita que a regra de audiência dependa de um literal.
      isRestricted: exitStatus.isRestricted,
    };

    // A mudança efetiva e a elegibilidade (público e não restrito) são
    // decididas por `emitStatusChangedNotification`.
    return emitStatusChangedNotification(trx, {
      source: "triage_verdict",
      auditId: triageAuditId,
      requestId: request.request_id,
      protocol: request.protocol,
      title: request.title,
      newStatus: exitStatus.name,
      actorUserId: actor.id,
      requesterUserId: request.requester_user_id,
      previousStatusId: request.status_id,
      targetStatus: statusTarget,
    });
  });
}

export async function getTriage(
  protocol: string,
  actor: NamedPermissionActor,
  ipAddress?: string,
): Promise<TriageAssessment | null> {
  const request = await repository.findRequestContext(protocol);
  if (!request) {
    throw new AppError("Protocolo não encontrado", 404);
  }

  const canAccess = hasTriageReadCustody(actor, request);
  if (!canAccess) {
    await recordTriageAccessDenied(protocol, actor, ipAddress, "sem Custódia para ler a Triagem", [
      "triage:read",
    ]);
    throw new AppError("Acesso negado a esta solicitação", 403);
  }

  return repository.findLatestTriage(protocol);
}

export async function createTriage(
  protocol: string,
  payload: CreateTriagePayload,
  actor: NamedPermissionActor,
  ipAddress?: string,
): Promise<TriageAssessment> {
  const request = await repository.findRequestContext(protocol);
  if (!request) {
    throw new AppError("Protocolo não encontrado", 404);
  }

  // Status terminal não reabre o fluxo.
  if (request.status_is_terminal) {
    throw new AppError("Solicitação encerrada.", 422);
  }

  // O bypass administrativo vigente exige `request:status_override` global;
  // a Custódia de `triage:write` ainda é checada separadamente.
  if (request.status_is_restricted && !hasAdministrativeAuditOrigin(actor.permissions)) {
    await recordTriageAccessDenied(protocol, actor, ipAddress, "solicitação em Status restrito", [
      "request:status_override",
    ]);
    throw new AppError(
      "A Triagem não pode ser registrada enquanto a solicitação estiver em status restrito.",
      403,
      "INSUFFICIENT_ROLE_PERMISSIONS",
    );
  }

  const canAccess = hasTriageWriteCustody(actor, request.assignee_user_id ?? null);
  if (!canAccess) {
    await recordTriageAccessDenied(protocol, actor, ipAddress, "sem Custódia da solicitação", [
      "triage:write",
    ]);
    throw new AppError(
      "Você não tem permissão ou Custódia para registrar a Triagem.",
      403,
      "INSUFFICIENT_ROLE_PERMISSIONS",
    );
  }

  // Regras condicionais (aderência/justificativa, categoria de destino,
  // complexidade, riscos, exitStatus não-vazio) já são validadas pelo
  // `superRefine` de `createTriagePayloadSchema` no controller. Aqui restam
  // apenas as resoluções contra o banco.

  const exitStatus = await repository.resolveExitStatus(payload.exitStatus);
  if (!exitStatus) {
    throw new ValidationError(
      {
        exitStatus:
          "Status de saída deve ser um status ativo com triageMode conclusion_only e isRestricted=false",
      },
      "Validação falhou",
    );
  }
  if (exitStatus.isPublic && payload.lastTechnicalMessage == null) {
    throw new ValidationError(
      {
        lastTechnicalMessage:
          "Retorno ao solicitante obrigatório para status público (1..4000 caracteres).",
      },
      "Validação falhou",
    );
  }

  // Aderência é condição necessária (não suficiente) para elegibilidade:
  // não aderente não pode ter saída `Elegível`; aderente ainda pode seguir
  // para `Backlog` ou `Direcionado para outra área`.
  if (payload.adherentToScope === "Não" && exitStatus.name === ELIGIBLE_EXIT_STATUS) {
    throw new ValidationError(
      {
        exitStatus: "Solicitação não aderente ao escopo não pode ter saída Elegível.",
      },
      "Validação falhou",
    );
  }

  const screeningResult: ScreeningResult | null =
    exitStatus.name === ELIGIBLE_EXIT_STATUS
      ? "elegivel"
      : exitStatus.name === NOT_ELIGIBLE_EXIT_STATUS
        ? "nao_elegivel"
        : null;

  let categoryId: number | null = null;
  let categoryName = "";
  if (payload.changeCategory === "Sim") {
    const newCategory = await repository.resolveCategoryId(payload.newCategory);
    if (!newCategory) {
      throw new ValidationError(
        { newCategory: "Categoria de destino inválida ou inativa" },
        "Validação falhou",
      );
    }
    categoryId = newCategory.category_id;
    // Persiste o nome canônico (contrato: name-string) mesmo quando o
    // cliente envia o id numérico (compat).
    categoryName = newCategory.name;
  }

  const triage: TriageAssessment = {
    id: randomUUID(),
    adherentToScope: payload.adherentToScope,
    adherentJustification:
      payload.adherentToScope === "Não" ? payload.adherentJustification.trim() : "",
    changeCategory: payload.changeCategory,
    newCategory: payload.changeCategory === "Sim" ? categoryName : "",
    preliminaryComplexity:
      payload.adherentToScope === "Sim" ? payload.preliminaryComplexity.trim() : "",
    perceivedRisks: payload.adherentToScope === "Sim" ? payload.perceivedRisks.trim() : "",
    suggestedResponsible: payload.suggestedResponsible.trim(),
    suggestedResponsibleJustification: payload.suggestedResponsibleJustification.trim(),
    exitStatus: exitStatus.status_id,
    result: payload.result.trim(),
    conclusionJustification: payload.conclusionJustification.trim(),
    assignee: { id: String(actor.id), name: actor.name, email: actor.email },
    lastTechnicalMessage:
      exitStatus.isPublic && payload.lastTechnicalMessage != null
        ? payload.lastTechnicalMessage.trim()
        : null,
  };

  const committedNotifications = await commitTriageDecision({
    protocol,
    request,
    triage,
    categoryId,
    exitStatus,
    screeningResult,
    actor,
    ipAddress,
  });

  publishCommittedNotifications(committedNotifications);

  return triage;
}
