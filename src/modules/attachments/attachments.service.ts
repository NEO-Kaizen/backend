import fs from "node:fs";
import { AppError } from "../../shared/errors/AppError.ts";
import type { ChangeOrigin } from "../../shared/audit/auditCatalog.ts";
import { resolveStoredFilePath } from "../../shared/storage/fileStorage.ts";
import { buildZipArchive, toUniqueEntryNames } from "../../shared/storage/zipArchive.ts";
import type { ContentDispositionType } from "../../shared/utils/contentDisposition.ts";
import { isRequestOwner } from "../../shared/utils/requestOwnership.ts";
import type { InternalRequestRow } from "../../shared/types/requests.ts";
import type {
  AttachmentActor,
  AttachmentFileDownload,
  AttachmentsArchiveDownload,
} from "../DTOs/attachments/AttachmentDownload.dto.ts";
import { findInternalRequestByProtocol } from "../requests/requests.repository.ts";
import * as repository from "./attachments.repository.ts";

const NOT_FOUND_MESSAGE = "Protocolo não encontrado";
const ATTACHMENT_NOT_FOUND_MESSAGE = "Anexo não encontrado";
const FILE_UNAVAILABLE_CODE = "attachment_file_unavailable";
const FILE_UNAVAILABLE_MESSAGE =
  "O arquivo deste anexo não está disponível para download. Contate o suporte.";
const NO_ATTACHMENTS_CODE = "request_has_no_attachments";

/**
 * Autorização do RF09 (`docs/rules/attachments.md`):
 * - posse (`own`): qualquer perfil baixa os Anexos da solicitação que abriu;
 * - Gestor e Administrador: todas as solicitações;
 * - Analista: só as atribuídas (triagem ou mapeamento) — mesma regra do detalhe
 *   interno (`findInternalByProtocol`).
 *
 * Quem não tem vínculo interno recebe 404 (não revela a existência do
 * protocolo, como no acompanhamento); o Analista sem custódia recebe 403, como
 * no detalhe interno, pois já enxerga a solicitação na Fila.
 */
async function resolveAccessibleRequest(
  protocol: string,
  actor: AttachmentActor,
): Promise<InternalRequestRow> {
  const request = await findInternalRequestByProtocol(protocol);
  if (!request) {
    throw new AppError(NOT_FOUND_MESSAGE, 404);
  }

  if (isRequestOwner(request, { id: String(actor.id), email: actor.email })) {
    return request;
  }

  switch (actor.role) {
    case "Administrador":
    case "Gestor":
      return request;
    case "Analista": {
      const isAssigned =
        request.assignee_user_id === actor.id || request.mapping_user_id === actor.id;
      if (!isAssigned) {
        throw new AppError("Acesso negado a esta solicitação", 403);
      }
      return request;
    }
    case "Solicitante":
      throw new AppError(NOT_FOUND_MESSAGE, 404);
  }
}

function changeOriginOf(actor: AttachmentActor): ChangeOrigin {
  if (actor.role === "Solicitante") return "requester";
  if (actor.role === "Administrador") return "admin";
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
    const stat = await fs.promises.stat(absolutePath);
    if (!stat.isFile()) throw fileUnavailable();
  } catch (err) {
    if (isMissingFileError(err)) throw fileUnavailable();
    throw err;
  }
}

async function readStoredFile(absolutePath: string): Promise<Buffer> {
  try {
    return await fs.promises.readFile(absolutePath);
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
  actor: AttachmentActor,
  ip: string | undefined,
): Promise<AttachmentFileDownload> {
  const request = await resolveAccessibleRequest(protocol, actor);

  const attachment = await repository.findRequestAttachment(request.request_id, attachmentId);
  if (!attachment) {
    throw new AppError(ATTACHMENT_NOT_FOUND_MESSAGE, 404);
  }

  const absolutePath = resolveStoredFilePath(attachment.file_path);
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
    changeOrigin: changeOriginOf(actor),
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
  actor: AttachmentActor,
  ip: string | undefined,
): Promise<AttachmentsArchiveDownload> {
  const request = await resolveAccessibleRequest(protocol, actor);

  const attachments = await repository.listRequestAttachments(request.request_id);
  if (attachments.length === 0) {
    throw new AppError("Esta solicitação não possui anexos.", 404, NO_ATTACHMENTS_CODE);
  }

  const absolutePaths = attachments.map((attachment) =>
    resolveStoredFilePath(attachment.file_path),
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
    changeOrigin: changeOriginOf(actor),
  });

  return { fileName: `anexos-${request.protocol}.zip`, content };
}
