import { expect } from "vitest";
import { makeRequestPayload } from "./factories.ts";
import { TestClient } from "./http.ts";
import { DEFAULT_TEST_PASSWORD, insertProfessional, insertUser, testDb } from "./testDb.ts";
import { registerRequest } from "../../src/modules/requests/requests.service.ts";

/** Faz login com a senha padrão da suíte e devolve o cliente com a sessão. */
async function login(baseUrl: string, email: string): Promise<TestClient> {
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
 * autenticado.
 */
export async function createPrioritizationFixture(baseUrl: string): Promise<PrioritizationFixture> {
  const requester = await insertUser({
    profileName: "solicitante",
    email: "titular@example.invalid",
  });
  const analyst = await insertUser({
    profileName: "analista",
    email: "analista@example.invalid",
  });
  const professionalId = await insertProfessional(analyst.user_id);

  const { protocol } = await registerRequest(makeRequestPayload(), [], requester.user_id);
  await testDb("requests").where({ protocol }).update({ professional_id: professionalId });

  return { protocol, client: await login(baseUrl, analyst.email) };
}
