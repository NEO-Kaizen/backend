import fs from "node:fs/promises";
import type { AuthenticatedUser } from "../../shared/types/user.ts";
import type { EffectivePermission } from "../../shared/catalog/permissionCatalog.ts";
import {
  custodyFor,
  denyRequestAccess,
  hasAnyResponsibleCustody,
  isRequesterOwner,
  permissionActorFromRequest,
  requesterOwnershipFromRow,
} from "../../shared/access/requestAccess.ts";
import { assertPublicIdentity, PUBLIC_IDENTITY_ERROR } from "../../shared/access/publicIdentity.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import { resolvePrivateAttachmentPath } from "../../shared/storage/fileStorage.ts";
import { getCachedSolicitationMode } from "../portalConfig/portalConfig.cache.ts";
import { canReadConversation } from "../conversations/conversations.service.ts";
import * as conversationsRepository from "../conversations/conversations.repository.ts";
import * as repository from "./attachments.repository.ts";
import type { ChangeOrigin } from "../../shared/audit/auditCatalog.ts";
import { hasAdministrativeAuditOrigin } from "../../shared/access/custody.ts";
import type { PermissionActor } from "../../shared/access/requestAccess.ts";
import Config from "../../configs.ts";
import { resolveStoredFilePath } from "../../shared/storage/fileStorage.ts";
import { buildZipArchive, toUniqueEntryNames } from "../../shared/storage/zipArchive.ts";
import type { ContentDispositionType } from "../../shared/utils/contentDisposition.ts";
import type { InternalRequestRow } from "../../shared/types/requests.ts";
import type {
  AttachmentFileDownload,
  AttachmentsArchiveDownload,
} from "../DTOs/attachments/AttachmentDownload.dto.ts";
import { findInternalRequestByProtocol } from "../requests/requests.repository.ts";

export interface AttachmentCaller {
  user?: AuthenticatedUser;
  permissions?: readonly EffectivePermission[];
  requesterIdentity?: { name: string; email: string } | null;
}

export interface AttachmentDownload {
  filePath: string;
  fileName: string;
  mimeType: string;
}

/**
 * Autoriza o download pela sessão interna (`request:read` + custódia atual) ou
 * pela Posse do Solicitante (`request:track` em `own`). A rota já garantiu que
 * a sessão tem ao menos uma das chaves; aqui a linha é resolvida.
 */
async function assertSessionAccess(
  request: repository.RequestAccessRow,
  caller: AttachmentCaller,
  protocol: string,
  ipAddress: string | undefined,
): Promise<void> {
  const actor = permissionActorFromRequest(caller);
  const canReadAssigned = hasAnyResponsibleCustody(actor, "request:read", [
    request.assignee_user_id,
    request.mapping_user_id,
  ]);
  const canTrackOwn =
    custodyFor(actor, "request:track") === "own" &&
    isRequesterOwner(actor, requesterOwnershipFromRow(request));

  if (canReadAssigned || canTrackOwn) return;

  return denyRequestAccess(protocol, actor.id, ipAddress, "download de anexo sem custódia");
}

async function resolveDownload(attachment: {
  file_path: string;
  file_name: string;
  content_type: string;
}): Promise<AttachmentDownload> {
  const filePath = resolvePrivateAttachmentPath(attachment.file_path);

  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error("not a file");
  } catch {
    throw new AppError("Anexo não encontrado", 404);
  }

  return {
    filePath,
    fileName: attachment.file_name,
    mimeType: attachment.content_type,
  };
}

/**
 * Resolve o binário do anexo somente depois de validar a linha. O público usa a
 * mesma prova de identidade do acompanhamento e recebe o mesmo 401 genérico
 * para identidade divergente ou protocolo inexistente.
 */
export async function getAttachmentDownload(
  protocol: string,
  attachmentId: string,
  caller: AttachmentCaller,
  ipAddress: string | undefined,
): Promise<AttachmentDownload> {
  const normalizedProtocol = protocol.trim();

  if (caller.user) {
    const actor = permissionActorFromRequest(caller);
    const request = await repository.findRequestAccessByProtocol(normalizedProtocol);

    if (!request) {
      return denyRequestAccess(
        normalizedProtocol,
        actor.id,
        ipAddress,
        "download de anexo sem solicitação",
      );
    }

    await assertSessionAccess(request, caller, normalizedProtocol, ipAddress);

    const attachment = await repository.findAttachmentByRequest(attachmentId, request.request_id);
    if (!attachment) throw new AppError("Anexo não encontrado", 404);

    return resolveDownload(attachment);
  }

  const mode = await getCachedSolicitationMode();
  if (mode !== "PUBLIC") {
    throw new AppError("Verificação indisponível no modo atual", 403);
  }

  const request = await repository.findRequestAccessByProtocol(normalizedProtocol);
  if (!request) {
    throw new AppError(PUBLIC_IDENTITY_ERROR, 401);
  }

  assertPublicIdentity(caller.requesterIdentity ?? null, request);

  const attachment = await repository.findAttachmentByRequest(attachmentId, request.request_id);
  if (!attachment) throw new AppError("Anexo não encontrado", 404);

  return resolveDownload(attachment);
}

