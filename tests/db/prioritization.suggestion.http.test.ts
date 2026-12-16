import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  expectErrorEnvelope,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertProfessional,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";
import { toSaoPauloDateOnly } from "../../src/shared/utils/date.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const PRIVACY_MARKER = "PII-MARCADOR-NAO-VAZAR";

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});
beforeEach(resetTestDb);
afterAll(async () => {
  await server.close();
  await closeTestDb();
});

const suggestionPath = (protocol: string) => `/prioritization/${protocol}/suggestion`;

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  const response = await client.post("/auth/login", {
    email,
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(response.status).toBe(200);
  return client;
}

function daysFromNow(days: number): string {
  return toSaoPauloDateOnly(new Date(Date.now() + days * 86_400_000)) ?? "";
}

/** Solicitação com Sinais estruturados conhecidos, sob Custódia do analista. */
async function fixture() {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
  });
  const analyst = await insertUser({
    profileName: "analista",
    email: "analista@example.invalid",
  });
  const professionalId = await insertProfessional(analyst.user_id);

  const payload = makeRequestPayload();
  payload.demand = {
    ...payload.demand,
    requestType: "Automação",
    description: `${PRIVACY_MARKER} descrição da necessidade`,
    justification: `${PRIVACY_MARKER} justificativa da demanda`,
  };
  payload.operational = {
    ...payload.operational,
    operationalImpact: "Crítico",
    perceivedCriticality: "Alta",
    hasManualControls: false,
    desiredDeadline: daysFromNow(20),
    executionFrequency: "Semanal",
    volumetry: "500",
    peopleInvolved: 3,
    monthlyEffortHours: 40,
    averageExecutionTime: "2h",
    mainRisks: `${PRIVACY_MARKER} riscos`,
    clientImpact: `${PRIVACY_MARKER} impacto no cliente`,
  };
  payload.complementary = {
    ...payload.complementary,
    dependsOnOtherAreas: "Depende de TI",
  };

  const { protocol } = await registerRequest(payload, [], requester.user_id);
  await testDb("requests").where({ protocol }).update({ professional_id: professionalId });

  return { protocol, client: await login(analyst.email) };
}

it("devolve a Sugestão de prioridade com Sinais estruturados e sem efeitos colaterais", async () => {
  const f = await fixture();

  const response = await f.client.post(suggestionPath(f.protocol), {
    triageDraft: { preliminaryComplexity: `${PRIVACY_MARKER} complexidade preliminar` },
  });

  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.text).not.toContain(PRIVACY_MARKER);
  expect(response.text).not.toContain("Maria Solicitante");

  expect(response.body).toMatchObject({
    protocol: f.protocol,
    suggestion: {
      notes: {
        impacto_operacional: 5,
        risco_operacional: 4,
        urgencia: 4,
        volumetria: 3,
        esforco_manual: 2,
        impacto_cliente: 4,
        // desiredDeadline (+20 dias → 4) pontua de fato: o pg devolve o DATE
        // como Date e o repository converte via toDateOnly (não anula).
        prazo_regulatorio: 4,
        areas_impactadas: 5,
        alinhamento_estrategico: 3,
        complexidade_estimada: 4,
      },
      score: 38,
      maxScore: 50,
      classification: "Alta",
      rulesVersion: "rules-v1",
    },
  });

  const suggestion = (
    response.body as {
      suggestion: {
        notes: Record<string, number>;
        justification: string;
        criteria: Array<{
          id: string;
          name: string;
          weight: number;
          note: number;
          isDefault: boolean;
          sources: Array<{ field: string; weight: number; score: number; isDefault: boolean }>;
        }>;
      };
    }
  ).suggestion;

  expect(suggestion.justification).toHaveLength(655);
  expect(suggestion.criteria.map((criterion) => criterion.id)).toEqual([
    "impacto_operacional",
    "risco_operacional",
    "urgencia",
    "volumetria",
    "esforco_manual",
    "impacto_cliente",
    "prazo_regulatorio",
    "areas_impactadas",
    "alinhamento_estrategico",
    "complexidade_estimada",
  ]);

  expect(suggestion.criteria[0]).toMatchObject({
    name: "Impacto operacional",
    weight: 10,
    note: 5,
    isDefault: false,
    sources: [
      { field: "operationalImpact", weight: 10, score: 5, isDefault: false },
      { field: "perceivedCriticality", weight: 5, score: 4, isDefault: false },
    ],
  });
  expect(suggestion.criteria[9]).toMatchObject({
    note: 4,
    isDefault: false,
    sources: [
      { field: "preliminaryComplexity", weight: 10, score: 3, isDefault: false },
      { field: "processSteps", weight: 5, score: 5, isDefault: false },
      { field: "systemsUsed", weight: 5, score: 5, isDefault: false },
    ],
  });

  expect(await testDb("prioritization_evaluations").where({ protocol: f.protocol })).toHaveLength(
    0,
  );
  const request = await testDb("requests").where({ protocol: f.protocol }).first("priority_id");
  expect(request?.priority_id).toBeNull();
  expect(
    await testDb("audit_history").where({
      entity_type: "prioritization",
      entity_id: f.protocol,
    }),
  ).toHaveLength(0);
});

