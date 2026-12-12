import { getFieldSnapshot, FIELD_KEYS } from "../../shared/catalog/fieldCatalog.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import type { InternalRequestRow } from "../../shared/types/requests.ts";
import { attachmentDownloadUrl } from "../../shared/utils/attachmentUrl.ts";
import { normalizeIsoDate } from "../../shared/utils/date.ts";
import type {
  ConversationReferenceDTO,
  ConversationReferenceInput,
  ConversationReferenceType,
} from "../DTOs/conversations/Conversation.dto.ts";
import type { PendingItemRow } from "../pendingItems/pendingItems.repository.ts";
import type { RequestAttachmentRow } from "../requests/requests.repository.ts";

/** Valores curtos viram o segundo texto do chip; textos longos mostram só o nome. */
const MAX_REFERENCE_VALUE_LENGTH = 80;
const UNAVAILABLE_REFERENCE_NAME = "Indisponível";
const PENDENCY_STATUS_LABELS: Record<PendingItemRow["status"], string> = {
  requested: "Aguardando resposta",
  responded: "Respondida",
  validated: "Validada",
};

export interface ReferenceCatalogSource {
  protocol: string;
  request: InternalRequestRow;
  attachments: readonly RequestAttachmentRow[];
  pendencies: readonly PendingItemRow[];
}

function referenceKey(type: ConversationReferenceType, targetId: string): string {
  return `${type}:${targetId}`;
}

function chipValue(value: string | number | boolean | null): string | null {
  if (value === null) return null;
  if (typeof value === "boolean") return value ? "Sim" : "Não";

  const text = String(value).trim();
  if (text === "" || text.length > MAX_REFERENCE_VALUE_LENGTH) return null;
  return text;
}

function fieldReference(
  targetId: string,
  name: string,
  value: string | null,
): ConversationReferenceDTO {
  return {
    type: "field",
    targetId,
    name,
    value,
    available: true,
    downloadUrl: null,
  };
}

/**
 * Catálogo dos detalhes visíveis ao Solicitante, derivado do mesmo recorte do
 * acompanhamento: protocolo, Status público, Agendamento, campos do formulário,
 * anexos da solicitação/Pendência e Pendências do ciclo corrente. Dados
 * internos (triagem, priorização, Notas internas) não entram.
 */
export function buildReferenceCatalog(source: ReferenceCatalogSource): ConversationReferenceDTO[] {
  const { protocol, request, attachments, pendencies } = source;

  const fields: ConversationReferenceDTO[] = [
    fieldReference("request.protocol", "Protocolo", chipValue(request.protocol)),
    fieldReference("request.status", "Status", chipValue(request.public_status)),
  ];

  const meeting = normalizeIsoDate(request.meeting_scheduled_for);
  if (meeting) {
    fields.push(fieldReference("request.meeting", "Agendamento", chipValue(meeting)));
  }

  for (const fieldKey of FIELD_KEYS) {
    const snapshot = getFieldSnapshot(fieldKey, request);
    fields.push(fieldReference(fieldKey, snapshot.label, chipValue(snapshot.value)));
  }

  const attachmentEntries: ConversationReferenceDTO[] = attachments.map((attachment) => ({
    type: "attachment",
    targetId: attachment.attachment_id,
    name: attachment.file_name,
    value: null,
    available: true,
    downloadUrl: attachmentDownloadUrl(protocol, attachment.attachment_id),
  }));

  const pendencyEntries: ConversationReferenceDTO[] = pendencies.map((pendency) => ({
    type: "pendency",
    targetId: pendency.pending_item_id,
    name: pendency.field_label ? `Pendência — ${pendency.field_label}` : "Pendência",
    value: PENDENCY_STATUS_LABELS[pendency.status],
    available: true,
    downloadUrl: null,
  }));

  return [...fields, ...attachmentEntries, ...pendencyEntries];
}

/** Remove duplicatas preservando a ordem informada pelo autor. */
export function normalizeConversationReferences(
  references: readonly ConversationReferenceInput[],
): ConversationReferenceInput[] {
  const seen = new Set<string>();
  const normalized: ConversationReferenceInput[] = [];

  for (const reference of references) {
    const key = referenceKey(reference.type, reference.targetId);
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({ type: reference.type, targetId: reference.targetId });
  }

  return normalized;
}

/**
 * Só aceita Referências presentes no catálogo da própria solicitação. A
 * mensagem é genérica para não revelar a existência de alvos de terceiros.
 */
export function assertReferencesInCatalog(
  references: readonly ConversationReferenceInput[],
  catalog: readonly ConversationReferenceDTO[],
): void {
  if (references.length === 0) return;

  const available = new Set(catalog.map((entry) => referenceKey(entry.type, entry.targetId)));
  const hasInvalid = references.some(
    (reference) => !available.has(referenceKey(reference.type, reference.targetId)),
  );

  if (hasInvalid) {
    throw new AppError(
      "Referência inválida para esta solicitação.",
      400,
      "conversation_reference_invalid",
    );
  }
}

/**
 * Projeta as Referências guardadas com o valor atual do catálogo. Alvo que
 * deixou de existir vira “Indisponível”; a Referência nunca é apagada por isso.
 */
export function resolveConversationReferences(
  references: readonly ConversationReferenceInput[],
  catalog: readonly ConversationReferenceDTO[],
): ConversationReferenceDTO[] {
  const byKey = new Map(catalog.map((entry) => [referenceKey(entry.type, entry.targetId), entry]));

  return references.map(
    (reference) =>
      byKey.get(referenceKey(reference.type, reference.targetId)) ?? {
        type: reference.type,
        targetId: reference.targetId,
        name: UNAVAILABLE_REFERENCE_NAME,
        value: null,
        available: false,
        downloadUrl: null,
      },
  );
}
