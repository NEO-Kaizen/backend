import { lockRequestForWrite } from "../requests/requests.repository.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { recordAudit } from "../../shared/audit/auditLogger.ts";
import { recordAccessDeniedAttempt } from "../../shared/audit/accessDenied.ts";
import db from "../../database/conection.ts";
import { hasPermissionCustody } from "../../shared/access/custody.ts";
import type { PermissionActor } from "../../shared/access/permissionActor.ts";
import { canonicalJson } from "../../shared/utils/json.ts";
import { toSaoPauloDateOnly } from "../../shared/utils/date.ts";
import type {
  Classification,
  CriterionRow,
  PrioritySuggestionSignals,
} from "../../shared/types/prioritization.ts";
import type {
  EvaluatePrioritizationRequest,
  EvaluationSnapshot,
  SuggestPrioritizationRequest,
} from "../DTOs/prioritization/PrioritizationRequests.dto.ts";
import type {
  CriterionResponse,
  EvaluatePrioritizationResponse,
  ListCriteriaResponse,
  SuggestPrioritizationResponse,
} from "../DTOs/prioritization/PrioritizationResponse.dto.ts";
import { buildPrioritySuggestion, hasSuggestionRule } from "./prioritization.rules.ts";
import * as repository from "./prioritization.repository.ts";

export async function listActiveCriteria(): Promise<ListCriteriaResponse> {
  const rows = await repository.listActiveCriteria();
  const criteria: CriterionResponse[] = rows.map((row) => ({
    id: row.criterion_id,
    name: row.name,
    weight: row.weight,
  }));
  return { criteria };
}

/**
 * Exige Custódia de uma chave para o protocolo dado. Em caso negativo,
 * registra a tentativa de acesso negado e lança 403 — usado por
 * `evaluateScore` e `suggestPriority` para não duplicar o bloco.
 */
async function assertPermissionCustody(
  permissions: readonly import("../../shared/catalog/permissionCatalog.ts").EffectivePermission[],
  key: import("../../shared/catalog/permissionCatalog.ts").PermissionKey,
  actor: PermissionActor,
  responsibleIds: readonly (number | null | undefined)[],
  protocol: string,
  ipAddress: string | undefined,
  deniedNote: string,
): Promise<void> {
  const can = hasPermissionCustody(
    permissions,
    key,
    { userId: actor.id, email: actor.email },
    responsibleIds,
  );
  if (!can) {
    await recordAccessDeniedAttempt({
      entityType: "request",
      entityId: protocol,
      userId: actor.id,
      note: deniedNote,
      ipAddress,
      deniedPermissionKeys: [key],
    });
    throw new AppError("Acesso negado a esta solicitação", 403);
  }
}

/**
 * Avalia a priorização de uma solicitação (RN-007 / issue-51) e persiste na
 * mesma transação: estado atual (`prioritization_evaluations`) + trilha
 * imutável (`audit_history`, evento `prioritization.evaluate`, com snapshot
 * anterior e novo).
 */
export async function evaluateScore(
  protocol: string,
  payload: EvaluatePrioritizationRequest,
  actor: PermissionActor,
  ipAddress?: string,
): Promise<EvaluatePrioritizationResponse> {
  const observed = await repository.findRequestEvaluationContext(protocol);
  if (!observed) {
    throw new AppError("Solicitação não encontrada", 404);
  }

  await assertPermissionCustody(
    actor.permissions,
    "prioritization:write",
    actor,
    [observed.assigneeUserId],
    protocol,
    ipAddress,
    "Priorização negada: sem Custódia da solicitação.",
  );

  const criteria = await repository.listActiveCriteria();
  assertActiveCriteriaCount(criteria);
  assertCompleteNotes(payload.notes, criteria);

  const score = calculateScore(payload.notes, criteria);
  const classification = await classify(score);

  const snapshot: EvaluationSnapshot = {
    notes: payload.notes,
    score,
    classification,
  };

  const evaluation = await db.transaction(async (trx) => {
    await lockRequestForWrite(trx, observed.requestId);
    const current = await repository.findRequestEvaluationContext(protocol, trx);
    if (
      !current ||
      current.requestId !== observed.requestId ||
      current.reopenRef !== observed.reopenRef ||
      !hasPermissionCustody(
        actor.permissions,
        "prioritization:write",
        { userId: actor.id, email: actor.email },
        [current.assigneeUserId],
      )
    ) {
      throw new AppError(
        "Ciclo ou custódia da solicitação mudou.",
        409,
        "request_evaluation_conflict",
      );
    }
    const previous = await repository.findCurrentEvaluationForShare(trx, protocol);
    const previousSnapshot: EvaluationSnapshot | null = previous
      ? {
          notes: previous.notes,
          score: previous.score,
          classification: previous.classification,
        }
      : null;

    const row = await repository.upsertEvaluation(trx, {
      protocol,
      notes: payload.notes,
      score,
      classification,
      calculatedBy: actor.id,
    });

    await recordAudit(trx, {
      entityType: "prioritization",
      entityId: protocol,
      actionType: "prioritization.evaluate",
      userId: actor.id,
      previousValue: previousSnapshot ? canonicalJson(previousSnapshot) : null,
      newValue: canonicalJson(snapshot),
      note: payload.justification ?? null,
      changeOrigin: "manual",
    });

    return row;
  });

  return {
    protocol,
    score: evaluation.score,
    classification: evaluation.classification,
    calculatedAt: evaluation.calculated_at.toISOString(),
    calculatedBy: evaluation.calculated_by,
  };
}

