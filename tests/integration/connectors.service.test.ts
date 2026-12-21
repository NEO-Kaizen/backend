import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ConnectorConfigRow,
  UpsertConfigInput,
} from "../../src/modules/connectors/connectors.repository.ts";
import { decryptCredential } from "../../src/shared/crypto/credentialCipher.ts";

vi.mock("../../src/database/conection.ts", () => ({
  default: { transaction: (callback: (trx: unknown) => unknown) => callback({}) },
}));

vi.mock("../../src/modules/connectors/connectors.repository.ts", () => ({
  lockConnectorConfig: vi.fn(),
  upsertConnectorConfig: vi.fn(),
}));

// Fronteira de auditoria mockada; o helper de domínio `recordConnectorAudit`
// é exercitado de verdade.
vi.mock("../../src/shared/audit/auditLogger.ts", () => ({ recordAudit: vi.fn() }));

const repository = await import("../../src/modules/connectors/connectors.repository.ts");
const auditLogger = await import("../../src/shared/audit/auditLogger.ts");
const service = await import("../../src/modules/connectors/connectors.service.ts");

function row(overrides: Partial<ConnectorConfigRow> = {}): ConnectorConfigRow {
  return {
    connector_id: "f0000000-0000-4000-8000-000000000001",
    kind: "email",
    provider: "smtp",
    host: "smtp.example.com",
    port: 587,
    sender_email: "maat@example.com",
    sender_name: "MAAT",
    credential_ciphertext: "cipher",
    credential_iv: "iv",
    credential_tag: "tag",
    is_active: false,
    last_sync_at: null,
    has_tested: false,
    last_test_at: null,
    last_test_result: null,
    last_error: null,
    last_error_kind: null,
    updated_by: 1,
    updated_at: new Date("2026-12-20T12:00:00.000Z"),
    ...overrides,
  };
}

function isUpsertInput(value: unknown): value is UpsertConfigInput {
  return (
    typeof value === "object" && value !== null && "provider" in value && "credential" in value
  );
}

function upsertInput(): UpsertConfigInput {
  const input = vi.mocked(repository.upsertConnectorConfig).mock.calls.at(0)?.at(0);
  if (!isUpsertInput(input)) throw new Error("upsertConnectorConfig não foi chamado");
  return input;
}

function auditActions(): string[] {
  return vi
    .mocked(auditLogger.recordAudit)
    .mock.calls.map((call) => call.at(1))
    .flatMap((entry) => (entry && "actionType" in entry ? [String(entry.actionType)] : []));
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repository.lockConnectorConfig).mockResolvedValue(row());
  vi.mocked(repository.upsertConnectorConfig).mockImplementation(async (input) =>
    row({
      host: input.host,
      port: input.port,
      sender_email: input.senderEmail,
      sender_name: input.senderName,
      is_active: input.isActive,
      credential_ciphertext: input.credential?.ciphertext ?? "cipher",
      credential_iv: input.credential?.iv ?? "iv",
      credential_tag: input.credential?.tag ?? "tag",
    }),
  );
  vi.mocked(auditLogger.recordAudit).mockResolvedValue("1");
});

describe("configuração do Conector de e-mail", () => {
  it("cifra a credencial e devolve só máscara", async () => {
    const dto = await service.updateEmailConfig({ credential: "senha-de-app" }, 1);

    const input = upsertInput();
    expect(input.credential?.ciphertext).toBeTruthy();
    expect(input.credential?.ciphertext).not.toContain("senha-de-app");
    expect(dto.hasCredential).toBe(true);
    expect(dto.credentialMask).toBe("••••••••");
    expect(JSON.stringify(dto)).not.toContain("senha-de-app");
  });

  it("credencial vazia mantém a atual", async () => {
    await service.updateEmailConfig({ credential: "", port: 465 }, 1);

    expect(upsertInput().credential).toEqual({ ciphertext: "cipher", iv: "iv", tag: "tag" });
    expect(upsertInput().port).toBe(465);
  });

  it("preserva espaços legítimos da credencial sem normalizar", async () => {
    await service.updateEmailConfig({ credential: "  " }, 1);
    const sealed = upsertInput().credential;
    if (!sealed) throw new Error("a credencial não foi cifrada");
    await expect(decryptCredential(sealed)).resolves.toBe("  ");
  });

  it("rejeita ativação sem configuração completa", async () => {
    vi.mocked(repository.lockConnectorConfig).mockResolvedValue(row({ host: null, port: null }));

    await expect(service.updateEmailConfig({ isActive: true }, 1)).rejects.toMatchObject({
      code: "connector_incomplete",
      statusCode: 422,
    });
  });

  it("audita ativação também quando a primeira configuração já nasce ativa", async () => {
    vi.mocked(repository.lockConnectorConfig).mockResolvedValue(undefined);

    await service.updateEmailConfig(
      {
        host: "smtp.example.com",
        port: 587,
        senderEmail: "maat@example.com",
        credential: "senha-de-app",
        isActive: true,
      },
      1,
    );

    expect(auditActions()).toContain("connector.activate");
    expect(auditActions()).toContain("connector.configure");
  });

  it("audita configuração, credencial e ativação de uma linha existente", async () => {
    await service.updateEmailConfig({ isActive: true, credential: "senha-nova" }, 1);

    expect(auditActions()).toEqual(
      expect.arrayContaining([
        "connector.configure",
        "connector.credential_update",
        "connector.activate",
      ]),
    );
  });

  it("rejeita corpo sem alteração efetiva com connector_no_changes", async () => {
    await expect(service.updateEmailConfig({ host: "smtp.example.com" }, 1)).rejects.toMatchObject({
      statusCode: 422,
      code: "connector_no_changes",
    });
  });

  it("corrigir credencial/configuração limpa erro de saúde na mesma atualização", async () => {
    vi.mocked(repository.lockConnectorConfig).mockResolvedValue(
      row({ last_error: "Credencial inválida", last_error_kind: "auth" }),
    );

    await service.updateEmailConfig({ credential: "credencial-corrigida" }, 1);

    expect(upsertInput().clearHealth).toBe(true);
  });

  it("rejeita host privado ou porta fora do intervalo com 422", async () => {
    await expect(
      service.updateEmailConfig({ host: "127.0.0.1", port: 587 }, 1),
    ).rejects.toMatchObject({ statusCode: 422, code: "connector_host_invalid" });
    await expect(service.updateEmailConfig({ port: 70000 }, 1)).rejects.toMatchObject({
      statusCode: 422,
      code: "connector_port_invalid",
    });
  });

  it("nunca registra a credencial na auditoria", async () => {
    await service.updateEmailConfig({ credential: "senha-super-secreta" }, 1);

    const serialized = JSON.stringify(vi.mocked(auditLogger.recordAudit).mock.calls);
    expect(serialized).not.toContain("senha-super-secreta");
  });
});
