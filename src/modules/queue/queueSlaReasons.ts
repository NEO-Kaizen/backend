import type { SlaReason, SlaReasonCode } from "../../shared/types/queue.types.ts";

/**
 * Tradução da avaliação persistida para uma explicação curta e estável.
 *
 * Não recalcula SLA, não lê o motor e não expõe o payload interno: consome
 * somente as mensagens já persistidas e o vínculo corrente da avaliação.
 */
export type SlaEvaluationReasonInput = Readonly<{
  knowledgeState: string;
  publicavel: boolean;
  payload: unknown;
  stage?: string | null;
  policyVersionId?: number | string | null;
}>;

export type SlaReasonInput = Readonly<{
  priorityId: number | null;
  evaluation?: SlaEvaluationReasonInput;
}>;

const LABELS: Record<SlaReasonCode, string> = {
  "sem-avaliacao": "Avaliação de SLA ainda não disponível.",
  "sem-prioridade": "Sem prioridade definida; o SLA não pode ser calculado.",
  "aguardando-publicacao": "Avaliação concluída; aguardando publicação.",
  "politica-inaplicavel": "Não há política de SLA aplicável a este ciclo.",
  "configuracao-incompleta": "Configuração de SLA incompleta para a etapa atual.",
  "historico-insuficiente": "Histórico operacional insuficiente para calcular o SLA.",
  "informacao-insuficiente": "Informações insuficientes para calcular o SLA.",
  "nao-classificado": "SLA não classificado; motivo não detalhado.",
};

function payloadMessages(payload: unknown): string[] {
  if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return [];
  const p = payload as Record<string, unknown>;
  const conhecimento =
    typeof p.conhecimento === "object" && p.conhecimento !== null
      ? (p.conhecimento as Record<string, unknown>)
      : {};
  const lacunas = Array.isArray(conhecimento.lacunas) ? conhecimento.lacunas : [];
  const limitacoes = Array.isArray(p.limitacoes) ? p.limitacoes : [];
  return [...lacunas, ...limitacoes].filter(
    (x): x is string => typeof x === "string" && x.trim().length > 0 && x !== "matriz-aplicada",
  );
}

/** Código estável para uma mensagem já produzida pelo motor; nunca inventa causa. */
export function classifySlaReason(message: string): SlaReasonCode | null {
  const m = message.toLowerCase();
  if (m.includes("sem versão") || m.includes("sem versao") || m.includes("política"))
    return "politica-inaplicavel";
  if (
    m.includes("auditoria sem qualificação") ||
    m.includes("identidade não comprovada") ||
    m.includes("histórico")
  )
    return "historico-insuficiente";
  if (
    m.includes("configura") ||
    m.includes("meta") ||
    m.includes("etapa") ||
    m.includes("modo") ||
    m.includes("prioridade aplicada")
  )
    return "configuracao-incompleta";
  if (m.includes("cobertura") || m.includes("autoridade externa") || m.includes("sufici"))
    return "informacao-insuficiente";
  return null;
}

/**
 * Motivos para uma linha da fila. O chamador só deve anexar o resultado quando
 * `isSlaOverdue === null`; assim "aguardando-publicacao" nunca acompanha uma
 * classificação já publicada.
 */
export function composeSlaReasons(input: SlaReasonInput): SlaReason[] {
  const out = new Map<string, SlaReason>();
  const add = (code: SlaReasonCode, extra: Pick<SlaReason, "stage" | "policyVersion"> = {}) => {
    const key = [code, extra.stage ?? "", extra.policyVersion ?? ""].join("|");
    if (!out.has(key)) out.set(key, { code, label: LABELS[code], ...extra });
  };
  const e = input.evaluation;
  if (!e) {
    add(input.priorityId === null ? "sem-prioridade" : "sem-avaliacao");
    return [...out.values()];
  }
  const stage = e.stage?.trim() ? e.stage.trim() : undefined;
  const policyVersion =
    e.policyVersionId === null || e.policyVersionId === undefined
      ? undefined
      : String(e.policyVersionId);
  const extra = {
    ...(stage ? { stage } : {}),
    ...(policyVersion ? { policyVersion } : {}),
  };
  if (e.knowledgeState === "determinado") {
    if (e.publicavel) add("aguardando-publicacao", extra);
    return [...out.values()];
  }
  let mapped = false;
  for (const message of payloadMessages(e.payload)) {
    const code = classifySlaReason(message);
    if (!code) continue;
    add(code, extra);
    mapped = true;
  }
  if (!mapped) add("nao-classificado", extra);
  return [...out.values()];
}
