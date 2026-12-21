import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { closeTestDb, insertAdmin, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";
import {
  makeConnectorConfig,
  makeEmailOperation,
  makeRequestPayload,
} from "../helpers/factories.ts";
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
const { emitStatusChangedNotification } =
  await import("../../src/shared/notifications/statusChangedNotification.ts");
const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const CONFIG = makeConnectorConfig({ credential: await encryptCredential("app-password") });

function operationInput(protocol: string, dedupKey: string, requestId = "1") {
  const key = dedupKey.startsWith("email:") ? dedupKey : `email:${dedupKey}`;
  return makeEmailOperation({
    eventKey: `request.status_change:${key}`,
    dedupKey: key,
    requestId,
    protocol,
    payload: {
      type: "status_changed",
      protocol,
      title: "Automatizar conciliação",
      newStatus: "Em mapeamento",
    },
  });
}

async function createRequestScenario(dedupKey: string) {
  const admin = await insertAdmin();
  const requester = await insertUser({
    profileName: "solicitante",
    email: `solicitante.${dedupKey}@example.invalid`,
  });
  const payload = makeRequestPayload();
  payload.requester.fullName = requester.full_name;
  payload.requester.corporateEmail = requester.email;
  const { protocol } = await registerRequest(payload, [], requester.user_id);
  const request = await testDb("requests")
    .where({ protocol })
    .first<{ request_id: number }>("request_id");

  return {
    protocol,
    requestId: String(request.request_id),
    requesterUserId: requester.user_id,
    actorUserId: admin.user_id,
  };
}

async function createScenario(dedupKey: string) {
  const created = await createRequestScenario(dedupKey);
  await repository.upsertConnectorConfig(CONFIG);
  await testDb.transaction(async (trx) => {
    await repository.insertOperation(
      trx,
      operationInput(created.protocol, dedupKey, created.requestId),
    );
  });
  return created.protocol;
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
  it("cria Notificação e Operação durável pelo mesmo Evento/transação e reverte ambas", async () => {
    const request = await createRequestScenario("evento-transacional");
    await repository.upsertConnectorConfig(CONFIG);
    const auditId = randomUUID();
    const eventKey = `request.status_change:${auditId}`;

    await expect(
      testDb.transaction(async (trx) => {
        await emitStatusChangedNotification(trx, {
          source: "status_patch",
          auditId,
          requestId: request.requestId,
          protocol: request.protocol,
          title: "Automatizar conciliação",
          newStatus: "Em mapeamento",
          actorUserId: request.actorUserId,
          requesterUserId: request.requesterUserId,
          previousStatusId: 1,
          targetStatus: { statusId: 2, isPublic: true, isRestricted: false },
        });
        expect(
          await trx("notifications").where("dedup_key", `${eventKey}:${request.requesterUserId}`),
        ).toHaveLength(1);
        expect(
          await trx("external_operations").where(
            "dedup_key",
            `email:${eventKey}:${request.requesterUserId}`,
          ),
        ).toHaveLength(1);
        throw new Error("forçar rollback do ato de domínio");
      }),
    ).rejects.toThrow("forçar rollback do ato de domínio");

    await expect(
      testDb("notifications").where("dedup_key", `${eventKey}:${request.requesterUserId}`),
    ).resolves.toHaveLength(0);
    await expect(
      testDb("external_operations").where(
        "dedup_key",
        `email:${eventKey}:${request.requesterUserId}`,
      ),
    ).resolves.toHaveLength(0);
  });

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
    const holders = await repository.findConnectorPermissionHolderUserIds();
    expect(holders.length).toBeGreaterThan(0);
    expect(alerts).toHaveLength(holders.length);
    expect(new Set(alerts.map((row) => row.recipient_user_id))).toEqual(new Set(holders));
    const refreshed = await testDb("external_operations")
      .where({ operation_id: operation.operation_id })
      .first();
    expect(refreshed.alert_pending).toBe(false);
    expect(protocol).toMatch(/^MAAT-/);
  });

  it("trata 5xx de destinatário como permanente com motivo próprio, sem reenvio", async () => {
    await createScenario("permanente-550");
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("rejeitado", false, 550));

    await executor.processDueOperations();

    expect(await testDb("external_operations").first()).toMatchObject({
      status: "failed_permanent",
      attempts: 1,
      alert_pending: false,
      alert_reason: "Falha permanente de entrega",
      last_error_kind: "provider",
    });
    const config = await repository.getConnectorConfig();
    expect(config?.last_error_kind).toBeNull();
    expect(await testDb("delivery_attempts").first()).toMatchObject({
      status: "permanent_failure",
    });
  });

  it("esgota só após 4 transitórias, com motivo de esgotamento", async () => {
    await createScenario("esgotamento");
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("timeout", true, 451));

    for (let attempt = 0; attempt < 4; attempt += 1) {
      await executor.processDueOperations();
      if (attempt < 3) {
        await testDb("external_operations").update({ next_attempt_at: testDb.fn.now() });
      }
    }

    expect(await testDb("external_operations").first()).toMatchObject({
      status: "exhausted",
      attempts: 4,
      alert_pending: false,
      alert_reason: "Tentativas de envio esgotadas",
    });
    const totals = await testDb("delivery_attempts").count("attempt_id as total");
    expect(Number(totals[0]?.total)).toBe(4);
  });

  it("classifica payload fora da allowlist como configuração, não falha do provedor", async () => {
    const created = await createRequestScenario("payload-invalido");
    await repository.upsertConnectorConfig(CONFIG);
    await testDb.transaction((trx) =>
      repository.insertOperation(trx, {
        ...operationInput(created.protocol, "payload-invalido", created.requestId),
        payload: { type: "status_changed", protocol: created.protocol, title: "x", secreto: true },
      }),
    );

    await executor.processDueOperations();

    expect(smtp.sendEmail).not.toHaveBeenCalled();
    expect(await testDb("external_operations").first()).toMatchObject({
      status: "failed_permanent",
      attempts: 1,
      alert_pending: false,
      alert_reason: "Configuração do Conector incompleta",
      last_error_kind: "configuration",
    });
  });

  it("reivindica operações diferentes em varreduras concorrentes", async () => {
    await createScenario("lease-concorrente-1");
    await testDb.transaction((trx) =>
      repository.insertOperation(trx, operationInput("MAAT-TEST-0001", "lease-concorrente-2")),
    );

    const [first, second] = await Promise.all([
      repository.claimDueOperations(1, 60_000),
      repository.claimDueOperations(1, 60_000),
    ]);

    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    const claimedFirst = first[0];
    const claimedSecond = second[0];
    if (!claimedFirst || !claimedSecond)
      throw new Error("Duas varreduras deveriam reivindicar uma operação cada");
    expect(claimedFirst.operation_id).not.toBe(claimedSecond.operation_id);
    expect(claimedFirst.claim_token).toBeTruthy();
    expect(claimedSecond.claim_token).toBeTruthy();
    expect(await testDb("external_operations").where("status", "in_flight")).toHaveLength(2);
  });

  it("falha de auth antiga não sobrescreve configuração trocada durante o envio", async () => {
    await createScenario("auth-corrida");
    vi.mocked(smtp.sendEmail).mockImplementation(async () => {
      await testDb("connector_configs")
        .where({ kind: "email" })
        .update({ host: "smtp.novo.example.com", last_error: null, last_error_kind: null });
      throw new EmailDeliveryError("auth", false, 535);
    });

    await executor.processDueOperations();

    expect(await testDb("external_operations").first()).toMatchObject({
      status: "failed_permanent",
      alert_pending: false,
    });
    const config = await repository.getConnectorConfig();
    expect(config?.host).toBe("smtp.novo.example.com");
    expect(config?.last_error_kind).toBeNull();
  });

  it("recarrega a configuração entre operações e pausa o lote ao desativar", async () => {
    await createScenario("config-reload");
    await testDb.transaction((trx) =>
      repository.insertOperation(trx, operationInput("MAAT-TEST-0001", "config-reload-2")),
    );
    vi.mocked(smtp.sendEmail).mockImplementation(async () => {
      await testDb("connector_configs").where({ kind: "email" }).update({ is_active: false });
      return { providerMessageId: "smtp-ok" };
    });

    await expect(executor.processDueOperations()).resolves.toBe(1);

    expect(await testDb("external_operations").where({ status: "sent" })).toHaveLength(1);
    expect(await testDb("external_operations").where({ status: "pending" })).toHaveLength(1);
    expect(smtp.sendEmail).toHaveBeenCalledTimes(1);
  });

  it("recusa reprocessar operação não elegível com 409 sem auditar", async () => {
    await createScenario("reprocesso-nao-elegivel");
    const operation = await testDb("external_operations").first();
    const admin = await insertAdmin({ email: "admin.reprocess409@example.invalid" });

    await expect(
      service.reprocessOperations(operation.operation_id, admin.user_id),
    ).rejects.toMatchObject({ statusCode: 409, code: "connector_operation_not_reprocessable" });

    expect(
      await testDb("audit_history").where({ action_type: "connector.reprocess" }),
    ).toHaveLength(0);
    expect(await testDb("external_operations").first()).toMatchObject({ status: "pending" });
  });

  it("teste de e-mail não cria Operação nem contamina a saúde operacional", async () => {
    const created = await createRequestScenario("teste-email");
    await repository.upsertConnectorConfig(CONFIG);
    await testDb("connector_configs")
      .update({ last_error: "Erro anterior de auth", last_error_kind: "auth" })
      .where({ kind: "email" });
    const before = await repository.getConnectorConfig();

    await expect(
      service.testEmailConnection("destino@example.invalid", created.actorUserId),
    ).resolves.toMatchObject({ sent: true, provider: "smtp" });

    const after = await repository.getConnectorConfig();
    if (!after) throw new Error("Configuração do Conector não encontrada");
    expect(after.last_error).toBe(before?.last_error);
    expect(after.last_error_kind).toBe(before?.last_error_kind);
    expect(after.last_sync_at).toEqual(before?.last_sync_at);
    expect(after.has_tested).toBe(true);
    expect(after.last_test_result).toBe("success");
    await expect(testDb("external_operations")).resolves.toHaveLength(0);
  });

  it("preserva o estado terminal quando a entrega do alerta falha e recupera depois", async () => {
    const protocol = await createScenario("alerta-falha");
    vi.mocked(smtp.sendEmail).mockRejectedValue(new EmailDeliveryError("auth", false, 535));
    // Remove a solicitação para que o INSERT da Notificação viole a FK.
    const request = await testDb("requests").where({ protocol }).first();
    await testDb("requests").del();
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(executor.processDueOperations()).resolves.toBe(1);
    consoleError.mockRestore();

    const operation = await testDb("external_operations").first();
    expect(operation).toMatchObject({ status: "failed_permanent", alert_pending: true });
    expect(await testDb("delivery_attempts")).toHaveLength(1);

    await testDb("requests").insert(request);
    await expect(executor.processDueOperations()).resolves.toBe(0);
    expect(await testDb("notifications").where({ event_type: "connector_failed" })).toHaveLength(
      (await repository.findConnectorPermissionHolderUserIds()).length,
    );
    expect((await testDb("external_operations").first())?.alert_pending).toBe(false);
  });

  it("devolve o claim ao pool sem tentativa quando o envio é abortado", async () => {
    await createScenario("shutdown-release");
    const [operation] = await repository.claimDueOperations(1, 60_000);
    if (!operation) throw new Error("Operação não foi reivindicada");
    expect(operation.status).toBe("in_flight");

    await repository.releaseOperationClaim(operation);

    expect(await testDb("external_operations").first()).toMatchObject({
      status: "pending",
      claim_token: null,
      leased_until: null,
    });
    expect(await testDb("delivery_attempts")).toHaveLength(0);
  });

  it("registra entrega ambígua quando o shutdown interrompe após o DATA", async () => {
    await createScenario("shutdown-after-data");
    vi.mocked(smtp.sendEmail).mockImplementation(async () => {
      executor.abortActiveSweepForShutdown();
      throw new EmailDeliveryError("abort", true, null, true);
    });

    try {
      await executor.processDueOperations();

      expect(await testDb("external_operations").first()).toMatchObject({
        status: "failed_permanent",
        attempts: 1,
        alert_pending: false,
        alert_reason: "Entrega ambígua após DATA; verificar antes de reprocessar",
      });
      expect(await testDb("delivery_attempts").first()).toMatchObject({
        status: "permanent_failure",
      });
    } finally {
      // startOperationExecutor reseta as flags mesmo fora do app.
      executor.startOperationExecutor();
    }
  });

  it("isola alerta problemático e coloca a linha em quarentena após 3 falhas", async () => {
    const created = await createRequestScenario("alerta-isolado");
    await insertAdmin({ email: "admin.alerta.isolado@example.invalid" });
    const badId = await testDb.transaction((trx) =>
      repository.insertOperation(trx, operationInput(created.protocol, "alerta-ruim", "999999")),
    );
    const goodId = await testDb.transaction((trx) =>
      repository.insertOperation(
        trx,
        operationInput(created.protocol, "alerta-bom", created.requestId),
      ),
    );
    if (!badId || !goodId) throw new Error("Operações de teste não foram criadas");
    await testDb("external_operations").whereIn("operation_id", [badId, goodId]).update({
      status: "failed_permanent",
      alert_pending: true,
      alert_reason: "Falha permanente de entrega",
    });
    const bad = { operation_id: badId };
    const good = { operation_id: goodId };

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await repository.deliverPendingOperationAlerts(10);
    }

    const ruim = await testDb("external_operations")
      .where({ operation_id: bad.operation_id })
      .first();
    const bom = await testDb("external_operations")
      .where({ operation_id: good.operation_id })
      .first();
    expect(ruim).toMatchObject({ alert_attempts: 3, alert_quarantined: true });
    expect(bom).toMatchObject({ alert_pending: false, alert_attempts: 0 });
    expect(
      await testDb("notifications")
        .where({ event_type: "connector_failed", request_id: Number(created.requestId) })
        .first(),
    ).toBeTruthy();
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
          dedupKey: `email:sent-${index}`,
        });
        if (id) sentIds.push(id);
      }
    });
    await testDb("external_operations").whereIn("operation_id", sentIds).update({ status: "sent" });

    const pending = await repository.listPendingOperations(5);
    expect(pending.map((row) => row.status)).not.toContain("sent");
    expect(pending.some((row) => row.dedup_key === "email:pendente-antiga")).toBe(true);
  });
});
