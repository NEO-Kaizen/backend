import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestUploads,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
import { makeRequestPayload } from "../helpers/factories.ts";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import {
  rebuildDuplicateIndex,
  resetDuplicateIndex,
  searchDuplicateIndex,
} from "../../src/modules/duplicates/indexLifecycle.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";
import type { CreateRequestResponse } from "../../src/modules/DTOs/requests/RequestResponse.dto.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

const RARE_TERM = "xilofonecanario213";
const PII_EMAIL = "canario.pii@example.com";
const PII_CPF = "123.456.789-00";
const PII_PHONE = "+55 11 91234-5678";

interface LogCapture {
  logs: string[];
  restore: () => void;
}

/**
 * Captura console.* e também stdout/stderr, cobrindo transportes de log que não
 * passam pelo console. O restore é registrado no afterEach para valer mesmo se
 * uma asserção falhar.
 */
function captureLogOutput(): LogCapture {
  const logs: string[] = [];
  const consoleMethods = ["log", "warn", "error", "info", "debug"] as const;
  const consoleSpies = consoleMethods.map((method) =>
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
      logs.push(args.map((value) => String(value)).join(" "));
    }),
  );
  const streamSpies = [process.stdout, process.stderr].map((stream) =>
    vi.spyOn(stream, "write").mockImplementation((chunk: unknown) => {
      logs.push(String(chunk));
      return true;
    }),
  );

  return {
    logs,
    restore: () => {
      for (const spy of [...consoleSpies, ...streamSpies]) {
        spy.mockRestore();
      }
    },
  };
}

function expectNoSensitiveLog(capture: LogCapture): void {
  const allLogs = capture.logs.join("\n");
  expect(allLogs).not.toContain(RARE_TERM);
  expect(allLogs).not.toContain(PII_EMAIL);
  expect(allLogs).not.toContain(PII_CPF);
  expect(allLogs).not.toContain(PII_PHONE);
}

let server: TestServer;
let logCapture: LogCapture | undefined;

beforeAll(async () => {
  server = await startTestServer();
});

afterEach(() => {
  logCapture?.restore();
  logCapture = undefined;
});

beforeEach(async () => {
  await resetTestDb();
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

describe("DB — canário de RN04: Acompanhamento (issue #213)", () => {
  it("GET /requests/:protocol/duplicates não vaza a restrita no DTO nem no log", async () => {
    const capture = captureLogOutput();
    logCapture = capture;

    const payload = makeRequestPayload();
    payload.demand.title = `Canário ${RARE_TERM}`;
    payload.demand.description = `Descrição interna com ${RARE_TERM} e ${PII_CPF}.`;
    payload.complementary = {
      ...payload.complementary,
      handlesRestrictedInfo: `Contém dados sensíveis: ${PII_EMAIL}, ${PII_CPF}.`,
    };

    const restricted = await createRequest(payload);
    const neighbor = await createRequest(makeRequestPayload());

    const request = await testDb("requests").where({ protocol: restricted.protocol }).first();
    const projection = await testDb("request_public_projections")
      .where({ request_id: request.request_id })
      .first();
    expect(projection).toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "restricted_request",
    });

    await rebuildDuplicateIndex();

    const identity = JSON.stringify({
      name: payload.requester.fullName,
      email: payload.requester.corporateEmail,
    });
    const client = new TestClient(server.baseUrl);
    const response = await client.get(`/requests/${neighbor.protocol}/duplicates`, {
      "x-requester-identity": identity,
    });
    expect(response.status).toBe(200);

    const bodyText = JSON.stringify(response.body);
    expect(bodyText).not.toContain(RARE_TERM);
    expect(bodyText).not.toContain(PII_EMAIL);
    expect(bodyText).not.toContain(PII_CPF);
    expect(bodyText).not.toContain(PII_PHONE);
    expect(bodyText).not.toContain(restricted.protocol);

    const body = response.body as { items: Record<string, unknown>[] };
    for (const item of body.items) {
      expect(Object.keys(item).sort()).toEqual([
        "category",
        "period",
        "publicId",
        "status",
        "summary",
        "title",
      ]);
    }

    expectNoSensitiveLog(capture);
  });
});
describe("DB — canário de RN04 da aberta com PII (issue #277)", () => {
  it("projeção cai para v1-open-template e o termo/PII não entram no índice, DTO ou log", async () => {
    const capture = captureLogOutput();
    logCapture = capture;

    const payload = makeRequestPayload();
    payload.demand.title = `Canário ${RARE_TERM} com CPF ${PII_CPF}`;
    payload.demand.description = `Descrição interna com ${RARE_TERM} e ${PII_EMAIL}.`;
    payload.demand.problem = `Problema interno com ${PII_PHONE}.`;

    const created = await createRequest(payload);
    const request = await testDb("requests").where({ protocol: created.protocol }).first();
    const projection = await testDb("request_public_projections")
      .where({ request_id: request.request_id })
      .first();

    expect(projection).toMatchObject({
      publication_status: "published",
      redaction_version: "v1-open-template",
      public_title: "Solicitação de Automação em andamento",
    });
    const projectionJson = JSON.stringify(projection);
    expect(projectionJson).not.toContain(RARE_TERM);
    expect(projectionJson).not.toContain(PII_CPF);
    expect(projectionJson).not.toContain(PII_EMAIL);
    expect(projectionJson).not.toContain(PII_PHONE);

    await rebuildDuplicateIndex();

    expect(searchDuplicateIndex(RARE_TERM, 20)).toEqual([]);
    expect(JSON.stringify(searchDuplicateIndex("Solicitação de Automação", 20))).not.toContain(
      RARE_TERM,
    );

    const client = new TestClient(server.baseUrl);
    const checkResponse = await client.post("/requests/duplicates/check", {
      demand: {
        title: RARE_TERM,
        requestType: payload.demand.requestType,
        category: payload.demand.category,
        processName: RARE_TERM,
        description: `Descrição com ${PII_EMAIL} e ${PII_CPF}.`,
        problem: `Problema com ${PII_PHONE}.`,
        expectedResult: RARE_TERM,
        justification: RARE_TERM,
      },
    });

    expect(checkResponse.status).toBe(200);
    expect(checkResponse.body).toEqual({ confidence: "none", items: [] });
    const bodyText = JSON.stringify(checkResponse.body);
    expect(bodyText).not.toContain(RARE_TERM);
    expect(bodyText).not.toContain(PII_CPF);
    expect(bodyText).not.toContain(PII_EMAIL);
    expect(bodyText).not.toContain(PII_PHONE);

    expectNoSensitiveLog(capture);
  });
});

