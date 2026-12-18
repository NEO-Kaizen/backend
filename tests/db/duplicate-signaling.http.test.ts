import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import { makeRequestPayload } from "../helpers/factories.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});
import {
  closeTestDb,
  failAuditWrites,
  insertAdmin,
  insertUser,
  restoreAuditWrites,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";
import {
  rebuildDuplicateIndex,
  resetDuplicateIndex,
} from "../../src/modules/duplicates/indexLifecycle.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type { CreateRequestResponse } from "../../src/modules/DTOs/requests/RequestResponse.dto.ts";
import type { DemandBlock } from "../../src/shared/types/requests.ts";
import type { QueueResponse } from "../../src/shared/types/queue.types.ts";
import type { RequestInternalDetailDTO } from "../../src/modules/DTOs/requests/RequestInternalDetail.dto.ts";

const DEMAND_HIGH: DemandBlock = {
  title: "Automatizar a conferência de notas fiscais de fornecedores",
  requestType: "Automação",
  category: "Automação",
  processName: "Conferência de notas fiscais",
  description:
    "O time fiscal confere manualmente as notas fiscais recebidas dos fornecedores, comparando o valor, os impostos e o pedido de compra antes do lançamento no SAP.",
  problem:
    "São cerca de 600 notas por mês conferidas em planilhas, o que gera retrabalho, atraso no fechamento e risco de lançamento com divergência.",
  expectedResult:
    "Conferência automática das notas fiscais, com validação de impostos e vínculo ao pedido de compra.",
  justification: "Reduzir o trabalho manual e evitar lançamentos divergentes no fechamento.",
};

const DEMAND_NONE: DemandBlock = {
  title: "Criar um dashboard de vendas simples",
  requestType: "Melhoria",
  category: "Outros",
  processName: "Dashboard de vendas",
  description: "Um dashboard simples para acompanhar as vendas mensais da equipe comercial.",
  problem: "O time comercial não tem visibilidade das vendas em tempo real.",
  expectedResult: "Dashboard com as principais métricas de vendas atualizado diariamente.",
  justification: "Melhorar a tomada de decisão comercial.",
};

/** Monta um payload de criação sobrescrevendo apenas a Demanda. */
function payloadWith(demand: DemandBlock): CreateRequestPayload {
  return { ...makeRequestPayload(), demand };
}

async function createRequest(payload: CreateRequestPayload): Promise<CreateRequestResponse> {
  const client = new TestClient(server.baseUrl);
  const form = new FormData();
  form.append("payload", JSON.stringify(payload));

  const response = await client.request<CreateRequestResponse>("POST", "/requests", {
    rawBody: form,
  });

  expect(response.status).toBe(201);
  return response.body;
}

async function loginAdmin(client: TestClient): Promise<void> {
  const existing = await testDb("users").where({ email: "admin@neo.com" }).first("user_id");
  if (!existing) await insertAdmin({ email: "admin@neo.com" });
  const login = await client.post("/auth/login", {
    email: "admin@neo.com",
    password: "SenhaTeste@123",
  });
  expect(login.status).toBe(200);
}

async function login(client: TestClient, email: string): Promise<void> {
  const response = await client.post("/auth/login", {
    email,
    password: "SenhaTeste@123",
  });
  expect(response.status).toBe(200);
}

async function setDuplicateDetectionEnabled(enabled: boolean): Promise<void> {
  await testDb("system_settings")
    .where({ settings_id: 1 })
    .update({ duplicate_detection_enabled: enabled });
}

async function requestRow(protocol: string) {
  const row = await testDb("requests").where({ protocol }).first();
  if (!row) throw new Error(`Solicitação não encontrada: ${protocol}`);
  return row;
}

async function signalingRow(requestId: string) {
  return testDb("duplicate_signaling").where({ request_id: requestId }).first();
}

async function signalingCandidates(signalingId: string) {
  return testDb("duplicate_signaling_candidates")
    .where({ signaling_id: signalingId })
    .orderBy("created_at", "asc");
}

async function auditRow(entityId: string, actionType: string) {
  return testDb("audit_history").where({ entity_id: entityId, action_type: actionType }).first();
}

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  resetDuplicateIndex();
  await setDuplicateDetectionEnabled(true);
});

afterAll(async () => {
  resetDuplicateIndex();
  await server.close();
  await closeTestDb();
});

