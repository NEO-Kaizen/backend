import type { ContentDispositionType } from "../../../shared/utils/contentDisposition.ts";

/** Um Anexo pronto para ser enviado do disco (`GET .../attachments/{id}`). */
export interface AttachmentFileDownload {
  /** Caminho absoluto em disco — uso interno, nunca exposto na resposta. */
  absolutePath: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  disposition: ContentDispositionType;
}

/** Todos os Anexos da solicitação em um ZIP (`GET .../attachments/archive`). */
export interface AttachmentsArchiveDownload {
  fileName: string;
  content: Buffer;
}