describe("DB — canário de RN04 (issue #213)", () => {
  it("POST /requests/duplicates/check não vaza termo raro, PII ou chaves proibidas no DTO, índice ou log", async () => {
    const capture = captureLogOutput();
    logCapture = capture;

    const payload = makeRequestPayload();
    payload.demand.title = `Canário ${RARE_TERM}`;
    payload.demand.description = `Descrição interna com ${RARE_TERM} e ${PII_CPF}.`;
    payload.demand.problem = `Problema interno com ${PII_EMAIL}.`;
    payload.demand.expectedResult = `Resultado com ${PII_PHONE}.`;
    payload.demand.justification = `Justificativa interna ${RARE_TERM}.`;
    payload.complementary = {
      ...payload.complementary,
      handlesRestrictedInfo: `Contém dados sensíveis: ${PII_EMAIL}, ${PII_CPF}, ${PII_PHONE}.`,
    };

    const restricted = await createRequest(payload);

    // A projeção da restrita deve estar suprimida.
    const request = await testDb("requests").where({ protocol: restricted.protocol }).first();
    const projection = await testDb("request_public_projections")
      .where({ request_id: request.request_id })
      .first();
    expect(projection).toMatchObject({
      publication_status: "suppressed",
      suppression_reason: "restricted_request",
    });

    await rebuildDuplicateIndex();

    // Busca direta no índice com o termo raro e com a PII não pode retornar
    // a projeção restrita nem mencionar o termo/PII.
    const directHits = searchDuplicateIndex(RARE_TERM, 20);
    const serializedHits = JSON.stringify(directHits);
    expect(serializedHits).not.toContain(restricted.protocol);
    expect(serializedHits).not.toContain(RARE_TERM);
    expect(serializedHits).not.toContain(PII_EMAIL);
    expect(serializedHits).not.toContain(PII_CPF);
    expect(serializedHits).not.toContain(PII_PHONE);

    // Busca por PII deve degradar em vazio ou não mencionar a PII.
    const piiHits = searchDuplicateIndex(PII_EMAIL, 20);
    expect(JSON.stringify(piiHits)).not.toContain(PII_EMAIL);

    // POST /requests/duplicates/check com a demanda contendo o termo raro.
    const client = new TestClient(server.baseUrl);
    const checkResponse = await client.post("/requests/duplicates/check", {
      demand: {
        title: RARE_TERM,
        requestType: payload.demand.requestType,
        category: payload.demand.category,
        processName: RARE_TERM,
        description: `Descrição com ${PII_EMAIL} e ${PII_CPF}.`,
        problem: `Problema com ${PII_PHONE}.`,
        expectedResult: RARE_TERM,
        justification: RARE_TERM,
      },
    });
    expect(checkResponse.status).toBe(200);
    expect(checkResponse.body).toEqual({ confidence: "none", items: [] });

    const checkBodyText = JSON.stringify(checkResponse.body);
    expect(checkBodyText).not.toContain(restricted.protocol);
    expect(checkBodyText).not.toContain(RARE_TERM);
    expect(checkBodyText).not.toContain(PII_EMAIL);
    expect(checkBodyText).not.toContain(PII_CPF);
    expect(checkBodyText).not.toContain(PII_PHONE);
    for (const key of [
      "protocol",
      "requestId",
      "request_id",
      "id",
      "description",
      "problem",
      "expectedResult",
      "expected_result",
      "justification",
      "handlesRestrictedInfo",
      "handles_restricted_info",
      "requesterName",
      "requester_name",
      "requesterEmail",
      "requester_email",
      "requesterUserId",
      "requester_user_id",
    ]) {
      expect(checkBodyText).not.toContain(`"${key}"`);
    }

    // Logs capturados não podem conter o termo raro nem a PII.
    expectNoSensitiveLog(capture);
  });
});