it("recalcula o score com os pesos vigentes e classifica pelas faixas cadastradas", async () => {
  const f = await fixture();
  await testDb("criteria").whereNot({ criterion_id: "impacto_operacional" }).update({ weight: 1 });

  try {
    const weighted = await f.client.post(suggestionPath(f.protocol), {});
    expect(weighted.status).toBe(200);
    expect(weighted.body).toMatchObject({
      suggestion: { score: 44.2, classification: "Crítica" },
    });

    await testDb("criteria").update({ weight: 10 });
    await testDb("priorities").where({ level: "Baixa" }).update({ max_score: 50 });

    const reclassified = await f.client.post(suggestionPath(f.protocol), {});
    expect(reclassified.status).toBe(200);
    expect(reclassified.body).toMatchObject({
      suggestion: { score: 39, classification: "Baixa" },
    });
  } finally {
    await testDb("criteria").update({ weight: 10 });
    await testDb("priorities").where({ level: "Baixa" }).update({ max_score: 20 });
  }
});

it.each([
  ["campo desconhecido no corpo", { score: 50 }],
  [
    "rascunho de triagem acima de 4.000 caracteres",
    { triageDraft: { preliminaryComplexity: "a".repeat(4_001) } },
  ],
  ["campo desconhecido no rascunho", { triageDraft: { perceivedRisks: "x" } }],
])("recusa %s com 400", async (_label, body) => {
  const f = await fixture();

  const response = await f.client.post(suggestionPath(f.protocol), body);

  expect(response.status).toBe(400);
  expectErrorEnvelope(response, { statusCode: 400 });
  expect(await testDb("prioritization_evaluations").where({ protocol: f.protocol })).toHaveLength(
    0,
  );
});

it("recusa sem sessão com 401", async () => {
  const f = await fixture();
  const anonymous = new TestClient(server.baseUrl);

  const response = await anonymous.post(suggestionPath(f.protocol), {});

  expect(response.status).toBe(401);
  expectErrorEnvelope(response, { statusCode: 401 });
});

it("recusa analista sem Custódia da solicitação com 403", async () => {
  const f = await fixture();
  const otherAnalyst = await insertUser({
    profileName: "analista",
    email: "outro-analista@example.invalid",
  });
  const otherClient = await login(otherAnalyst.email);

  const response = await otherClient.post(suggestionPath(f.protocol), {});

  expect(response.status).toBe(403);
  expectErrorEnvelope(response, { statusCode: 403 });
  expect(await testDb("prioritization_evaluations").where({ protocol: f.protocol })).toHaveLength(
    0,
  );
});

it("recusa autenticado sem permissão prioritization:write com 403", async () => {
  const f = await fixture();
  // Visualizador tem sessão mas não possui a chave `prioritization:write`.
  const visualizador = await insertUser({
    profileName: "visualizador",
    email: "visualizador@example.invalid",
  });
  const visualizadorClient = await login(visualizador.email);

  const response = await visualizadorClient.post(suggestionPath(f.protocol), {});

  expect(response.status).toBe(403);
  expectErrorEnvelope(response, { statusCode: 403 });
  expect(await testDb("prioritization_evaluations").where({ protocol: f.protocol })).toHaveLength(
    0,
  );
});

it("responde 404 para protocolo inexistente", async () => {
  const f = await fixture();

  const response = await f.client.post(suggestionPath("MAAT-XXXX-YYYY"), {});

  expect(response.status).toBe(404);
  expectErrorEnvelope(response, { statusCode: 404 });
});

it("responde 500 quando a configuração de Critérios está divergente", async () => {
  const f = await fixture();
  await testDb("criteria").where({ criterion_id: "urgencia" }).update({ active: false });

  try {
    const response = await f.client.post(suggestionPath(f.protocol), {});

    expect(response.status).toBe(500);
    expectErrorEnvelope(response, { statusCode: 500, message: /10 critérios ativos/ });
  } finally {
    await testDb("criteria").where({ criterion_id: "urgencia" }).update({ active: true });
  }
});

it("avalia os Sinais de texto do banco e usa o preliminaryComplexity do rascunho", async () => {
  const f = await fixture();

  const withDraft = await f.client.post(suggestionPath(f.protocol), {
    triageDraft: { preliminaryComplexity: "alta" },
  });

  expect(withDraft.status).toBe(200);
  // Sinais de texto do banco são avaliados (não são mais neutros):
  // mainRisks tem texto sem grupo reconhecido → 3, participa da média com hasManualControls(5) → 4
  // clientImpact tem "cliente" → 4, com operationalImpact(4) → 4
  // preliminaryComplexity "alta" (4) + processSteps (5) + systemsUsed (5) → 5
  expect(withDraft.body).toMatchObject({
    suggestion: {
      notes: {
        risco_operacional: 4,
        impacto_cliente: 4,
        complexidade_estimada: 5,
      },
    },
  });
  expect(withDraft.text).not.toContain(PRIVACY_MARKER);

  const withoutDraft = await f.client.post(suggestionPath(f.protocol), {});
  expect(withoutDraft.status).toBe(200);
  // sem preliminaryComplexity, complexidade_estimada fica só com processSteps (5)
  expect(withoutDraft.body).toMatchObject({
    suggestion: { notes: { complexidade_estimada: 5 } },
  });

  expect(withDraft.body).not.toEqual(withoutDraft.body);
});
