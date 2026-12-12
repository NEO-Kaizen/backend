import { expect } from "vitest";
import { makeRequestPayload } from "./factories.ts";
import { TestClient } from "./http.ts";
import { DEFAULT_TEST_PASSWORD, insertProfessional, insertUser, testDb } from "./testDb.ts";
import { registerRequest } from "../../src/modules/requests/requests.service.ts";
import type { CreateRequestPayload } from "../../src/modules/DTOs/requests/RequestRequests.dto.ts";

/** Faz login com a senha padrão da suíte e devolve o cliente com a sessão. */
export async function loginAs(baseUrl: string, email: string): Promise<TestClient> {
  const client = new TestClient(baseUrl);
  const response = await client.post("/auth/login", {
    email,
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(response.status).toBe(200);
  return client;
}

export interface PrioritizationFixture {
  protocol: string;
  client: TestClient;
}

/**
 * Solicitação sob Custódia de um analista recém-criado, com o cliente dele já
 * autenticado. `customizePayload` ajusta a demanda padrão antes do registro
 * (ex.: Sinais conhecidos da Sugestão de prioridade).
 */
export async function createPrioritizationFixture(
  baseUrl: string,
  customizePayload?: (payload: CreateRequestPayload) => CreateRequestPayload,
): Promise<PrioritizationFixture> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
  });
  const analyst = await insertUser({
    profileName: "analista",
    email: "analista@example.invalid",
  });
  const professionalId = await insertProfessional(analyst.user_id);

  const payload = customizePayload ? customizePayload(makeRequestPayload()) : makeRequestPayload();
  const { protocol } = await registerRequest(payload, [], requester.user_id);
  await testDb("requests").where({ protocol }).update({ professional_id: professionalId });

  return { protocol, client: await loginAs(baseUrl, analyst.email) };
}
