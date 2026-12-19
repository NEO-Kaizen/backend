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
  insertProfessional,
  insertUser,
  restoreAuditWrites,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";
import {
  rebuildDuplicateIndex,
  resetDuplicateIndex,
} from "../../src/modules/duplicates/indexLifecycle.ts";
import * as duplicatesService from "../../src/modules/duplicates/duplicates.service.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type { CreateRequestResponse } from "../../src/modules/DTOs/requests/RequestResponse.dto.ts";
import type { RequestInternalDetailDTO } from "../../src/modules/DTOs/requests/RequestInternalDetail.dto.ts";
import type { QueueItem } from "../../src/shared/types/queue.types.ts";

const DEMAND_HIGH = {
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

// Repetição de termos mantém o score BM25 acima do piso de confiança quando
// quatro candidatas idênticas entram no corpus (o IDF cai com documentos
// repetidos). Usado no teste do limite de candidatas.
const DEMAND_HIGH_DENSE = {
  ...DEMAND_HIGH,
  description:
    DEMAND_HIGH.description +
    " notas fiscais fornecedores automacao automatizar conferencia notas fiscais fornecedores time fiscal",
  problem: DEMAND_HIGH.problem + " notas fiscais fornecedores",
};

const DEMAND_NONE = {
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
function payloadWithDemand(demand: Record<string, unknown>): CreateRequestPayload {
  return {
    ...makeRequestPayload(),
    demand: demand as unknown as CreateRequestPayload["demand"],
  };
}

let server: TestServer;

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

async function loginAnalista(client: TestClient): Promise<string> {
  const analyst = await insertUser({ email: "analista@neo.com", profileName: "analista" });
  await insertProfessional(analyst.user_id);
  const login = await client.post("/auth/login", {
    email: "analista@neo.com",
    password: "SenhaTeste@123",
  });
  expect(login.status).toBe(200);
  return String(analyst.user_id);
}

async function loginVisualizador(client: TestClient): Promise<void> {
  await insertUser({ email: "visualizador@neo.com", profileName: "visualizador" });
  const login = await client.post("/auth/login", {
    email: "visualizador@neo.com",
    password: "SenhaTeste@123",
  });
  expect(login.status).toBe(200);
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
    .orderBy("position", "asc")
    .orderBy("created_at", "asc");
}

async function auditRow(entityId: string, actionType: string) {
  return testDb("audit_history").where({ entity_id: entityId, action_type: actionType }).first();
}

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
    await createRequest(payloadWithDemand(DEMAND_HIGH));

    await rebuildDuplicateIndex();

    // Segunda solicitação semelhante: detecção deve retornar high e gerar Sinalização.
    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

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
    const created = await createRequest(payloadWithDemand(DEMAND_NONE));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
  });

  it("não cria Sinalização e não bloqueia quando a flag está desligada", async () => {
    await setDuplicateDetectionEnabled(false);

    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
    expect(created.protocol).toBeDefined();
  });

  it("degradação: índice indisponível não bloqueia a criação nem gera Sinalização", async () => {
    // Não chama rebuildDuplicateIndex: índice não está pronto.
    await setDuplicateDetectionEnabled(true);

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
    expect(created.protocol).toBeDefined();
  });

  it("falha na detecção não bloqueia a criação nem gera Sinalização", async () => {
    // Corpus populado: sem a falha simulada, a detecção retornaria `high`.
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    // Simula falha na detecção (ex.: índice corrompido ou serviço indisponível).
    const spy = vi.spyOn(duplicatesService, "checkDuplicates");
    spy.mockRejectedValueOnce(new Error("índice indisponível"));
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    try {
      const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

      // A criação continua bem-sucedida apesar da falha na detecção.
      expect(created.protocol).toBeDefined();
      expect(created.status).toBe("Solicitação enviada");
      expect(errorSpy).toHaveBeenCalled();

      const request = await requestRow(created.protocol);
      const signaling = await signalingRow(request.request_id);
      expect(signaling).toBeUndefined();
    } finally {
      spy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it("expõe hasDuplicateSignaling na Fila para solicitação com Sinalização pendente", async () => {
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get("/queue?page=1&pageSize=10");
    expect(response.status).toBe(200);

    const body = response.body as { data: QueueItem[] };
    const item = body.data.find((i) => i.protocol === created.protocol);
    expect(item).toBeDefined();
    expect(item!.hasDuplicateSignaling).toBe(true);
  });

  it("não expõe hasDuplicateSignaling quando não há Sinalização", async () => {
    // Índice vazio: nenhuma solicitação publicada semelhante.
    const created = await createRequest(payloadWithDemand(DEMAND_NONE));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get("/queue?page=1&pageSize=10");
    expect(response.status).toBe(200);

    const body = response.body as { data: QueueItem[] };
    const item = body.data.find((i) => i.protocol === created.protocol);
    expect(item).toBeDefined();
    expect(item!.hasDuplicateSignaling).toBe(false);
  });

  it("exibe duplicateSignaling no detalhe interno com até três candidatas (protocolo, título, status)", async () => {
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get(`/requests/${created.protocol}/internal`);
    expect(response.status).toBe(200);

    const body = response.body as RequestInternalDetailDTO;
    expect(body.duplicateSignaling).not.toBeNull();
    expect(body.duplicateSignaling!.status).toBe("pending");
    expect(body.duplicateSignaling!.candidates.length).toBeGreaterThan(0);
    expect(body.duplicateSignaling!.candidates.length).toBeLessThanOrEqual(3);

    for (const c of body.duplicateSignaling!.candidates) {
      expect(c.protocol).toBeDefined();
      expect(c.title).toBeDefined();
      expect(c.status).toBeDefined();
      // Nunca expõe similaridade, texto bruto ou dados do solicitante.
      expect(Object.keys(c).sort()).toEqual(["protocol", "status", "title"]);
    }
  });

  it("detalhe interno sem Sinalização retorna duplicateSignaling null", async () => {
    // Índice vazio: nenhuma solicitação publicada semelhante.
    const created = await createRequest(payloadWithDemand(DEMAND_NONE));

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.get(`/requests/${created.protocol}/internal`);
    expect(response.status).toBe(200);

    const body = response.body as RequestInternalDetailDTO;
    expect(body.duplicateSignaling).toBeNull();
  });

  it("criação automática gera Auditoria com ator de sistema, sem texto bruto nem Similaridade", async () => {
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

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

  it("perfil interno sem Custódia na linha não vê duplicateSignaling (404)", async () => {
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const client = new TestClient(server.baseUrl);
    await loginAnalista(client);

    // Analista sem Custódia na linha recebe 404 (anti-enumeração).
    const response = await client.get(`/requests/${created.protocol}/internal`);
    expect(response.status).toBe(404);
  });

  it("detalhe da candidata continua sujeito à autorização própria", async () => {
    const candidate = await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const admin = new TestClient(server.baseUrl);
    await loginAdmin(admin);

    const analyst = new TestClient(server.baseUrl);
    const analystId = await loginAnalista(analyst);

    // Analista recebe Custódia apenas da fonte, não da candidata.
    const assign = await admin.patch(`/requests/${created.protocol}/internal/assignee`, {
      assigneeId: analystId,
    });
    expect(assign.status).toBe(200);

    const sourceDetail = await analyst.get(`/requests/${created.protocol}/internal`);
    expect(sourceDetail.status).toBe(200);
    const sourceBody = sourceDetail.body as RequestInternalDetailDTO;
    expect(sourceBody.duplicateSignaling).not.toBeNull();
    expect(sourceBody.duplicateSignaling!.candidates.map((c) => c.protocol)).toEqual([
      candidate.protocol,
    ]);

    const candidateDetail = await analyst.get(`/requests/${candidate.protocol}/internal`);
    expect(candidateDetail.status).toBe(404);
  });

  it("visualizador com leitura de todas as linhas vê duplicateSignaling na fila e no detalhe", async () => {
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const client = new TestClient(server.baseUrl);
    await loginVisualizador(client);

    // Visualizador vê hasDuplicateSignaling na fila.
    const queueResponse = await client.get("/queue?page=1&pageSize=10");
    expect(queueResponse.status).toBe(200);
    const queueBody = queueResponse.body as { data: QueueItem[] };
    const item = queueBody.data.find((i) => i.protocol === created.protocol);
    expect(item).toBeDefined();
    expect(item!.hasDuplicateSignaling).toBe(true);

    // Visualizador vê duplicateSignaling no detalhe interno.
    const detailResponse = await client.get(`/requests/${created.protocol}/internal`);
    expect(detailResponse.status).toBe(200);
    const detailBody = detailResponse.body as RequestInternalDetailDTO;
    expect(detailBody.duplicateSignaling).not.toBeNull();
  });

  it("não inclui a própria Solicitação-fonte entre as candidatas", async () => {
    // Uma única solicitação similar: não deve gerar Sinalização porque a
    // única candidata seria a própria fonte, excluída pelo serviço.
    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeUndefined();
  });

  it("limita a três candidatas anteriores", async () => {
    // Quatro solicitações similares entram no corpus antes da fonte.
    for (let i = 0; i < 4; i++) {
      await createRequest(payloadWithDemand(DEMAND_HIGH_DENSE));
    }
    await rebuildDuplicateIndex();

    // Quinta solicitação: fonte mais nova, com 4 candidatas anteriores.
    const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const request = await requestRow(created.protocol);
    const signaling = await signalingRow(request.request_id);
    expect(signaling).toBeDefined();
    expect(signaling.status).toBe("pending");

    const candidates = await signalingCandidates(signaling.signaling_id);
    expect(candidates.length).toBe(3);

    // A criação continua bem-sucedida.
    expect(created.protocol).toBeDefined();
    expect(created.status).toBe("Solicitação enviada");
  });

  it("falha na persistência da Sinalização não bloqueia a criação nem apaga anexos", async () => {
    await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();

    // Força a Auditoria a falhar dentro da transação de persistência.
    await failAuditWrites();

    try {
      const created = await createRequest(payloadWithDemand(DEMAND_HIGH));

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
