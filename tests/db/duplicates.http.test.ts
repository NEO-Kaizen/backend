import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  startTestServer,
  TestClient,
  type TestServer,
  cleanupTestUploads,
} from "../helpers/http.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import {
  closeTestDb,
  insertAdmin,
  resetTestDb,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";
import {
  rebuildDuplicateIndex,
  resetDuplicateIndex,
} from "../../src/modules/duplicates/indexLifecycle.ts";
import { publishRequestProjection } from "../../src/modules/duplicates/projection.ts";
import { toSaoPauloQuarter } from "../../src/modules/duplicates/template.ts";
import type { DemandBlock } from "../../src/shared/types/requests.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type { CreateRequestResponse } from "../../src/modules/DTOs/requests/RequestResponse.dto.ts";
import { restoreDuplicateStatusBaseline } from "../helpers/duplicateStatus.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const DEMAND: DemandBlock = {
  title: "Automatizar conciliação bancária",
  requestType: "Automação",
  category: "Automação",
  processName: "Conciliação bancária mensal",
  description: "Conferência manual de extratos e lançamentos.",
  problem: "Retrabalho e risco de divergência no fechamento.",
  expectedResult: "Conciliação automática com trilha de conferência.",
  justification: "Reduzir esforço manual do time financeiro.",
};

/** Texto público da C01 do staging (2026-12-04), sem PII. */
const INVOICE_DEMAND: DemandBlock = {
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

const BOLETO_DEMAND: DemandBlock = {
  title: "Automatizar a emissão de boletos de cobrança",
  requestType: "Automação",
  category: "Automação",
  processName: "Emissão de boletos",
  description:
    "A emissão dos boletos de cobrança é feita manualmente no internet banking, um a um.",
  problem: "Emissão lenta e sujeita a erro de valor ou vencimento.",
  expectedResult: "Boletos emitidos automaticamente a partir da base de cobrança.",
  justification: "Reduzir o tempo do time financeiro com cobrança.",
};

const DELINQUENCY_DEMAND: DemandBlock = {
  title: "Automatizar o relatório de inadimplência",
  requestType: "Automação",
  category: "Automação",
  processName: "Relatório de inadimplência",
  description:
    "O relatório de inadimplência é montado em planilhas com dados de fontes diferentes.",
  problem: "Consolidação demorada e sem histórico confiável.",
  expectedResult: "Relatório de inadimplência gerado automaticamente com histórico.",
  justification: "Acompanhar a cobrança com dados atualizados.",
};

const TRAINING_DEMAND: DemandBlock = {
  title: "Automatizar o envio de lembretes de treinamento",
  requestType: "Automação",
  category: "Automação",
  processName: "Lembretes de treinamento",
  description: "Os lembretes de treinamento são enviados manualmente por e-mail.",
  problem: "Colaboradores esquecem os prazos e a equipe repete o envio.",
  expectedResult: "Lembretes automáticos antes de cada prazo de treinamento.",
  justification: "Aumentar a adesão aos treinamentos obrigatórios.",
};

const STORE_CHECKLIST_DEMAND: DemandBlock = {
  title: "Estudo de viabilidade para unificar o checklist de abertura de loja",
  requestType: "Estudo de viabilidade",
  category: "Estudo de viabilidade",
  processName: "Checklist de abertura de loja",
  description:
    "Avaliar a viabilidade de unificar os checklists de abertura de loja em um único modelo digital, com responsáveis e evidências de conferência.",
  problem:
    "Cada regional usa um checklist diferente, o que dificulta a auditoria e a comparação entre lojas.",
  expectedResult: "Modelo único de checklist com responsáveis e evidências.",
  justification: "Padronizar a abertura de lojas e facilitar a auditoria.",
};

const ARCHIVE_DEMAND: DemandBlock = {
  title: "Organizar o arquivo físico do almoxarifado",
  requestType: "Melhoria",
  category: "Outros",
  processName: "Arquivo do almoxarifado",
  description: "Separar e etiquetar os documentos antigos do almoxarifado por ano e tipo.",
  problem: "Os documentos estão misturados e são difíceis de localizar.",
  expectedResult: "Arquivo organizado por ano e tipo, com índice de consulta.",
  justification: "Facilitar consultas e auditorias.",
};

function demand(overrides: Partial<DemandBlock> = {}): DemandBlock {
  return { ...DEMAND, ...overrides };
}

function payloadForDemand(source: DemandBlock): CreateRequestPayload {
  const payload = makeRequestPayload();
  payload.demand = { ...source };
  return payload;
}

let server: TestServer;

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  await restoreDuplicateStatusBaseline();
  resetDuplicateIndex();
  await testDb("system_settings")
    .where({ settings_id: 1 })
    .update({ duplicate_detection_enabled: true });
});