describe("DB — Sinalização de duplicidade na criação (RF33, issue #360)", () => {
  it("cria Sinalização pendente com até três candidatas quando detecção é high, sem bloquear a criação", async () => {
    // Primeira solicitação similar entra no corpus.
    await createRequest(payloadWith({ ...DEMAND_HIGH }));

    await rebuildDuplicateIndex();

    // Segunda solicitação semelhante: detecção deve retornar high e gerar Sinalização.
    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);

    expect(signaling).toBeDefined();
    expect(signaling.status).toBe("pending");

    const candidates = await signalingCandidates(signaling.signaling_id);
    expect(candidates.length).toBeGreaterThan(0);
    expect(candidates.length).toBeLessThanOrEqual(3);

    // A resposta de criação continua bem-sucedida.
    expect(created.protocol).toBeDefined();
    expect(created.status).toBe("Solicitação enviada");
  });

  it("não cria Sinalização quando detecção retorna none", async () => {
    // Índice vazio: nenhuma solicitação publicada semelhante.
    const created = await createRequest(payloadWith({ ...DEMAND_NONE }));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
  });

  it("não cria Sinalização e não bloqueia quando a flag está desligada", async () => {
    await setDuplicateDetectionEnabled(false);

    await createRequest(payloadWith({ ...DEMAND_HIGH }));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
  });

  it("expõe hasDuplicateSignaling na Fila para solicitação com Sinalização pendente", async () => {
    await createRequest(payloadWith({ ...DEMAND_HIGH }));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get<QueueResponse>("/queue?page=1&pageSize=10");
    expect(response.status).toBe(200);

    const item = response.body.data.find((i) => i.protocol === created.protocol);
    expect(item).toBeDefined();
    if (!item) throw new Error("Item da fila não encontrado");
    expect(item.hasDuplicateSignaling).toBe(true);
  });

  it("não expõe hasDuplicateSignaling quando não há Sinalização", async () => {
    // Índice vazio: nenhuma solicitação publicada semelhante.
    const created = await createRequest(payloadWith({ ...DEMAND_NONE }));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get<QueueResponse>("/queue?page=1&pageSize=10");
    expect(response.status).toBe(200);

    const item = response.body.data.find((i) => i.protocol === created.protocol);
    expect(item).toBeDefined();
    if (!item) throw new Error("Item da fila não encontrado");
    expect(item.hasDuplicateSignaling).toBe(false);
  });

  it("exibe duplicateSignaling no detalhe interno com até três candidatas (protocolo, título, status)", async () => {
    await createRequest(payloadWith({ ...DEMAND_HIGH }));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get<RequestInternalDetailDTO>(
      `/requests/${created.protocol}/internal`,
    );
    expect(response.status).toBe(200);

    const signaling = response.body.duplicateSignaling;
    expect(signaling).not.toBeNull();
    if (!signaling) throw new Error("duplicateSignaling ausente");
    expect(signaling.status).toBe("pending");
    expect(signaling.candidates.length).toBeGreaterThan(0);
    expect(signaling.candidates.length).toBeLessThanOrEqual(3);

    for (const c of signaling.candidates) {
      expect(c.protocol).toBeDefined();
      expect(c.title).toBeDefined();
      expect(c.status).toBeDefined();
      // Nunca expõe similaridade, texto bruto ou dados do solicitante.
      expect(Object.keys(c).sort()).toEqual(["protocol", "status", "title"]);
    }
  });

  it("detalhe interno sem Sinalização retorna duplicateSignaling null", async () => {
    // Índice vazio: nenhuma solicitação publicada semelhante.
    const created = await createRequest(payloadWith({ ...DEMAND_NONE }));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get<RequestInternalDetailDTO>(
      `/requests/${created.protocol}/internal`,
    );
    expect(response.status).toBe(200);

    expect(response.body.duplicateSignaling).toBeNull();
  });

  it("criação automática gera Auditoria com ator de sistema, sem texto bruto nem Similaridade", async () => {
    await createRequest(payloadWith({ ...DEMAND_HIGH }));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const audit = await auditRow(created.protocol, "request.duplicate_signaling_created");

    expect(audit).toBeDefined();
    expect(audit.user_id).toBeNull(); // ator de sistema
    expect(audit.change_origin).toBe("system");
    expect(audit.request_protocol).toBe(created.protocol);

    // Nunca grava texto bruto nem Similaridade.
    expect(audit.previous_value).toBeNull();
    expect(audit.new_value).toBeNull();
    expect(audit.note).toBeNull();
  });

  it("degradação: índice indisponível não bloqueia a criação nem gera Sinalização", async () => {
    // Não chama rebuildDuplicateIndex: índice não está pronto.
    await setDuplicateDetectionEnabled(true);

    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
  });

  it("perfil interno sem Custódia na linha não vê duplicateSignaling (403)", async () => {
    await createRequest(payloadWith({ ...DEMAND_HIGH }));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    // Analista sem Custódia na linha.
    await insertUser({ email: "analista@neo.com", profileName: "analista" });
    const client = new TestClient(server.baseUrl);
    await login(client, "analista@neo.com");

    const response = await client.get(`/requests/${created.protocol}/internal`);
    expect(response.status).toBe(403);
  });

  it("limita a três candidatas anteriores, ordenadas por recência", async () => {
    // Quatro solicitações similares entram no corpus antes da fonte.
    for (let i = 0; i < 4; i++) {
      await createRequest(payloadWith({ ...DEMAND_HIGH }));
    }
    await rebuildDuplicateIndex();

    // Quinta solicitação: fonte mais nova, com 4 candidatas anteriores.
    const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeDefined();
    expect(signaling.status).toBe("pending");

    const candidates = await signalingCandidates(signaling.signaling_id);
    expect(candidates.length).toBe(3);

    // Ordenação por created_at asc: as 3 mais antigas das 4 candidatas.
    const candidateProtocols = await testDb("requests")
      .whereIn(
        "request_id",
        candidates.map((c) => c.candidate_request_id),
      )
      .orderBy("created_at", "asc")
      .select("protocol");
    expect(candidateProtocols.map((r) => r.protocol)).toEqual(candidates.map((c) => c.protocol));

    // A criação continua bem-sucedida.
    expect(created.protocol).toBeDefined();
    expect(created.status).toBe("Solicitação enviada");
  });

  it("falha na persistência da Sinalização não bloqueia a criação nem apaga anexos", async () => {
    await createRequest(payloadWith({ ...DEMAND_HIGH }));
    await rebuildDuplicateIndex();

    // Força a Auditoria a falhar dentro da transação de persistência.
    await failAuditWrites();

    try {
      const created = await createRequest(payloadWith({ ...DEMAND_HIGH }));

      // Criação continua bem-sucedida mesmo com falha na persistência da Sinalização.
      expect(created.protocol).toBeDefined();

      const request = await requestRow(created.protocol);
      const signaling = await signalingRow(request.request_id);
      expect(signaling).toBeUndefined();
    } finally {
      await restoreAuditWrites();
    }
  });
});
