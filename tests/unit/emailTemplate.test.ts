import { describe, expect, it } from "vitest";
import {
  isRenderableLogoUrl,
  renderNotificationEmail,
  renderTestEmail,
} from "../../src/shared/email/emailTemplate.ts";
import type { EmailPresentation } from "../../src/shared/email/emailTemplate.ts";

const presentation: EmailPresentation = {
  primaryColor: "#00236f",
  logoUrl: "/uploads/portal/logo.svg",
  platformName: "MAAT",
};

describe("template de e-mail do Conector", () => {
  it("usa a cor primária da Aparência e só conteúdo da allowlist", () => {
    const rendered = renderNotificationEmail(
      {
        type: "status_changed",
        protocol: "MAAT-8K3P-9X2M",
        title: "Automatizar conciliação bancária",
        newStatus: "Aguardando mapeamento",
      },
      presentation,
    );

    expect(rendered.subject).toContain("MAAT-8K3P-9X2M");
    expect(rendered.html).toContain("#00236f");
    expect(rendered.html).toContain("Aguardando mapeamento");
    expect(rendered.text).toContain("Automatizar conciliação bancária");
  });

  it("cai para nome em texto quando a URL do logo não é absoluta", () => {
    const rendered = renderTestEmail(presentation);
    expect(rendered.html).not.toContain("<img");
    expect(rendered.html).toContain("MAAT");
  });

  it("renderiza logo apenas com URL absoluta http(s)", () => {
    expect(isRenderableLogoUrl("https://cdn.example.com/logo.svg")).toBe(true);
    expect(isRenderableLogoUrl("javascript:alert(1)")).toBe(false);
    expect(isRenderableLogoUrl("/uploads/portal/logo.svg")).toBe(false);

    const rendered = renderTestEmail({
      ...presentation,
      logoUrl: "https://cdn.example.com/logo.svg",
    });
    expect(rendered.html).toContain("<img");
  });

  it("nunca carrega texto de Mensagem, nota interna ou score", () => {
    const rendered = renderNotificationEmail(
      {
        type: "conversation_message_from_responsible",
        protocol: "MAAT-8K3P-9X2M",
        title: "Automatizar conciliação bancária",
        actor: { id: "2", name: "Ana Analista", kind: "responsible" },
      },
      presentation,
    );

    expect(rendered.html).toContain("Ana Analista");
    expect(rendered.html).not.toMatch(/texto da mensagem|nota interna|score/i);
  });

  it("renderiza o alerta operacional sem dado da Solicitação", () => {
    const rendered = renderNotificationEmail(
      {
        type: "connector_failed",
        connector: "email",
        reason: "Tentativas de envio esgotadas",
        operationId: "f0000000-0000-4000-8000-000000000001",
      },
      presentation,
    );

    expect(rendered.text).toContain("Tentativas de envio esgotadas");
    expect(rendered.text).toContain("f0000000-0000-4000-8000-000000000001");
  });
});
