import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ConnectorConfigRow,
  OperationRow,
} from "../../src/modules/connectors/connectors.repository.ts";

vi.mock("../../src/database/conection.ts", () => ({
  default: { transaction: (callback: (trx: unknown) => unknown) => callback({}) },
}));

vi.mock("../../src/modules/connectors/connectors.repository.ts", () => ({
  getConnectorConfig: vi.fn(),
  claimDueOperations: vi.fn(),
  recordAttempt: vi.fn(),
  markSyncResult: vi.fn(),
  findConnectorPermissionHolderUserIds: vi.fn(),
  insertConnectorAlertNotifications: vi.fn(),
}));

vi.mock("../../src/modules/connectors/connectors.service.ts", () => ({
  renderOperationEmail: vi.fn(),
  settingsOf: vi.fn(() => ({ host: "smtp.example.com" })),
}));

vi.mock("../../src/shared/email/smtpClient.ts", async () => {
  const actual = await vi.importActual<typeof import("../../src/shared/email/smtpClient.ts")>(
    "../../src/shared/email/smtpClient.ts",
  );
  return { ...actual, sendEmail: vi.fn() };
});

const repository = await import("../../src/modules/connectors/connectors.repository.ts");
const service = await import("../../src/modules/connectors/connectors.service.ts");
const smtp = await import("../../src/shared/email/smtpClient.ts");
const outbox = await import("../../src/modules/connectors/emailOutbox.ts");
const { EmailDeliveryError } = smtp;

const CONFIG = {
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
  is_active: true,
  last_sync_at: null,
  last_error: null,
  updated_by: 1,
} satisfies ConnectorConfigRow;

const OPERATION = {
  operation_id: "f0000000-0000-4000-8000-000000000002",
  connector_kind: "email",
  event_type: "status_changed",
  event_key: "request.status_change:1",
  recipient_email: "solicitante@example.com",
  recipient_user_id: null,
  request_id: "42",
  protocol: "MAAT-8K3P-9X2M",
  payload: {
    type: "status_changed",
    protocol: "MAAT-8K3P-9X2M",
    title: "Automatizar conciliação",
    newStatus: "Em mapeamento",
  },
  status: "pending",
  attempts: 0,
  next_attempt_at: new Date("2026-12-18T12:00:00.000Z"),
  last_error: null,
  provider_message_id: null,
  created_at: new Date("2026-12-18T12:00:00.000Z"),
  completed_at: null,
} satisfies OperationRow;

const RENDERED = {
  subject: "MAAT — Automatizar conciliação",
  html: "<p>ok</p>",
  text: "ok",
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(repository.getConnectorConfig).mockResolvedValue(CONFIG);
  vi.mocked(repository.claimDueOperations).mockResolvedValue([OPERATION]);
  vi.mocked(repository.findConnectorPermissionHolderUserIds).mockResolvedValue([7, 8]);
  vi.mocked(repository.insertConnectorAlertNotifications).mockResolvedValue(2);
  vi.mocked(service.renderOperationEmail).mockResolvedValue(RENDERED);
  vi.mocked(service.settingsOf).mockReturnValue({
    host: "smtp.example.com",
    port: 587,
    user: "maat@example.com",
    password: "secret",
    senderEmail: "maat@example.com",
    senderName: "MAAT",
  });
  vi.mocked(smtp.sendEmail).mockResolvedValue({ providerMessageId: "smtp-1" });
});

describe("executor do outbox de e-mail", () => {
  it("não cria nem processa operações com o Conector inativo", async () => {
    vi.mocked(repository.getConnectorConfig).mockResolvedValue({ ...CONFIG, is_active: false });

    await expect(outbox.processDueEmailOperations()).resolves.toBe(0);
    expect(repository.claimDueOperations).not.toHaveBeenCalled();
  });

  it("marca a entrega como concluída após envio bem-sucedido", async () => {
    await outbox.processDueEmailOperations();

    expect(smtp.sendEmail).toHaveBeenCalledWith(
      expect.objectContaining({ host: "smtp.example.com" }),
      expect.objectContaining({ to: OPERATION.recipient_email }),
    );
    expect(repository.recordAttempt).toHaveBeenCalledWith(
      OPERATION,
      expect.objectContaining({ status: "sent" }),
      expect.objectContaining({ status: "sent", attempts: 1, completed: true }),
    );
    expect(repository.insertConnectorAlertNotifications).not.toHaveBeenCalled();
  });

  it("agenda a primeira retentativa em 1 minuto para falha transitória", async () => {
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("timeout 451", true, 451));

    await outbox.processDueEmailOperations();

    expect(repository.recordAttempt).toHaveBeenCalledWith(
      OPERATION,
      expect.objectContaining({ status: "failed_transient" }),
      expect.objectContaining({ status: "failed_transient", attempts: 1 }),
    );
    const nextState = vi.mocked(repository.recordAttempt).mock.calls.at(0)?.at(2) as
      { nextAttemptAt: Date | null } | undefined;
    if (!nextState) throw new Error("recordAttempt não foi chamado");
    expect(nextState.nextAttemptAt).toBeInstanceOf(Date);
    expect(repository.insertConnectorAlertNotifications).not.toHaveBeenCalled();
  });

  it("esgota após a quarta tentativa e alerta os detentores da permissão", async () => {
    vi.mocked(repository.claimDueOperations).mockResolvedValue([{ ...OPERATION, attempts: 3 }]);
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("timeout 451", true, 451));

    await outbox.processDueEmailOperations();

    expect(repository.recordAttempt).toHaveBeenCalledWith(
      expect.objectContaining({ attempts: 3 }),
      expect.anything(),
      expect.objectContaining({ status: "exhausted", attempts: 4, completed: false }),
    );
    expect(repository.insertConnectorAlertNotifications).toHaveBeenCalledWith(
      expect.objectContaining({
        operationId: OPERATION.operation_id,
        userIds: [7, 8],
        payload: expect.objectContaining({ type: "connector_failed" }),
      }),
      expect.anything(),
    );
  });

  it("falha permanente não retenta e também alerta", async () => {
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("auth 535", false, 535));

    await outbox.processDueEmailOperations();

    expect(repository.recordAttempt).toHaveBeenCalledWith(
      OPERATION,
      expect.objectContaining({ status: "failed_permanent" }),
      expect.objectContaining({ status: "failed_permanent", attempts: 1, completed: false }),
    );
    expect(repository.insertConnectorAlertNotifications).toHaveBeenCalled();
  });
});
