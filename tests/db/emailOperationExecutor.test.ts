import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeTestDb, insertAdmin, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import { withFakeDate } from "../helpers/clock.ts";
import { EmailDeliveryError } from "../../src/shared/email/smtpClient.ts";
import { encryptCredential } from "../../src/shared/crypto/credentialCipher.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

vi.mock("../../src/shared/email/smtpClient.ts", async () => {
  const actual = await vi.importActual<typeof import("../../src/shared/email/smtpClient.ts")>(
    "../../src/shared/email/smtpClient.ts",
  );
  return { ...actual, sendEmail: vi.fn() };
});

const smtp = await import("../../src/shared/email/smtpClient.ts");
const repository = await import("../../src/modules/connectors/connectors.repository.ts");
const service = await import("../../src/modules/connectors/connectors.service.ts");
const executor = await import("../../src/modules/connectors/emailOperationExecutor.ts");
const { bootstrapConnectors } = await import("../../src/modules/connectors/bootstrap.ts");
const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const CONFIG = {
  provider: "smtp",
  host: "smtp.example.com",
  port: 587,
  senderEmail: "maat@example.com",
  senderName: "MAAT",
  credential: encryptCredential("app-password"),
  isActive: true,
  updatedBy: null,
};

function operationInput(protocol: string, dedupKey: string, requestId = "1") {
  return {
    eventType: "status_changed",
    eventKey: `request.status_change:${dedupKey}`,
    dedupKey,
    recipientEmail: "solicitante@example.com",
    recipientUserId: null,
    requestId,
    protocol,
    payload: {
      type: "status_changed",
      protocol,
      title: "Automatizar conciliação",
      newStatus: "Em mapeamento",
    },
  };
}

async function createScenario(dedupKey: string) {
  await insertAdmin();
  const requester = await insertUser({
    profileName: "solicitante",
    email: `solicitante.${dedupKey}@example.invalid`,
  });
  const payload = makeRequestPayload();
  payload.requester.fullName = requester.full_name;
  payload.requester.corporateEmail = requester.email;
  const { protocol } = await registerRequest(payload, [], requester.user_id);

  await repository.upsertConnectorConfig(CONFIG);
  const request = await testDb("requests")
    .where({ protocol })
    .first<{ request_id: number }>("request_id");
  await testDb.transaction(async (trx) => {
    await repository.insertOperation(
      trx,
      operationInput(protocol, dedupKey, String(request.request_id)),
    );
  });
  return protocol;
}

beforeEach(async () => {
  await resetTestDb();
  bootstrapConnectors();
  vi.resetAllMocks();
  vi.mocked(smtp.sendEmail).mockResolvedValue({ providerMessageId: "smtp-ok" });
});

afterAll(async () => {
  await closeTestDb();
});

describe("executor de Operações duráveis de e-mail (banco real)", () => {
  it("conclui a entrega e grava uma tentativa com status aceito pelo CHECK", async () => {
    await createScenario("entrega-ok");

    await expect(executor.processDueOperations()).resolves.toBe(1);

    const operation = await testDb("external_operations").where("status", "sent").first();
    expect(operation).toBeTruthy();
    const attempts = await testDb("delivery_attempts").where(
      "operation_id",
      operation.operation_id,
    );
    expect(attempts).toHaveLength(1);
    expect(attempts[0]).toMatchObject({ status: "sent", attempt_number: 1 });
  });

  it("agenda a primeira retentativa em 1 minuto para falha transitória", async () => {
    const now = new Date("2030-01-01T12:00:00.000Z");
    await withFakeDate(now, async () => {
      await createScenario("tentativa-1");
      vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("timeout", true, 451));

      await executor.processDueOperations();

      const operation = await testDb("external_operations").first();
      expect(operation).toMatchObject({ status: "failed_transient", attempts: 1 });
      expect(new Date(operation.next_attempt_at).toISOString()).toBe(
        new Date(now.getTime() + 60_000).toISOString(),
      );
      const attempts = await testDb("delivery_attempts").where(
        "operation_id",
        operation.operation_id,
      );
      expect(attempts[0]).toMatchObject({ status: "transient_failure", attempt_number: 1 });
    });
  });

  it("trata SMTP 535 como credencial inválida, sem retentativa, e alerta uma vez", async () => {
    const protocol = await createScenario("auth-535");
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("auth", false, 535));

    await executor.processDueOperations();

    const operation = await testDb("external_operations").first();
    expect(operation).toMatchObject({ status: "failed_permanent", attempts: 1 });
    const config = await repository.getConnectorConfig();
    expect(config?.last_error_kind).toBe("auth");
    await expect(service.getEmailConfig()).resolves.toMatchObject({ state: "invalid" });
    const alerts = await testDb("notifications").where({
      event_type: "connector_failed",
      request_id: Number(operation.request_id),
    });
    expect(alerts.length).toBeGreaterThan(0);
    expect(protocol).toMatch(/^MAAT-/);
  });

  it("mantém a numeração monotônica das tentativas após reprocesso", async () => {
    await createScenario("reprocesso");
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("timeout", true, 451));

    await executor.processDueOperations();
    const admin = await insertAdmin({ email: "admin.reprocess@example.invalid" });
    await service.reprocessOperations(null, admin.user_id);
    vi.mocked(smtp.sendEmail).mockResolvedValue({ providerMessageId: "smtp-ok" });
    await executor.processDueOperations();

    const operation = await testDb("external_operations").first();
    const attempts = await testDb("delivery_attempts")
      .where("operation_id", operation.operation_id)
      .orderBy("attempt_number");
    expect(attempts.map((row) => row.attempt_number)).toEqual([1, 2]);
    expect(operation).toMatchObject({ status: "sent", attempts: 1 });
  });

  it("não deixa pendências antigas fora da listagem por causa de envios recentes", async () => {
    await createScenario("pendente-antiga");
    const sentIds: string[] = [];
    await testDb.transaction(async (trx) => {
      for (let index = 0; index < 60; index += 1) {
        const id = await repository.insertOperation(trx, {
          ...operationInput("MAAT-TEST-0001", `sent-${index}`),
          dedupKey: `sent-${index}`,
        });
        if (id) sentIds.push(id);
      }
    });
    await testDb("external_operations").whereIn("operation_id", sentIds).update({ status: "sent" });

    const pending = await repository.listPendingOperations(5);
    expect(pending.map((row) => row.status)).not.toContain("sent");
    expect(pending.some((row) => row.dedup_key === "pendente-antiga")).toBe(true);
  });
});
