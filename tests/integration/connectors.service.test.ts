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
  countOperations: vi.fn(),
  findOperation: vi.fn(),
  listOperations: vi.fn(),
  markSyncResult: vi.fn(),
  resetOperations: vi.fn(),
}));

vi.mock("../../src/modules/connectors/connectors.audit.ts", () => ({
  recordConnectorAudit: vi.fn(),
}));

const repository = await import("../../src/modules/connectors/connectors.repository.ts");
const audit = await import("../../src/modules/connectors/connectors.audit.ts");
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

function upsertInput() {
  const call = vi.mocked(repository.upsertConnectorConfig).mock.calls.at(0);
  const input = call?.at(0) as UpsertConfigInput | undefined;
  if (!input) throw new Error("upsertConnectorConfig não foi chamado");
  return input;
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

    const input = upsertInput();
    expect(input.credential).toEqual({ ciphertext: "cipher", iv: "iv", tag: "tag" });
    expect(input.port).toBe(465);
  });

  it("rejeita ativação sem configuração completa", async () => {
    vi.mocked(repository.getConnectorConfig).mockResolvedValue(row({ host: null, port: null }));

    await expect(service.updateEmailConfig({ isActive: true }, 1)).rejects.toMatchObject({
      code: "connector_incomplete",
      statusCode: 422,
    });
  });

  it("audita configuração, credencial e ativação no mesmo ato", async () => {
    await service.updateEmailConfig({ isActive: true, credential: "senha-nova" }, 1);

    const actions = vi
      .mocked(audit.recordConnectorAudit)
      .mock.calls.map((call) => (call.at(1) as { actionType: string } | undefined)?.actionType);
    expect(actions).toEqual([
      "connector.configure",
      "connector.credential_update",
      "connector.activate",
    ]);
  });

  it("nunca registra a credencial na auditoria", async () => {
    await service.updateEmailConfig({ credential: "senha-super-secreta" }, 1);

    const serialized = JSON.stringify(vi.mocked(audit.recordConnectorAudit).mock.calls);
    expect(serialized).not.toContain("senha-super-secreta");
  });
});