/**
 * Download de anexo da Conversa. A audiência é a mesma da leitura da Conversa
 * (`conversation:read`/`request:track`); o anônimo usa a identidade pública do
 * acompanhamento. Anexo de Mensagem removida responde 404 e só é recuperável
 * pela Auditoria (#262).
 */
export async function getConversationAttachmentDownload(
  protocol: string,
  attachmentId: string,
  caller: AttachmentCaller,
  ipAddress: string | undefined,
): Promise<AttachmentDownload> {
  const normalizedProtocol = protocol.trim();

  if (caller.user) {
    const actor = permissionActorFromRequest(caller);
    const context = await conversationsRepository.findConversationContext(normalizedProtocol);

    if (!context) {
      return denyRequestAccess(
        normalizedProtocol,
        actor.id,
        ipAddress,
        "download de anexo da Conversa sem solicitação",
      );
    }

    if (!canReadConversation(context, actor)) {
      return denyRequestAccess(
        normalizedProtocol,
        actor.id,
        ipAddress,
        "download de anexo da Conversa sem custódia",
        ["conversation:read"],
      );
    }

    const attachment = await repository.findConversationAttachment(
      attachmentId,
      context.request_id,
    );
    if (!attachment) throw new AppError("Anexo não encontrado", 404);

    return resolveDownload(attachment);
  }

  const mode = await getCachedSolicitationMode();
  if (mode !== "PUBLIC") {
    throw new AppError("Verificação indisponível no modo atual", 403);
  }

  const request = await repository.findRequestAccessByProtocol(normalizedProtocol);
  if (!request) {
    throw new AppError(PUBLIC_IDENTITY_ERROR, 401);
  }

  assertPublicIdentity(caller.requesterIdentity ?? null, request);

  const attachment = await repository.findConversationAttachment(attachmentId, request.request_id);
  if (!attachment) throw new AppError("Anexo não encontrado", 404);

  return resolveDownload(attachment);
}

// --- RF09 (sessão): download auditado + ZIP ---

const ATTACHMENT_NOT_FOUND_MESSAGE = "Anexo não encontrado";
const FILE_UNAVAILABLE_CODE = "attachment_file_unavailable";
const FILE_UNAVAILABLE_MESSAGE =
  "O arquivo deste anexo não está disponível para download. Contate o suporte.";
const NO_ATTACHMENTS_CODE = "request_has_no_attachments";
const DENIAL_DETAIL = "download de anexo sem Posse nem Custódia";

interface AccessibleRequest {
  request: InternalRequestRow;
  /** O ator é o Solicitante da linha (Posse via `request:track`). */
  isOwner: boolean;
}

/**
 * Autorização do RF09 (`docs/rules/attachments.md`, contrato RBAC § 1.2):
 * - Posse: `request:track` + ator é o Solicitante da linha — a mesma regra do
 *   acompanhamento autenticado (`isRequesterOwner`);
 * - Custódia: `request:read` em `assigned` (Responsável da triagem **ou** do
 *   Mapeamento corrente) ou `all` — a mesma regra do detalhe interno.
 *
 * Linha inexistente ou fora do alcance recebe o 404 uniforme e registra a
 * Tentativa (`request.access_denied`), como os demais domínios de solicitação.
 */
async function resolveAccessibleRequest(
  protocol: string,
  actor: PermissionActor,
  ip: string | undefined,
): Promise<AccessibleRequest> {
  const request = await findInternalRequestByProtocol(protocol);
  if (!request) {
    // Recurso inexistente não é recusa de Permissão: nenhuma chave vai para a trilha.
    return denyRequestAccess(protocol, actor.id, ip, DENIAL_DETAIL);
  }

  const isOwner =
    custodyFor(actor, "request:track") !== undefined &&
    isRequesterOwner(
      { id: actor.id, email: actor.email },
      { requesterUserId: request.requester_user_id, requesterEmail: request.requester_email },
    );
  if (isOwner) return { request, isOwner };

  if (
    hasAnyResponsibleCustody(actor, "request:read", [
      request.assignee_user_id,
      request.mapping_user_id,
    ])
  ) {
    return { request, isOwner };
  }

  return denyRequestAccess(protocol, actor.id, ip, DENIAL_DETAIL, [
    "request:track",
    "request:read",
  ]);
}