const MAX_PRIORITIZATION_SCORE = 50;

/**
 * Sugestão de prioridade (RF30 / issue #322) — somente leitura.
 *
 * Reutiliza a Calculadora: exatamente 10 Critérios ativos, score por média
 * ponderada e classificação pelas faixas vigentes. Não grava avaliação, não
 * altera `requests.priority_id` e não cria evento de Auditoria.
 */
export async function suggestPriority(
  protocol: string,
  actor: PermissionActor,
  body?: SuggestPrioritizationRequest,
  ipAddress?: string,
): Promise<SuggestPrioritizationResponse> {
  const observed = await repository.findRequestSuggestionContext(protocol);
  if (!observed) {
    throw new AppError("Solicitação não encontrada", 404);
  }

  await assertPermissionCustody(
    actor.permissions,
    "prioritization:write",
    actor,
    [observed.assigneeUserId],
    protocol,
    ipAddress,
    "Sugestão de prioridade negada: sem Custódia da solicitação.",
  );

  const criteria = await repository.listActiveCriteria();
  assertActiveCriteriaCount(criteria);
  const missingRule = criteria.find((criterion) => !hasSuggestionRule(criterion.criterion_id));
  if (missingRule) {
    throw new AppError(
      `Sugestão indisponível: regra ausente para o critério ${missingRule.criterion_id}.`,
      500,
    );
  }

  const today = toSaoPauloDateOnly(new Date());
  if (!today) {
    throw new AppError("Sugestão indisponível: data corrente inválida.", 500);
  }

  // `observed.signals` já é o contrato compartilhado de Sinais (item 1 do
  // code review): não há cópia campo a campo entre repository e regras.
  // `preliminaryComplexity` vem do rascunho da Triagem no corpo da requisição.
  const signals: PrioritySuggestionSignals = {
    ...observed.signals,
    preliminaryComplexity: body?.triageDraft?.preliminaryComplexity ?? null,
  };
  const suggestion = buildPrioritySuggestion(signals, criteria, today);
  const score = calculateScore(suggestion.notes, criteria);
  const classification = await classify(score);

  return {
    protocol,
    suggestion: {
      ...suggestion,
      score,
      maxScore: MAX_PRIORITIZATION_SCORE,
      classification,
    },
  };
}

/**
 * Garante que os critérios ativos são exatamente os 10 oficiais da RN-007.
 * Configuração administrativa com contagem divergente recusa a avaliação para
 * não persistir scores incomparáveis historicamente.
 */
export function assertActiveCriteriaCount(criteria: CriterionRow[]): void {
  if (criteria.length !== 10) {
    throw new AppError(
      `Avaliação indisponível: esperados 10 critérios ativos (RN-007), encontrados ${criteria.length}.`,
      500,
    );
  }
}

/** Garante que as notas cobrem exatamente os critérios ativos. */
function assertCompleteNotes(notes: Record<string, number>, criteria: CriterionRow[]): void {
  const validIds = new Set(criteria.map((row) => row.criterion_id));

  const missing = criteria.filter((row) => notes[row.criterion_id] === undefined);
  if (missing.length > 0) {
    const list = limited(missing.map((row) => row.criterion_id));
    throw new AppError(`Notas obrigatórias ausentes: ${list}`, 400);
  }

  const unknown = Object.keys(notes).filter((key) => !validIds.has(key));
  if (unknown.length > 0) {
    throw new AppError(`Critérios inválidos: ${limited(unknown)}`, 400);
  }
}

/** Limita a lista ecoada em mensagens de erro (defesa contra payloads grandes). */
function limited(ids: string[]): string {
  const shown = ids.slice(0, 10).join(", ");
  return ids.length > 10 ? `${shown}… (+${ids.length - 10} mais)` : shown;
}

/** Média ponderada normalizada ×10 — RN-007 (issue-51). Resultado em 10..50. */
export function calculateScore(notes: Record<string, number>, criteria: CriterionRow[]): number {
  const somaPonderada = criteria.reduce(
    (acc, row) => acc + (notes[row.criterion_id] ?? 0) * row.weight,
    0,
  );
  const somaPesos = criteria.reduce((acc, row) => acc + row.weight, 0);

  if (somaPesos <= 0) {
    throw new AppError("Soma dos pesos dos critérios deve ser maior que zero", 500);
  }

  return Number(((somaPonderada / somaPesos) * 10).toFixed(1));
}

/** Deriva a classificação RN-008 lendo as faixas da tabela `priorities`. */
async function classify(score: number): Promise<Classification> {
  const range = await repository.findRangeByScore(score);
  if (!range) {
    throw new AppError(`Nenhuma faixa de prioridade encontrada para o score ${score}`, 500);
  }
  return range.level;
}
