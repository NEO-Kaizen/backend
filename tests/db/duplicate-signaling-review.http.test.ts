import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";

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
  resetDuplicateIndex,
  rebuildDuplicateIndex,
} from "../../src/modules/duplicates/indexLifecycle.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type { CreateRequestResponse } from "../../src/modules/DTOs/requests/RequestResponse.dto.ts";
import type { RequestInternalDetailDTO } from "../../src/modules/DTOs/requests/RequestInternalDetail.dto.ts";
import { makeRequestPayload } from "../helpers/factories.ts";

const DEMAND_HIGH = {
  title: "Automatizar a conferência de notas fiscais de fornecedores",
  requestType: "Automação",
  category: "Automação",
  processName: "Conferência de notas fiscais",
  description:
    "O time fiscal confere manualmente as notas fiscais recebidos dos fornecedores, comparando o valor, os impostos e o pedido de compra antes do lançamento no SAP.",
  problem:
    "São cerca de 600 notas por mês conferidas em planilhas, o que gera retrabalho, atraso no fechamento e risco de lançamento com divergência.",
  expectedResult:
    "Conferência automática das notas fiscais, com validação de impostos e vínculo ao pedido de compra.",
  justification: "Reduzir o trabalho manual e evitar lançamentos divergentes no fechamento.",
};

