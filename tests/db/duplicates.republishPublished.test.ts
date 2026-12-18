import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import { republishPublishedProjections } from "../../src/modules/duplicates/duplicates.republishPublished.ts";
import { buildOpenRequestTemplate } from "../../src/modules/duplicates/template.ts";
import type { DemandBlock } from "../../src/shared/types/requests.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const { registerRequest } = await import("../../src/modules/requests/requests.service.ts");

const DEMAND: DemandBlock = {
  title: "Organizar o arquivo físico do almoxarifado",
  requestType: "Outros",
  category: "Outros",
  processName: "Arquivo do almoxarifado",
  description: "As pastas de recebimento estão acumuladas sem critério de arquivamento.",
  problem: "A busca por documentos antigos demora e há risco de perda de comprovantes.",
  expectedResult: "Arquivo organizado por data e fornecedor, com índice de consulta.",
  justification: "Reduzir o tempo de localização e evitar perdas de documentos.",
};

interface CreatedRequest {
  request_id: string;
  protocol: string;
  created_at: Date;
}

async function createOpenRequest(
  overrides: { demand?: Partial<DemandBlock>; restricted?: boolean } = {},
): Promise<CreatedRequest> {
  const payload = makeRequestPayload();
  payload.demand = { ...payload.demand, ...DEMAND, ...overrides.demand };
  payload.complementary = {
    ...payload.complementary,
    handlesRestrictedInfo: overrides.restricted ? "Sim" : false,
  };

  const created = await registerRequest(payload, []);
  const request = await testDb("requests")
    .where({ protocol: created.protocol })
    .first("request_id", "protocol", "created_at");

  if (!request) throw new Error(`Solicitação não encontrada: ${created.protocol}`);
  return request as CreatedRequest;
}

async function projectionOf(requestId: string) {
  const projection = await testDb("request_public_projections")
    .where({ request_id: requestId })
    .first();

  if (!projection) throw new Error(`Projeção não encontrada: ${requestId}`);
  return projection;
}

/** Simula a linha publicada pelo código anterior à #306 (template de aberta). */
async function makeOpenTemplateProjection(request: CreatedRequest): Promise<void> {
  const template = buildOpenRequestTemplate({
    category: DEMAND.category,
    createdAt: request.created_at,
  });

  await testDb("request_public_projections").where({ request_id: request.request_id }).update({
    public_title: template.title,
    public_summary: template.summary,
    redaction_version: template.redactionVersion,
    updated_at: testDb.fn.now(),
  });
}

beforeEach(async () => {
  await resetTestDb();
});

afterAll(async () => {
  await closeTestDb();
});

describe("DB — republicação das projeções antigas (#309)", () => {
  it("converte aberta antiga em v1-open-template para v1-open-regex", async () => {
    const request = await createOpenRequest();
    await makeOpenTemplateProjection(request);

    const before = await projectionOf(request.request_id);
    expect(before.redaction_version).toBe("v1-open-template");

    const report = await republishPublishedProjections();
    const after = await projectionOf(request.request_id);

    expect(JSON.stringify(report)).not.toContain(DEMAND.title);
    expect(report).toMatchObject({
      dryRun: false,
      scanned: 1,
      publishedText: 1,
      template: 0,
      suppressed: 0,
      changed: 1,
      written: 1,
      byRedactionVersion: { "v1-open-regex": 1 },
      bySuppressionReason: {},
    });
    expect(after).toMatchObject({
      publication_status: "published",
      redaction_version: "v1-open-regex",
      public_title: DEMAND.title,
      public_summary: `${DEMAND.description}\n\n${DEMAND.problem}`,
      public_status: "Em andamento",
    });
    expect(after.public_title).not.toBe(before.public_title);
  });

  it("mantém PII no template e não reescreve a linha", async () => {
    const request = await createOpenRequest({
      demand: { description: "Contato do fornecedor: pessoa.teste@example.com." },
    });

    const before = await projectionOf(request.request_id);
    expect(before.redaction_version).toBe("v1-open-template");

    const report = await republishPublishedProjections();
    const after = await projectionOf(request.request_id);

    expect(report).toMatchObject({
      scanned: 1,
      publishedText: 0,
      template: 1,
      changed: 0,
      written: 0,
    });
    expect(after).toMatchObject({
      redaction_version: "v1-open-template",
      public_title: before.public_title,
      public_summary: before.public_summary,
      version: before.version,
    });
  });

  it("não toca em projeção suprimida por restrição", async () => {
    const request = await createOpenRequest({ restricted: true });

    const before = await projectionOf(request.request_id);
    expect(before).toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "restricted_request",
    });

    const report = await republishPublishedProjections();
    const after = await projectionOf(request.request_id);

    expect(report.scanned).toBe(0);
    expect(report.written).toBe(0);
    expect(after).toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "restricted_request",
      version: before.version,
    });
  });

  it("cria a projeção de Solicitação sem linha", async () => {
    const request = await createOpenRequest();
    await testDb("request_public_projections").where({ request_id: request.request_id }).del();

    const report = await republishPublishedProjections();
    const after = await projectionOf(request.request_id);

    expect(report).toMatchObject({ scanned: 1, changed: 1, written: 1, publishedText: 1 });
    expect(after).toMatchObject({
      publication_status: "published",
      redaction_version: "v1-open-regex",
      public_title: DEMAND.title,
      public_summary: `${DEMAND.description}\n\n${DEMAND.problem}`,
    });
  });

  it("dry-run calcula mas não escreve", async () => {
    const request = await createOpenRequest();
    await makeOpenTemplateProjection(request);
    const before = await projectionOf(request.request_id);

    const report = await republishPublishedProjections({ dryRun: true });
    const after = await projectionOf(request.request_id);

    expect(report).toMatchObject({ dryRun: true, scanned: 1, changed: 1, written: 0 });
    expect(after).toMatchObject({
      public_title: before.public_title,
      public_summary: before.public_summary,
      redaction_version: "v1-open-template",
      version: before.version,
    });
  });

  it("é idempotente: a segunda execução não muda conteúdo nem versão", async () => {
    const request = await createOpenRequest();
    await makeOpenTemplateProjection(request);
    await republishPublishedProjections();

    const first = await projectionOf(request.request_id);
    const report = await republishPublishedProjections();
    const second = await projectionOf(request.request_id);

    expect(report).toMatchObject({ scanned: 1, changed: 0, written: 0 });
    expect(second).toMatchObject({
      public_title: first.public_title,
      public_summary: first.public_summary,
      redaction_version: "v1-open-regex",
      version: first.version,
    });
    expect(second.updated_at).toEqual(first.updated_at);
  });
});
