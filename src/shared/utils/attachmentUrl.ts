/** URL relativa do download autorizado de um anexo da solicitação. */
export function attachmentDownloadUrl(protocol: string, attachmentId: string): string {
  return `/requests/${encodeURIComponent(protocol)}/attachments/${attachmentId}`;
}
