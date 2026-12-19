import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ConnectorConfigRow,
  UpsertConfigInput,
} from "../../src/modules/connectors/connectors.repository.ts";

vi.mock("../../src/database/conection.ts", () => ({
  default: { transaction: (callback: (trx: unknown) => unknown) => callback({}) },
}));

vi.mock("../../src/modules/connectors/connectors.repository.ts", () => ({
  getConnectorConfig: vi.fn(),
  upsertConnectorConfig: vi.fn(),
  listPendingOperations: vi.fn(),
  findOperation: vi.fn(),
  resetOperations: vi.fn(),
  markSyncResult: vi.fn(),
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
    last_error: null,
    last_error_kind: null,
    updated_by: 1,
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
  vi.mocked(repository.getConnectorConfig).mockResolvedValue(row());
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
    await service.updateEmailConfig({ credential: "   ", port: 465 }, 1);

    expect(upsertInput().credential).toEqual({ ciphertext: "cipher", iv: "iv", tag: "tag" });
    expect(upsertInput().port).toBe(465);
  });

  it("rejeita ativação sem configuração completa", async () => {
    vi.mocked(repository.getConnectorConfig).mockResolvedValue(row({ host: null, port: null }));

    await expect(service.updateEmailConfig({ isActive: true }, 1)).rejects.toMatchObject({
      code: "connector_incomplete",
      statusCode: 422,
    });
  });

  it("audita ativação também quando a primeira configuração já nasce ativa", async () => {
    vi.mocked(repository.getConnectorConfig).mockResolvedValue(undefined);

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

  it("nunca registra a credencial na auditoria", async () => {
    await service.updateEmailConfig({ credential: "senha-super-secreta" }, 1);

    const serialized = JSON.stringify(vi.mocked(auditLogger.recordAudit).mock.calls);
    expect(serialized).not.toContain("senha-super-secreta");
  });
});
