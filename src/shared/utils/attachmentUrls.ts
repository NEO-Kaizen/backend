/**
 * Caminhos de download de Anexo (RF09) — relativos à base da API.
 *
 * Único construtor das URLs que os DTOs de detalhe expõem em `downloadUrl`,
 * para que o contrato e as rotas de `attachments.router.ts` não divirjam.
 */
export function buildAttachmentDownloadPath(protocol: string, attachmentId: string): string {
  return `/requests/${encodeURIComponent(protocol)}/attachments/${encodeURIComponent(attachmentId)}`;
}

export function buildAttachmentsArchivePath(protocol: string): string {
  return `/requests/${encodeURIComponent(protocol)}/attachments/archive`;
}