afterAll(async () => {
  resetDuplicateIndex();
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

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

async function requestRow(protocol: string) {
  const row = await testDb("requests").where({ protocol }).first();
  if (!row) throw new Error(`Solicitação não encontrada: ${protocol}`);
  return row;
}

async function projectionRow(protocol: string) {
  const request = await requestRow(protocol);
  return testDb("request_public_projections").where({ request_id: request.request_id }).first();
}

async function checkDuplicates(demand: DemandBlock) {
  await rebuildDuplicateIndex();
  const client = new TestClient(server.baseUrl);
  const response = await client.post("/requests/duplicates/check", { demand });
  expect(response.status).toBe(200);
  return response.body as { confidence: string; items: Record<string, unknown>[] };
}

async function setStatusAndPublish(protocol: string, statusId: number): Promise<void> {
  // O Motor de Status exige auditoria na mesma transação da troca de Status.
  await updateRequestStatusForTest(protocol, statusId);
  const request = await requestRow(protocol);
  await testDb.transaction((trx) => publishRequestProjection(trx, request.request_id));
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

/** Conclui pela rota HTTP para gravar `concluded_at` e republicar a projeção. */
async function concludeRequest(protocol: string): Promise<void> {
  const client = new TestClient(server.baseUrl);
  await loginAdmin(client);

  const response = await client.patch(`/requests/${protocol}/status`, {
    targetStatus: 16,
    justification: "Demanda atendida.",
    lastTechnicalMessage: "Sua solicitação foi concluída.",
  });
  expect(response.status).toBe(200);
}

describe("DB — projeção pública e Alerta de duplicidade", () => {
  it("cria a projeção de aberta com texto tarjado e public_id independente do protocolo", async () => {
    const created = await createRequest(makeRequestPayload());
    const request = await requestRow(created.protocol);
    const projection = await projectionRow(created.protocol);

    expect(projection).toMatchObject({
      publication_status: "published",
      is_publicly_listable: true,
      public_title: "Automatizar conciliação",
      public_summary:
        "Descrição detalhada do processo e do problema.\n\nProcesso manual e sujeito a erros.",
      public_category: "Automação",
      public_status: "Em andamento",
      redaction_version: "v1-open-regex",
      version: 1,
      suppressed_at: null,
      suppression_reason: null,
    });
    expect(projection.public_id).toMatch(UUID_PATTERN);
    expect(projection.public_id).not.toBe(created.protocol);
    expect(projection.public_period).toBe(toSaoPauloQuarter(request.created_at));
    expect(projection.published_at).toBeTruthy();
  });

  it("abertas elegíveis aparecem com exatamente seis chaves e sem protocolo", async () => {
    const created = await createRequest(payloadForDemand(INVOICE_DEMAND));
    const projection = await projectionRow(created.protocol);

    const body = await checkDuplicates(INVOICE_DEMAND);

    expect(body.confidence).toBe("high");
    expect(body.items).toHaveLength(1);
    expect(Object.keys(body.items[0] ?? {}).sort()).toEqual([
      "category",
      "period",
      "publicId",
      "status",
      "summary",
      "title",
    ]);
    expect(body.items[0]).toEqual({
      publicId: projection.public_id,
      title: projection.public_title,
      summary: projection.public_summary,
      category: projection.public_category,
      status: projection.public_status,
      period: projection.public_period,
    });
    expect(JSON.stringify(body)).not.toContain(created.protocol);
  });

  it("duas abertas idênticas produzem high com os dois itens", async () => {
    await createRequest(payloadForDemand(INVOICE_DEMAND));
    await createRequest(payloadForDemand(INVOICE_DEMAND));

    const body = await checkDuplicates(INVOICE_DEMAND);

    expect(body.confidence).toBe("high");
    expect(body.items).toHaveLength(2);
    expect(body.items.every((item) => item["status"] === "Em andamento")).toBe(true);
  });

  it("aberta e concluída com texto formam o mesmo corpus", async () => {
    const open = await createRequest(payloadForDemand(INVOICE_DEMAND));
    const completed = await createRequest(payloadForDemand(INVOICE_DEMAND));
    await concludeRequest(completed.protocol);

    const openProjection = await projectionRow(open.protocol);
    const completedProjection = await projectionRow(completed.protocol);
    expect(openProjection).toMatchObject({ redaction_version: "v1-open-regex" });
    expect(completedProjection).toMatchObject({ redaction_version: "v1-regex" });

    const body = await checkDuplicates(INVOICE_DEMAND);

    expect(body.confidence).toBe("high");
    expect(body.items).toContainEqual({
      publicId: completedProjection.public_id,
      title: completedProjection.public_title,
      summary: completedProjection.public_summary,
      category: "Automação",
      status: "Concluída",
      period: completedProjection.public_period,
    });
    expect(body.items).toContainEqual({
      publicId: openProjection.public_id,
      title: openProjection.public_title,
      summary: openProjection.public_summary,
      category: "Automação",
      status: "Em andamento",
      period: openProjection.public_period,
    });
  });

  it("consulta sem relação em categoria com uma aberta retorna none", async () => {
    const repair = await createRequest(
      payloadForDemand({
        title: "Reparo no ar-condicionado do prédio",
        requestType: "Apoio técnico",
        category: "Apoio técnico",
        processName: "Manutenção predial",
        description: "A sala de reuniões está sem climatização desde a semana passada.",
        problem: "Equipamento com falha e atendimento externo pendente.",
        expectedResult: "Ar-condicionado reparado e sala liberada.",
        justification: "Garantir o uso da sala de reuniões.",
      }),
    );
    expect(await projectionRow(repair.protocol)).toMatchObject({
      redaction_version: "v1-open-regex",
      publication_status: "published",
    });

    const body = await checkDuplicates({
      title: "Solicitar novo teclado para a recepção",
      requestType: "Apoio técnico",
      category: "Apoio técnico",
      processName: "Compra de periféricos",
      description: "Preciso de um teclado novo para a recepção.",
      problem: "Teclado com teclas falhando.",
      expectedResult: "Teclado substituído.",
      justification: "Evitar interrupção no atendimento.",
    });

    expect(body).toEqual({ confidence: "none", items: [] });
  });

  it("consulta sem relação em categoria com uma concluída única retorna none (Q9/C07)", async () => {
    const checklist = await createRequest(payloadForDemand(STORE_CHECKLIST_DEMAND));
    await concludeRequest(checklist.protocol);
    expect(await projectionRow(checklist.protocol)).toMatchObject({
      redaction_version: "v1-regex",
      publication_status: "published",
    });

    // Q9 do staging: termo sem relação na categoria da C07 (que agora tem
    // texto real). Só Categoria/termo comum não pode sustentar o alerta.
    const body = await checkDuplicates({
      title: "zzqxestudoraro",
      requestType: "Estudo de viabilidade",
      category: "Estudo de viabilidade",
      processName: "zzqxestudoraro",
      description: "zzqxestudoraro",
      problem: "zzqxestudoraro",
      expectedResult: "zzqxestudoraro",
      justification: "zzqxestudoraro",
    });

    expect(body).toEqual({ confidence: "none", items: [] });
  });

  it("duplicata exata de concluída em Automação populada retorna high sem templates", async () => {
    const completed = await createRequest(payloadForDemand(INVOICE_DEMAND));
    await concludeRequest(completed.protocol);
    await createRequest(payloadForDemand(BOLETO_DEMAND));
    await createRequest(payloadForDemand(DELINQUENCY_DEMAND));
    await createRequest(payloadForDemand(TRAINING_DEMAND));

    const projection = await projectionRow(completed.protocol);
    const body = await checkDuplicates(INVOICE_DEMAND);

    expect(body.confidence).toBe("high");
    expect(body.items.length).toBeLessThanOrEqual(3);
    expect(body.items[0]).toEqual({
      publicId: projection.public_id,
      title: projection.public_title,
      summary: projection.public_summary,
      category: "Automação",
      status: "Concluída",
      period: projection.public_period,
    });
    expect(body.items.some((item) => String(item["title"]).startsWith("Solicitação de"))).toBe(
      false,
    );
  });

  it("paráfrase da concluída retorna high com o item presente", async () => {
    const completed = await createRequest(payloadForDemand(INVOICE_DEMAND));
    await concludeRequest(completed.protocol);
    await createRequest(payloadForDemand(BOLETO_DEMAND));
    await createRequest(payloadForDemand(DELINQUENCY_DEMAND));
    await createRequest(payloadForDemand(TRAINING_DEMAND));

    const projection = await projectionRow(completed.protocol);
    const body = await checkDuplicates({
      title: "Conferir notas fiscais de fornecedores automaticamente",
      requestType: "Automação",
      category: "Automação",
      processName: "Conferência de notas fiscais",
      description:
        "Validar impostos e pedido de compra das notas recebidas antes do lançamento no SAP.",
      problem: "A conferência manual de 600 notas por mês atrasa o fechamento e gera divergência.",
      expectedResult: "Notas conferidas automaticamente com validação de impostos.",
      justification: "Reduzir retrabalho e risco de lançamento incorreto.",
    });

    expect(body.confidence).toBe("high");
    expect(body.items).toContainEqual({
      publicId: projection.public_id,
      title: projection.public_title,
      summary: projection.public_summary,
      category: "Automação",
      status: "Concluída",
      period: projection.public_period,
    });
  });

  it("mesma categoria com assunto não relacionado retorna none", async () => {
    const completed = await createRequest(payloadForDemand(INVOICE_DEMAND));
    await concludeRequest(completed.protocol);

    const body = await checkDuplicates({
      title: "Padronizar o atendimento telefônico",
      requestType: "Automação",
      category: "Automação",
      processName: "Atendimento telefônico",
      description: "Criar um roteiro único para o atendimento telefônico.",
      problem: "Cada atendente usa um roteiro diferente.",
      expectedResult: "Roteiro padronizado e treinado com a equipe.",
      justification: "Melhorar a experiência de quem liga.",
    });

    expect(body).toEqual({ confidence: "none", items: [] });
  });

  it("Outros casa por conteúdo e a consulta só de categoria é descartada", async () => {
    const archive = await createRequest(payloadForDemand(ARCHIVE_DEMAND));
    const projection = await projectionRow(archive.protocol);

    const related = await checkDuplicates(demand({ ...ARCHIVE_DEMAND }));
    expect(related.confidence).toBe("high");
    expect(related.items).toContainEqual({
      publicId: projection.public_id,
      title: projection.public_title,
      summary: projection.public_summary,
      category: "Outros",
      status: "Em andamento",
      period: projection.public_period,
    });

    const categoryOnly = await checkDuplicates({
      title: "Outros",
      requestType: "Outros",
      category: "Outros",
      processName: "Outros",
      description: "zzqx",
      problem: "zzqy",
      expectedResult: "zzqz",
      justification: "zzqw",
    });

    expect(categoryOnly).toEqual({ confidence: "none", items: [] });
  });

  it("termo sem correspondência retorna none com lista vazia", async () => {
    await createRequest(makeRequestPayload());

    const unmatched: DemandBlock = {
      title: "xilofone",
      requestType: "xilofone",
      category: "xilofone",
      processName: "xilofone",
      description: "xilofone",
      problem: "xilofone",
      expectedResult: "xilofone",
      justification: "xilofone",
    };
    const body = await checkDuplicates(unmatched);

    expect(body).toEqual({ confidence: "none", items: [] });
  });

  it("exclui restritas, desfechos inelegíveis e allowlists desligadas", async () => {
    const restrictedPayload = makeRequestPayload();
    restrictedPayload.complementary = {
      ...restrictedPayload.complementary,
      handlesRestrictedInfo: "Contém dados financeiros sensíveis.",
    };
    const restricted = await createRequest(restrictedPayload);

    const statusCases = [
      { statusId: 10, reason: "ineligible_status" },
      { statusId: 13, reason: "ineligible_status" },
      // O 16 é terminal, mas é elegível desde a #210; sem `concluded_at`, a
      // linha cai em `missing_concluded_at` (e não em `terminal_status`).
      { statusId: 16, reason: "missing_concluded_at" },
      { statusId: 17, reason: "terminal_status" },
    ] as const;

    const createdByStatus: Array<{ protocol: string; reason: string }> = [];
    for (const testCase of statusCases) {
      const created = await createRequest(makeRequestPayload());
      await setStatusAndPublish(created.protocol, testCase.statusId);
      createdByStatus.push({ protocol: created.protocol, reason: testCase.reason });
    }

    const categoryDisabled = makeRequestPayload();
    categoryDisabled.demand.category = "Melhoria de processo";
    const disabledCategory = await createRequest(categoryDisabled);
    await testDb("categories")
      .where({ name: "Melhoria de processo" })
      .update({ is_publicly_listable: false });
    await testDb.transaction(async (trx) => {
      const request = await requestRow(disabledCategory.protocol);
      await publishRequestProjection(trx, request.request_id);
    });

    const statusDisabled = await createRequest(makeRequestPayload());
    await testDb("statuses")
      .where({ status_id: 5 })
      .update({ is_duplicate_corpus_eligible: false });
    await setStatusAndPublish(statusDisabled.protocol, 5);

    const body = await checkDuplicates(DEMAND);

    expect(body).toEqual({ confidence: "none", items: [] });

    await expect(projectionRow(restricted.protocol)).resolves.toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "restricted_request",
    });
    for (const item of createdByStatus) {
      await expect(projectionRow(item.protocol)).resolves.toMatchObject({
        publication_status: "suppressed",
        suppression_reason: item.reason,
      });
    }
    await expect(projectionRow(disabledCategory.protocol)).resolves.toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "ineligible_category",
    });
    await expect(projectionRow(statusDisabled.protocol)).resolves.toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "ineligible_status",
    });
  });

  it("status 19 (Duplicada) fica fora do corpus como terminal e inelegível", async () => {
    const previous = await testDb("statuses").where({ status_id: 19 }).first();
    try {
      await testDb("statuses").where({ status_id: 19 }).update({
        name: "Duplicada",
        is_active: true,
        is_terminal: true,
        is_restricted: false,
        is_public: false,
        is_paused: false,
        triage_mode: "none",
        mapping_mode: "none",
        is_duplicate_corpus_eligible: false,
      });

      const created = await createRequest(makeRequestPayload());
      const primary = await createRequest(payloadForDemand(ARCHIVE_DEMAND));
      const client = new TestClient(server.baseUrl);
      await loginAdmin(client);
      const marked = await client.post(`/requests/${created.protocol}/mark-duplicate`, {
        primaryProtocol: primary.protocol,
      });
      expect(marked.status).toBe(200);

      const body = await checkDuplicates(DEMAND);

      expect(body).toEqual({ confidence: "none", items: [] });
      await expect(projectionRow(created.protocol)).resolves.toMatchObject({
        publication_status: "suppressed",
        suppression_reason: "terminal_status",
      });
    } finally {
      if (previous) {
        await testDb("statuses").where({ status_id: 19 }).update({
          name: previous.name,
          description: previous.description,
          tone: previous.tone,
          is_active: previous.is_active,
          is_terminal: previous.is_terminal,
          is_restricted: previous.is_restricted,
          is_public: previous.is_public,
          is_paused: previous.is_paused,
          triage_mode: previous.triage_mode,
          mapping_mode: previous.mapping_mode,
          is_duplicate_corpus_eligible: previous.is_duplicate_corpus_eligible,
        });
      }
    }
  });

  it("flag desligada e índice resetado degradam para 200 vazio", async () => {
    await createRequest(payloadForDemand(INVOICE_DEMAND));
    expect((await checkDuplicates(INVOICE_DEMAND)).confidence).toBe("high");

    resetDuplicateIndex();
    const client = new TestClient(server.baseUrl);
    const resetResponse = await client.post("/requests/duplicates/check", {
      demand: INVOICE_DEMAND,
    });
    expect(resetResponse.status).toBe(200);
    expect(resetResponse.body).toEqual({ confidence: "none", items: [] });

    await testDb("system_settings")
      .where({ settings_id: 1 })
      .update({ duplicate_detection_enabled: false });
    const disabled = await checkDuplicates(INVOICE_DEMAND);
    expect(disabled).toEqual({ confidence: "none", items: [] });
  });

  it("canário de RN04 não vaza texto livre, protocolo ou PII", async () => {
    const canary = "CANARIO-RN04-XILOFONE-4242";
    const cpf = "123.456.789-00";
    const payload = makeRequestPayload();
    payload.demand.title = `${canary} conciliação`;
    payload.demand.description = `Descrição interna ${canary} CPF ${cpf}`;
    payload.demand.problem = `Problema ${canary}`;
    payload.complementary = {
      ...payload.complementary,
      handlesRestrictedInfo: `Sigilo ${canary}`,
    };

    const consoleSpies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ];

    try {
      const created = await createRequest(payload);
      const projection = await projectionRow(created.protocol);
      const projectionJson = JSON.stringify(projection);

      expect(projectionJson).not.toContain(canary);
      expect(projectionJson).not.toContain(cpf);
      expect(projectionJson).not.toContain(created.protocol);
      expect(projection.suppression_reason).toBe("restricted_request");

      const body = await checkDuplicates({ ...DEMAND, title: canary, category: canary });
      const serialized = JSON.stringify(body);

      expect(serialized).not.toContain(canary);
      expect(serialized).not.toContain(cpf);
      expect(serialized).not.toContain(created.protocol);
      for (const spy of consoleSpies) {
        for (const call of spy.mock.calls) {
          expect(JSON.stringify(call)).not.toContain(canary);
          expect(JSON.stringify(call)).not.toContain(cpf);
        }
      }
    } finally {
      for (const spy of consoleSpies) spy.mockRestore();
    }
  });

  it("edição de prazo/restrição e religação de Status/Categoria atualizam a projeção", async () => {
    const created = await createRequest(makeRequestPayload());
    const client = new TestClient(server.baseUrl);
    await loginAdmin(client);

    const base = makeRequestPayload();
    const internalPayload = {
      requester: {
        area: base.requester.area,
        department: base.requester.department,
        manager: base.requester.manager,
        additionalContact: base.requester.additionalContact,
      },
      demand: base.demand,
      operational: base.operational,
      complementary: { ...base.complementary, handlesRestrictedInfo: "Sigilo interno" },
    };

    const restrict = await client.patch(`/requests/${created.protocol}/internal`, internalPayload);
    expect(restrict.status).toBe(200);
    await expect(projectionRow(created.protocol)).resolves.toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "restricted_request",
    });

    const release = await client.patch(`/requests/${created.protocol}/internal`, {
      ...internalPayload,
      complementary: { ...base.complementary, handlesRestrictedInfo: false },
    });
    expect(release.status).toBe(200);
    await expect(projectionRow(created.protocol)).resolves.toMatchObject({
      publication_status: "published",
      suppression_reason: null,
    });

    const toIneligible = await client.patch(`/requests/${created.protocol}/status`, {
      targetStatus: 10,
      justification: "Teste de supressão.",
    });
    expect(toIneligible.status).toBe(200);
    await expect(projectionRow(created.protocol)).resolves.toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "ineligible_status",
    });

    const backToOpen = await client.patch(`/requests/${created.protocol}/status`, {
      targetStatus: 1,
      justification: "Reabertura no teste.",
      lastTechnicalMessage: "Sua solicitação está em andamento.",
    });
    expect(backToOpen.status).toBe(200);
    await expect(projectionRow(created.protocol)).resolves.toMatchObject({
      publication_status: "published",
      suppression_reason: null,
    });

    await testDb("categories").where({ category_id: 1 }).update({ is_publicly_listable: false });
    await testDb.transaction(async (trx) => {
      const request = await requestRow(created.protocol);
      await publishRequestProjection(trx, request.request_id);
    });
    await expect(projectionRow(created.protocol)).resolves.toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "ineligible_category",
    });

    await testDb("categories").where({ category_id: 1 }).update({ is_publicly_listable: true });
    await testDb.transaction(async (trx) => {
      const request = await requestRow(created.protocol);
      await publishRequestProjection(trx, request.request_id);
    });
    await expect(projectionRow(created.protocol)).resolves.toMatchObject({
      publication_status: "published",
      suppression_reason: null,
    });
  });
});