/** Monta um payload de criação sobrescrevendo apenas a Demanda. */
function payloadWithDemand(demand: CreateRequestPayload["demand"]): CreateRequestPayload {
  return {
    ...makeRequestPayload(),
    demand,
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

async function loginAnalista(client: TestClient): Promise<void> {
  await insertUser({ email: "analista@neo.com", profileName: "analista" });
  const login = await client.post("/auth/login", {
    email: "analista@neo.com",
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

/**
 * Cria duas Solicitações similares via HTTP e insere uma Sinalização pendente
 * diretamente no banco, descolando o teste da criação automática (que depende
 * do índice MiniSearch e do piso de similaridade).
 */
async function setupSignalingInDb(): Promise<{
  sourceProtocol: string;
  candidateProtocol: string;
  signalingId: string;
  sourceRequestId: string;
}> {
  const primeiro = await createRequest(payloadWithDemand(DEMAND_HIGH));
  const source = await createRequest(payloadWithDemand(DEMAND_HIGH));

  const primeiroRow = await requestRow(primeiro.protocol);
  const sourceRow = await requestRow(source.protocol);

  await rebuildDuplicateIndex();

  const signalingInserted = (
    await testDb("duplicate_signaling")
      .insert({
        request_id: sourceRow.request_id,
        status: "pending",
      })
      .returning(["signaling_id"])
  )[0] as { signaling_id: string };
  const signalingId = signalingInserted.signaling_id;

  await testDb("duplicate_signaling_candidates").insert({
    signaling_id: signalingId,
    candidate_request_id: primeiroRow.request_id,
    position: 0,
  });

  const signaling = await signalingRow(sourceRow.request_id);
  expect(signaling).toBeDefined();
  expect(signaling.status).toBe("pending");

  return {
    sourceProtocol: source.protocol,
    candidateProtocol: primeiro.protocol,
    signalingId,
    sourceRequestId: sourceRow.request_id,
  };
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  resetDuplicateIndex();
  await setDuplicateDetectionEnabled(true);
  // As tabelas de Sinalização não são truncadas pelo reset padrão; limpam-se
  // explicitamente para garantir isolamento entre testes.
  await testDb("duplicate_signaling_candidates").delete();
  await testDb("duplicate_signaling").delete();
});

afterAll(async () => {
  resetDuplicateIndex();
  await server.close();
  await closeTestDb();
});

describe("DB — Rejeição e descarte da Sinalização (RF33.2, issue #361)", () => {
  it("rejeita individualmente a candidata e persiste a rejeição (última → Sinalização removida)", async () => {
    const { sourceProtocol, candidateProtocol, sourceRequestId } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const rejectResponse = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "Candidata atende a necessidade diferente da fonte." },
    );
    expect(rejectResponse.status).toBe(200);
    const body = rejectResponse.body as {
      protocol: string;
      candidateProtocol: string;
      status: string | null;
      remainingCandidates: number;
    };
    expect(body.protocol).toBe(sourceProtocol);
    expect(body.candidateProtocol).toBe(candidateProtocol);
    expect(body.status).toBeNull(); // última candidata → Sinalização removida
    expect(body.remainingCandidates).toBe(0);

    // A Sinalização foi removida do banco (não bloqueia futura Sinalização).
    const signalingAfter = await testDb("duplicate_signaling")
      .where({ request_id: sourceRequestId })
      .first();
    expect(signalingAfter).toBeUndefined();

    // A Sinalização sai do detalhe interno (sem candidatas pendentes).
    const detail = await client.get(`/requests/${sourceProtocol}/internal`);
    expect(detail.status).toBe(200);
    const detailBody = detail.body as RequestInternalDetailDTO;
    expect(detailBody.duplicateSignaling).toBeNull();

    // Auditoria na mesma transação.
    const audit = await auditRow(sourceProtocol, "request.duplicate_signaling_candidate_rejected");
    expect(audit).toBeDefined();
    expect(audit.user_id).not.toBeNull();
    expect(["admin", "internal"]).toContain(audit.change_origin);
    expect(audit.request_protocol).toBe(sourceProtocol);
  });

  it("rejeita individualmente uma de duas candidatas e mantém a outra (status pending)", async () => {
    const primeiro = await createRequest(payloadWithDemand(DEMAND_HIGH));
    const segundo = await createRequest(payloadWithDemand(DEMAND_HIGH));
    const terceiro = await createRequest(payloadWithDemand(DEMAND_HIGH));

    const primeiroRow = await requestRow(primeiro.protocol);
    const segundoRow = await requestRow(segundo.protocol);
    const terceiroRow = await requestRow(terceiro.protocol);

    const signalingRowInserted = (
      await testDb("duplicate_signaling")
        .insert({
          request_id: terceiroRow.request_id,
          status: "pending",
        })
        .returning(["signaling_id"])
    )[0] as { signaling_id: string };
    const signalingId = signalingRowInserted.signaling_id;

    // Garante isolamento: remove quaisquer candidatos órfãos deste signaling.
    await testDb("duplicate_signaling_candidates").where({ signaling_id: signalingId }).delete();

    await testDb("duplicate_signaling_candidates").insert([
      {
        signaling_id: signalingId,
        candidate_request_id: primeiroRow.request_id,
        position: 0,
      },
      {
        signaling_id: signalingId,
        candidate_request_id: segundoRow.request_id,
        position: 1,
      },
    ]);

    // Resolve os protocolos das candidatas para montar a URL da requisição HTTP.
    const candidatosProtocolos = await testDb("requests")
      .whereIn("request_id", [primeiroRow.request_id, segundoRow.request_id])
      .select("request_id", "protocol");
    const protocoloPorId = new Map(candidatosProtocolos.map((r) => [r.request_id, r.protocol]));

    const candidatesDb = await signalingCandidates(signalingId);
    expect(candidatesDb.length).toBe(2);

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const primeiroProtocolo = protocoloPorId.get(primeiroRow.request_id);
    expect(primeiroProtocolo).toBeDefined();

    const rejectResponse = await client.post(
      `/requests/${terceiro.protocol}/duplicates/signaling/candidates/${primeiroProtocolo}/reject`,
      { justification: "Primeira candidata não é duplicada." },
    );
    expect(rejectResponse.status).toBe(200);
    const body = rejectResponse.body as { status: string; remainingCandidates: number };
    expect(body.status).toBe("pending"); // ainda há outra candidata
    expect(body.remainingCandidates).toBe(1);

    // Apenas a primeira foi rejeitada; a segunda permanece.
    const updated = await testDb("duplicate_signaling_candidates")
      .where({ signaling_id: signalingId })
      .orderBy("position", "asc")
      .orderBy("created_at", "asc");
    const primeiroId = candidatesDb[0].candidate_request_id;
    const segundoId = candidatesDb[1].candidate_request_id;
    const rejected = updated.find((c) => c.candidate_request_id === primeiroId);
    const stillPending = updated.find((c) => c.candidate_request_id === segundoId);
    expect(rejected).toBeDefined();
    expect(stillPending).toBeDefined();
    expect(rejected && rejected.rejected_at).not.toBeNull();
    expect(stillPending && stillPending.rejected_at).toBeNull();
  });

  it("descarte encerra permanentemente a Sinalização e rejeita todas as candidatas", async () => {
    const { sourceProtocol, signalingId } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const discardResponse = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/discard`,
      { justification: "Não há duplicidade real; encerrar a Sinalização definitivamente." },
    );
    expect(discardResponse.status).toBe(200);
    const body = discardResponse.body as { protocol: string; status: string };
    expect(body.protocol).toBe(sourceProtocol);
    expect(body.status).toBe("discarded");

    // A Sinalização está descartada no banco.
    const signaling = await signalingRow((await requestRow(sourceProtocol)).request_id);
    expect(signaling).toBeDefined();
    expect(signaling.discarded_at).not.toBeNull();
    expect(signaling.status).toBe("resolved");

    // Todas as candidatas foram rejeitadas.
    const candidatesDb = await testDb("duplicate_signaling_candidates")
      .where({ signaling_id: signalingId })
      .orderBy("position", "asc")
      .orderBy("created_at", "asc");
    expect(candidatesDb.every((c) => c.rejected_at !== null)).toBe(true);

    // O detalhe interno não expõe mais a Sinalização.
    const detail = await client.get(`/requests/${sourceProtocol}/internal`);
    expect(detail.status).toBe(200);
    const detailBody = detail.body as RequestInternalDetailDTO;
    expect(detailBody.duplicateSignaling).toBeNull();

    // Auditoria de descarte.
    const audit = await auditRow(sourceProtocol, "request.duplicate_signaling_discarded");
    expect(audit).toBeDefined();
    expect(audit.user_id).not.toBeNull();
    expect(["admin", "internal"]).toContain(audit.change_origin);
    expect(audit.request_protocol).toBe(sourceProtocol);
  });

  it("rollback do descarte falha quando a auditoria falha", async () => {
    const { sourceProtocol, signalingId } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    await failAuditWrites();
    try {
      const response = await client.post(
        `/requests/${sourceProtocol}/duplicates/signaling/discard`,
        { justification: "Justificativa qualquer." },
      );
      expect(response.status).toBe(500);

      // O descarte não persiste (rollback).
      const signaling = await signalingRow((await requestRow(sourceProtocol)).request_id);
      expect(signaling.discarded_at).toBeNull();
      const candidates = await signalingCandidates(signalingId);
      expect(candidates.every((c) => c.rejected_at === null)).toBe(true);
    } finally {
      await restoreAuditWrites();
    }
  });

  it("exige justificativa obrigatória (422 sem justificativa)", async () => {
    const { sourceProtocol, candidateProtocol } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "" },
    );
    expect(response.status).toBe(422);

    const discardResponse = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/discard`,
      { justification: "" },
    );
    expect(discardResponse.status).toBe(422);
  });

  it("sem custódia na linha-fonte retorna 404 (anti-enumeração)", async () => {
    const { sourceProtocol, candidateProtocol } = await setupSignalingInDb();

    // Analista tem a permissão, mas não é responsável pela linha-fonte → 404.
    const client = new TestClient(server.baseUrl);
    await loginAnalista(client);

    const response = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "Justificativa qualquer." },
    );
    expect(response.status).toBe(404);

    const discardResponse = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/discard`,
      { justification: "Justificativa qualquer." },
    );
    expect(discardResponse.status).toBe(404);
  });

  it("protocolo inexistente retorna 404 (anti-enumeração)", async () => {
    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.post("/requests/MAAT-0000-0000/duplicates/signaling/discard", {
      justification: "Justificativa qualquer.",
    });
    expect(response.status).toBe(404);
  });

  it("Sinalização já removida rejeita nova operação com 404", async () => {
    const { sourceProtocol, candidateProtocol } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    // Primeira rejeição encerra (última candidata → Sinalização removida).
    await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "Última candidata não é duplicada." },
    );

    // Segunda rejeição na mesma Sinalização já removida → 404.
    const response = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "Tentativa após remoção." },
    );
    expect(response.status).toBe(404);

    // Descarte em Sinalização já removida → 404.
    const discardResponse = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/discard`,
      { justification: "Tentativa após remoção." },
    );
    expect(discardResponse.status).toBe(404);
  });

  it("descartar Sinalização já descartada retorna 409", async () => {
    const { sourceProtocol } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    // Primeiro descarte encerra.
    await client.post(`/requests/${sourceProtocol}/duplicates/signaling/discard`, {
      justification: "Primeiro descarte.",
    });

    // Segundo descarte na mesma Sinalização já descartada → 409.
    const response = await client.post(`/requests/${sourceProtocol}/duplicates/signaling/discard`, {
      justification: "Segundo descarte.",
    });
    expect(response.status).toBe(409);
  });

  it("permite nova Sinalização para a mesma fonte após rejeição individual da última", async () => {
    const { sourceProtocol, candidateProtocol } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    // Rejeita a única candidata → Sinalização removida.
    await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "Última candidata não é duplicada." },
    );

    // Uma nova Solicitação similar deve gerar nova Sinalização para a mesma fonte.
    const novo = await createRequest(payloadWithDemand(DEMAND_HIGH));
    await rebuildDuplicateIndex();
    const novoRow = await requestRow(novo.protocol);

    const signalingAfter = await testDb("duplicate_signaling")
      .where({ request_id: novoRow.request_id })
      .first();
    expect(signalingAfter).toBeDefined();
    expect(signalingAfter.status).toBe("pending");
  });

  it("justificativa só com espaços retorna 422 (mesmo tratamento de inválida)", async () => {
    const { sourceProtocol, candidateProtocol } = await setupSignalingInDb();

    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const response = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/candidates/${candidateProtocol}/reject`,
      { justification: "   " },
    );
    expect(response.status).toBe(422);

    const discardResponse = await client.post(
      `/requests/${sourceProtocol}/duplicates/signaling/discard`,
      { justification: "   " },
    );
    expect(discardResponse.status).toBe(422);
  });
});
