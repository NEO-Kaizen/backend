import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { clearAllCaches } from "../../src/shared/cache/appCache.ts";
import { makeRequestDraftPayload } from "../helpers/factories.ts";
import { startTestServer, TestClient, type TestServer } from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertUser,
  resetTestDb,
  testDb,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;
const MIGRATION = { name: "20261219180000_create_request_drafts.js" };

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  clearAllCaches();
});

afterAll(async () => {
  await server.close();
  await closeTestDb();
});

async function login(email: string): Promise<TestClient> {
  const client = new TestClient(server.baseUrl);
  const response = await client.post("/auth/login", { email, password: DEFAULT_TEST_PASSWORD });
  expect(response.status).toBe(200);
  return client;
}

async function insertRequester(overrides: { fullName?: string; email?: string } = {}) {
  return insertUser({
    profileName: "solicitante",
    fullName: overrides.fullName ?? "Ana Conta",
    email: overrides.email ?? "ana.conta@example.invalid",
  });
}

function filledDraft() {
  return makeRequestDraftPayload({
    identification: {
      fullName: "Nome adulterado",
      corporateEmail: "adulterado@externo.com",
      area: "Operações",
      department: "Atendimento",
      manager: "João Souza",
      additionalContact: "11 99999-0000",
    },
    demand: {
      title: "Automatizar triagem",
      category: "Automação",
      processName: "Triagem de chamados",
      requestType: "Melhoria",
      description: "Descrição fictícia",
      problem: "Processo manual",
      justification: "Reduzir retrabalho",
      expectedResult: "Triagem automática",
    },
    operational: {
      processDescription: "Descrição do processo",
      processSteps: "Passo 1",
      systemsUsed: "Sistema interno",
      executionFrequency: "Diária",
      volumetry: "100",
      peopleInvolved: "2",
      averageExecutionTime: "30 minutos",
      monthlyEffortHours: "10",
      hasManualControls: "Sim",
      hasManualControlsDetail: "Planilha compartilhada",
      mainRisks: "Erro humano",
      clientImpact: "Baixo",
      operationalImpact: "Médio",
      desiredDeadline: "2026-12-31",
      perceivedCriticality: "Média",
    },
    complementary: {
      hasProcessDocumentation: "Sim",
      hasProcessDocumentationDetail: "Manual interno",
      hasSimilarSolution: "Não",
      hasSimilarSolutionDetail: "",
      dependsOnOtherAreas: "Não",
      dependsOnOtherAreasDetail: "",
      handlesRestrictedInfo: "Não",
      handlesRestrictedInfoDetail: "",
      additionalNotes: "Observação",
      files: [
        {
          id: "file-1",
          fileName: "manual.pdf",
          mimeType: "application/pdf",
          sizeBytes: 1024,
        },
      ],
      preferredSchedule: ["2026-12-31T09:00"],
    },
    currentStep: 4,
    completedSteps: [1, 2, 3],
    visitedSteps: [1, 2, 3, 4],
  });
}

describe("HTTP real — /requests/draft (RF19)", () => {
  it("salva, retoma e descarta um único rascunho por conta com identidade reescrita", async () => {
    const user = await insertRequester();
    const client = await login(user.email);
    const draft = filledDraft();

    const saved = await client.put("/requests/draft", { draft });

    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      draft: {
        ...draft,
        identification: {
          ...draft.identification,
          fullName: user.full_name,
          corporateEmail: user.email,
        },
      },
      updatedAt: expect.any(String),
    });
    expect(Number.isNaN(Date.parse((saved.body as { updatedAt: string }).updatedAt))).toBe(false);

    const rows = await testDb("request_drafts");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ user_id: user.user_id });
    expect(rows[0].draft).toMatchObject({
      identification: { fullName: user.full_name, corporateEmail: user.email },
      operational: { hasManualControlsDetail: "Planilha compartilhada" },
      complementary: { additionalNotes: "Observação" },
    });

    const loaded = await client.get("/requests/draft");
    expect(loaded.status).toBe(200);
    expect(loaded.body).toEqual(saved.body);
    expect(loaded.headers.get("cache-control")).toBe("private, no-store");

    await testDb("users").where({ user_id: user.user_id }).update({
      full_name: "Ana Atualizada",
      email: "ana.atualizada@example.invalid",
    });
    clearAllCaches();
    const reloaded = await client.get("/requests/draft");
    expect(reloaded.status).toBe(200);
    expect(reloaded.body).toMatchObject({
      draft: {
        identification: {
          fullName: "Ana Atualizada",
          corporateEmail: "ana.atualizada@example.invalid",
        },
      },
    });

    const updatedDraft = { ...draft, currentStep: 3 };
    const updated = await client.put("/requests/draft", { draft: updatedDraft });
    expect(updated.status).toBe(200);
    expect((updated.body as { draft: { currentStep: number } }).draft.currentStep).toBe(3);
    await expect(testDb("request_drafts")).resolves.toHaveLength(1);

    const discarded = await client.del("/requests/draft");
    expect(discarded.status).toBe(204);
    await expect(testDb("request_drafts")).resolves.toHaveLength(0);

    const discardedAgain = await client.del("/requests/draft");
    expect(discardedAgain.status).toBe(204);
  });

  it("isola o rascunho por conta autenticada", async () => {
    const firstUser = await insertRequester({ email: "primeira@example.invalid" });
    const secondUser = await insertRequester({ email: "segunda@example.invalid" });
    const firstClient = await login(firstUser.email);
    const secondClient = await login(secondUser.email);

    expect((await firstClient.put("/requests/draft", { draft: filledDraft() })).status).toBe(200);

    const secondGet = await secondClient.get("/requests/draft");
    expect(secondGet.status).toBe(200);
    expect(secondGet.body).toEqual({ draft: null, updatedAt: null });

    expect((await firstClient.get("/requests/draft")).status).toBe(200);
  });

  it("expira e remove o rascunho com mais de 7 dias na leitura", async () => {
    const user = await insertRequester();
    const client = await login(user.email);
    expect((await client.put("/requests/draft", { draft: filledDraft() })).status).toBe(200);

    const oldDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    await testDb("request_drafts").where({ user_id: user.user_id }).update({
      updated_at: oldDate,
    });

    const response = await client.get("/requests/draft");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ draft: null, updatedAt: null });
    await expect(testDb("request_drafts")).resolves.toHaveLength(0);
  });

  it("remove o rascunho em cascata quando a conta é excluída", async () => {
    const user = await insertRequester();
    const client = await login(user.email);
    expect((await client.put("/requests/draft", { draft: filledDraft() })).status).toBe(200);

    await testDb("users").where({ user_id: user.user_id }).del();

    await expect(testDb("request_drafts")).resolves.toHaveLength(0);
  });

  it("reverte e reaplica a migration do rascunho", async () => {
    await testDb.migrate.down(MIGRATION);
    try {
      expect(await testDb.schema.hasTable("request_drafts")).toBe(false);
    } finally {
      await testDb.migrate.up(MIGRATION);
    }
    expect(await testDb.schema.hasTable("request_drafts")).toBe(true);
  });
});