/** Origem da auditoria sem comparar nomes de Perfil (rótulos são mutáveis). */
function changeOriginOf(actor: PermissionActor, isOwner: boolean): ChangeOrigin {
  if (isOwner) return "requester";
  if (hasAdministrativeAuditOrigin(actor.permissions)) return "admin";
  return "internal";
}

function fileUnavailable(): AppError {
  return new AppError(FILE_UNAVAILABLE_MESSAGE, 404, FILE_UNAVAILABLE_CODE);
}

function isMissingFileError(err: unknown): boolean {
  return (
    err instanceof Error &&
    "code" in err &&
    (err.code === "ENOENT" || err.code === "ENOTDIR" || err.code === "EISDIR")
  );
}

async function assertFileExists(absolutePath: string): Promise<void> {
  try {
    const stat = await fs.stat(absolutePath);
    if (!stat.isFile()) throw fileUnavailable();
  } catch (err) {
    if (isMissingFileError(err)) throw fileUnavailable();
    throw err;
  }
}

async function readStoredFile(absolutePath: string): Promise<Buffer> {
  try {
    return await fs.readFile(absolutePath);
  } catch (err) {
    if (isMissingFileError(err)) throw fileUnavailable();
    throw err;
  }
}

/**
 * Prepara um Anexo para visualização (`inline`) ou download (`attachment`).
 * O acesso é auditado (RN13) antes de o arquivo sair: sem registro, sem arquivo.
 */
export async function prepareAttachmentDownload(
  protocol: string,
  attachmentId: string,
  disposition: ContentDispositionType,
  actor: PermissionActor,
  ip: string | undefined,
): Promise<AttachmentFileDownload> {
  const { request, isOwner } = await resolveAccessibleRequest(protocol, actor, ip);

  const attachment = await repository.findRequestAttachment(request.request_id, attachmentId);
  if (!attachment) {
    throw new AppError(ATTACHMENT_NOT_FOUND_MESSAGE, 404);
  }

  const absolutePath = resolveStoredFilePath(attachment.file_path, Config.ATTACHMENT_DIR);
  if (!absolutePath) throw fileUnavailable();
  await assertFileExists(absolutePath);

  await repository.recordAttachmentAccess({
    entityType: "request",
    actionType:
      disposition === "inline" ? "request.view_attachment" : "request.download_attachment",
    entityId: request.protocol,
    userId: actor.id,
    newValue: attachment.file_name,
    note: `attachment_id=${attachment.attachment_id}`,
    ipAddress: ip ?? null,
    changeOrigin: changeOriginOf(actor, isOwner),
  });

  return {
    absolutePath,
    fileName: attachment.file_name,
    mimeType: attachment.content_type,
    sizeBytes: Number(attachment.size_bytes),
    disposition,
  };
}

/**
 * Empacota todos os Anexos da solicitação (originais e de Pendências) em um
 * ZIP. Se algum arquivo estiver indisponível, falha por inteiro em vez de
 * entregar um pacote incompleto sem aviso.
 */
export async function prepareAttachmentsArchive(
  protocol: string,
  actor: PermissionActor,
  ip: string | undefined,
): Promise<AttachmentsArchiveDownload> {
  const { request, isOwner } = await resolveAccessibleRequest(protocol, actor, ip);

  const attachments = await repository.listRequestAttachments(request.request_id);
  if (attachments.length === 0) {
    throw new AppError("Esta solicitação não possui anexos.", 404, NO_ATTACHMENTS_CODE);
  }

  const absolutePaths = attachments.map((attachment) =>
    resolveStoredFilePath(attachment.file_path, Config.ATTACHMENT_DIR),
  );
  if (absolutePaths.some((absolutePath) => absolutePath === null)) {
    throw fileUnavailable();
  }

  // Leituras independentes; o total é limitado pelo teto de Anexos por
  // solicitação (10 MB cada) — cabe em memória sem streaming.
  const contents = await Promise.all(
    absolutePaths.map((absolutePath) => readStoredFile(absolutePath as string)),
  );
  const entryNames = toUniqueEntryNames(attachments.map((attachment) => attachment.file_name));

  const content = buildZipArchive(
    attachments.map((attachment, index) => ({
      name: entryNames[index] ?? attachment.file_name,
      content: contents[index] ?? Buffer.alloc(0),
      modifiedAt: new Date(attachment.uploaded_at),
    })),
  );

  await repository.recordAttachmentAccess({
    entityType: "request",
    actionType: "request.download_attachments",
    entityId: request.protocol,
    userId: actor.id,
    newValue: `${attachments.length} ${attachments.length === 1 ? "anexo" : "anexos"}`,
    note: entryNames.join(", "),
    ipAddress: ip ?? null,
    changeOrigin: changeOriginOf(actor, isOwner),
  });

  return { fileName: `anexos-${request.protocol}.zip`, content };
}
