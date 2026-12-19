import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import {
  requirePermission,
  requirePermissionIfSession,
} from "../../shared/middleware/requirePermission.ts";
import { requireAccessMode } from "../../shared/middleware/accessMode.ts";
import { requesterDualAuth } from "../../shared/middleware/dualAuth.ts";
import { uploadFields } from "../../shared/middleware/upload.ts";
import { postDuplicateCheck } from "../duplicates/duplicates.controller.ts";
import {
  duplicateCheckRateLimit,
  duplicateTrackingRateLimit,
} from "../duplicates/duplicates.rateLimit.ts";
import {
  getInternalRequestByProtocol,
  getRequestsByEmail,
  getRequestsByProtocol,
  getRequestDuplicates,
  getTracking,
  patchInternalAssignee,
  patchRequestStatus,
  postDiscardDuplicateSignaling,
  postRejectDuplicateSignalingCandidate,
  postReopenRequest,
  postRequest,
  postCancelRequest,
  getAssignees,
  patchAssignee,
  patchInternalRequestByProtocol,
} from "./requests.controller.ts";
import { patchRequesterRequest } from "./requests-requester-update.controller.ts";

const requestsRoutes = express.Router();

// Rotas de solicitação respeitam o modo de abertura do portal: em `PUBLIC`
// permanecem públicas; em `AUTHENTICATED` o `requireAccessMode` exige sessão.
// Com sessão, a chave de autoatendimento gate a operação (RBAC § 7).
requestsRoutes.get(
  "/",
  requireAccessMode(),
  requirePermissionIfSession("request:track"),
  getRequestsByEmail,
);

// Responsáveis pela triagem — lista de profissionais (issue #50).
requestsRoutes.get(
  "/assignees",
  authMiddleware,
  requirePermission("assignee_directory:read"),
  getAssignees,
);

// Alerta de duplicidade (RF16 — issue #209). Rota estática declarada antes de
// `/:protocol`; público em PUBLIC e sessão obrigatória em AUTHENTICATED, com
// rate limit por IP e resposta sem cache. Regras em
// `docs/rules/duplicate-detection.md`.
requestsRoutes.post(
  "/duplicates/check",
  duplicateCheckRateLimit,
  requireAccessMode(),
  postDuplicateCheck,
);

// Wire format em `src/docs/paths/requests.ts` (`patchInternalAssignee`): PATCH
// /requests/{protocol}/internal/assignee com body {assigneeId} | {mappingAssigneeId}
// (user_id string, XOR, null para remover). Regras em `docs/rules/assignment.md`.
// A chave request:assign faz o gate da operação; o service valida Custódia
// da solicitação e a Atribuibilidade do alvo. Mantida rota legada /:protocol/assignee.
requestsRoutes.patch(
  "/:protocol/internal/assignee",
  authMiddleware,
  requirePermission("request:assign"),
  patchInternalAssignee,
);

requestsRoutes.patch(
  "/:protocol/assignee",
  authMiddleware,
  requirePermission("request:assign"),
  patchAssignee,
);

// Acompanhamento do solicitante (regras em `docs/rules/pending-items.md`):
// dual-auth (cookie de sessão OU header `X-Requester-Identity`). Com sessão,
// `request:track` gate a operação e a linha é resolvida pela Posse no service.
// Declarado antes de `/:protocol` para não ser capturado por engano.
requestsRoutes.get(
  "/:protocol/tracking",
  requesterDualAuth,
  requirePermissionIfSession("request:track"),
  getTracking,
);
requestsRoutes.post(
  "/:protocol/reopen",
  authMiddleware,
  requirePermission("request:track"),
  postReopenRequest,
);

// Seção "Possíveis duplicidades" do Acompanhamento (RF16 —
// issue #211): mesma credencial dual e mesma autorização do `tracking`, com
// rate limit por IP e resposta sem cache. Com sessão, `request:track` gate a
// operação. O service exclui a própria Solicitação e devolve o DTO público
// do alerta.
requestsRoutes.get(
  "/:protocol/duplicates",
  duplicateTrackingRateLimit,
  requesterDualAuth,
  requirePermissionIfSession("request:track"),
  getRequestDuplicates,
);

// RF33.2 (issue #361): rejeição individual de candidata e descarte total da
// Sinalização. Exigem `request:status_change`; a Custódia da linha-fonte e a
// justificativa obrigatória são resolvidas no service (404 anti-enumeração).
// Declaradas antes de `/:protocol` para não serem capturadas por rotas
// parametrizadas genéricas.
requestsRoutes.post(
  "/:protocol/duplicates/signaling/candidates/:candidateProtocol/reject",
  authMiddleware,
  requirePermission("request:status_change"),
  postRejectDuplicateSignalingCandidate,
);
requestsRoutes.post(
  "/:protocol/duplicates/signaling/discard",
  authMiddleware,
  requirePermission("request:status_change"),
  postDiscardDuplicateSignaling,
);

// Motor de Status v4 (issue #124 — ver `docs/rules/requests-lifecycle.md`,
// seção Troca direta de status): troca de status única.
// `request:status_change` e Custódia são resolvidos no service; alvos
// restritos ou fora do fluxo exigem `request:status_override` global.
requestsRoutes.patch(
  "/:protocol/status",
  authMiddleware,
  requirePermission("request:status_change"),
  patchRequestStatus,
);

// Cancelamento pelo titular (RF07). A chave é o gate grosso: `request:track`
// em `own`; a Posse da linha é resolvida no service (404 anti-enumeração).
requestsRoutes.post(
  "/:protocol/cancel",
  authMiddleware,
  requirePermission("request:track"),
  postCancelRequest,
);

// Edição pelo titular (RF27, issue #261): rota nova, separada da edição
// interna. A chave `request:track` é o gate grosso; a Posse da linha
// (`requester_user_id`) e a elegibilidade são resolvidas no service (404
// anti-enumeração e 422 para Status/triagem). Nada muda na edição interna.
requestsRoutes.patch(
  "/:protocol",
  authMiddleware,
  requirePermission("request:track"),
  uploadFields,
  patchRequesterRequest,
);

requestsRoutes.get(
  "/:protocol",
  requireAccessMode(),
  requirePermissionIfSession("request:track"),
  getRequestsByProtocol,
);
requestsRoutes.get(
  "/:protocol/internal",
  authMiddleware,
  requirePermission("request:read"),
  getInternalRequestByProtocol,
);
// Atualização interna dos blocos editáveis; o service aplica Custódia assigned/all.
requestsRoutes.patch(
  "/:protocol/internal",
  authMiddleware,
  requirePermission("request:write"),
  patchInternalRequestByProtocol,
);

// O guard vem antes do `uploadFields` para não processar multipart de uma
// requisição que será rejeitada por falta de sessão ou de `request:create`.
requestsRoutes.post(
  "/",
  requireAccessMode(),
  requirePermissionIfSession("request:create"),
  uploadFields,
  postRequest,
);

export default requestsRoutes;
