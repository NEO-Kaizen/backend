import type {
  NotificationEventType,
  NotificationPayload,
} from "../notifications/notificationEvents.ts";

/**
 * Template padrão do Conector de e-mail (RF31).
 *
 * O conteúdo vem apenas do Payload — que já é a Allowlist da audiência e é
 * revalidado na borda. Nunca entram texto de Mensagem, nota interna, Status
 * interno/restrito, score ou campo de triagem.
 *
 * Spike do logo (épico RF31): só URL absoluta http(s) é renderizável nas
 * caixas de teste; sem ela, o fallback é o nome da plataforma em texto.
 */

export interface EmailPresentation {
  readonly primaryColor: string;
  readonly logoUrl: string | null;
  readonly platformName: string;
}

export interface RenderedEmail {
  readonly subject: string;
  readonly html: string;
  readonly text: string;
}

const EVENT_HEADINGS: Record<NotificationEventType, string> = {
  connector_failed: "Falha do Conector",
  status_changed: "Atualização de Status",
  mapping_scheduled: "Agendamento do Mapeamento",
  responsible_assigned: "Designação de Responsável",
  pending_item_created: "Nova Pendência",
  pending_item_reopened: "Pendência reaberta",
  pending_item_validated: "Pendência validada",
  pending_item_responded: "Resposta de Pendência",
  pending_item_responded_unassigned: "Resposta de Pendência",
  conversation_unlocked: "Conversa liberada",
  conversation_locked: "Conversa bloqueada",
  conversation_message_from_responsible: "Nova mensagem na Conversa",
  conversation_message_from_requester: "Nova mensagem na Conversa",
};

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char,
  );
}

/** URL absoluta http(s) — única forma aprovada pelo spike do logo. */
export function isRenderableLogoUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function allowlistedLines(payload: NotificationPayload): string[] {
  if (payload.type === "connector_failed") {
    return [payload.reason, `Operação ${payload.operationId}`];
  }

  const lines = [`Solicitação ${payload.protocol}`, payload.title];

  switch (payload.type) {
    case "status_changed":
      lines.push(`Novo Status: ${payload.newStatus}`);
      break;
    case "mapping_scheduled":
      lines.push(`Agendamento: ${payload.scheduledAt}`);
      break;
    case "responsible_assigned":
      lines.push(`Categoria: ${payload.category}`, `Status: ${payload.status}`);
      break;
    case "conversation_unlocked":
    case "conversation_locked":
    case "conversation_message_from_responsible":
    case "conversation_message_from_requester":
      lines.push(
        `${payload.actor.kind === "responsible" ? "Responsável" : "Solicitante"}: ${payload.actor.name}`,
      );
      break;
    case "pending_item_responded_unassigned":
      lines.push(payload.notice);
      break;
    default:
      break;
  }

  return lines;
}

function layout(
  presentation: EmailPresentation,
  heading: string,
  lines: readonly string[],
): { html: string; text: string } {
  const brand = isRenderableLogoUrl(presentation.logoUrl)
    ? `<img src="${escapeHtml(presentation.logoUrl)}" alt="${escapeHtml(presentation.platformName)}" height="40" />`
    : `<span>${escapeHtml(presentation.platformName)}</span>`;
  const body = lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("\n");

  return {
    html: `<!doctype html><html><body style="margin:0;padding:24px;background:#f6f7fb;font-family:Arial,sans-serif;color:#1b1f2a">
  <header style="border-bottom:4px solid ${escapeHtml(presentation.primaryColor)};padding-bottom:12px;margin-bottom:20px">${brand}</header>
  <h1 style="color:${escapeHtml(presentation.primaryColor)};font-size:20px">${escapeHtml(heading)}</h1>
  ${body}
  <footer style="margin-top:24px;font-size:12px;color:#5c6270">Mensagem automática do ${escapeHtml(presentation.platformName)}. Não responda este e-mail.</footer>
</body></html>`,
    text: [`${presentation.platformName} — ${heading}`, ...lines].join("\n"),
  };
}

/** Renderiza um Evento de Notificação para o canal de e-mail. */
export function renderNotificationEmail(
  payload: NotificationPayload,
  presentation: EmailPresentation,
): RenderedEmail {
  const heading = EVENT_HEADINGS[payload.type];
  const rendered = layout(presentation, heading, allowlistedLines(payload));

  return {
    subject:
      payload.type === "connector_failed"
        ? `${presentation.platformName} — Falha do Conector`
        : `${presentation.platformName} — ${payload.title} (${payload.protocol})`,
    ...rendered,
  };
}

/** E-mail de teste do administrador: não entra no registro operacional nem em retentativa. */
export function renderTestEmail(presentation: EmailPresentation): RenderedEmail {
  return {
    subject: `${presentation.platformName} — teste do Conector de e-mail`,
    ...layout(presentation, "Teste de configuração", [
      "Este é um e-mail de teste enviado pelo Conector de e-mail do MAAT.",
      "Se você recebeu esta mensagem, a configuração SMTP está funcionando.",
    ]),
  };
}
