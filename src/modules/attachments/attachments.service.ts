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
