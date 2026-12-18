import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb } from "../helpers/testDb.ts";
import { captureValidityWitness } from "../../src/modules/sla/slaCurrentResult.repository.ts";
import { getNextVersionNumber, insertVersion } from "../../src/modules/sla/sla.repository.ts";

let requester: string;
let categoria: number;
let base: number;
const A = 993001;
const B = 993002;
const C = 993003;
const D = 993004;
const E = 993005;

beforeAll(async () => {
  await resetTestDb();
  base = Date.now();
  // O reset dos testes trunca a auditoria de bootstrap; repõe-se o evento já
  // existente na autoridade real para que a linha do tempo tenha origem.
  const inicial = await testDb("sla_policy_versions")
    .where({ state: "active" })
    .first("policy_version_id");
  if (!inicial) throw new Error("Política ativa ausente");
  await testDb("audit_history").insert({
    entity_type: "sla_policy",
    entity_id: String(inicial.policy_version_id),
    action_type: "sla_policy.activate",
    user_id: null,
    occurred_at: new Date(base - 100),
    new_value: JSON.stringify({
      versionId: Number(inicial.policy_version_id),
      effectiveFrom: new Date(base - 100).toISOString().slice(0, 10),
      cutoverAt: new Date(base - 100).toISOString(),
      state: "active",
    }),
  });
  const [r] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Testemunho",
      corporate_email: "testemunho@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  const c = await testDb("categories").first("category_id");
  if (!r || !c) throw new Error("Referência ausente");
  requester = r.requester_id;
  categoria = c.category_id;
  for (const [id, protocolo, criadaEm, prioridade] of [
    [A, "TEST-WIT-A", base, 1],
    [B, "TEST-WIT-B", base + 1, 1],
    [E, "TEST-WIT-E", 0, 1],
  ] as const)
    await solicitar(id, protocolo, criadaEm, prioridade);
});

afterAll(async () => {
  await closeTestDb();
});

async function solicitar(
  requestId: number,
  protocolo: string,
  criadaEm: number,
  prioridade: number | null,
) {
  await testDb("requests").insert({
    request_id: requestId,
    protocol: protocolo,
    requester_id: requester,
    category_id: categoria,
    status_id: 1,
    priority_id: prioridade,
    title: "Testemunho",
    request_type: "Automação",
    process_name: "Processo",
    need_description: "N",
    problem_opportunity: "P",
    expected_result: "R",
    justification: "J",
    process_description: "D",
    process_steps: "S",
    systems_used: "S",
    execution_frequency: "Diário",
    approximate_volume: "1",
    people_involved: 1,
    average_duration: "1h",
    estimated_monthly_effort: 1,
    has_manual_controls: false,
    main_risks: "R",
    client_impact: "I",
    operational_impact: "Médio",
    desired_deadline: "2099-12-31",
    perceived_criticality: "Alta",
    created_by: "teste@example.invalid",
    created_at: new Date(criadaEm),
    updated_at: new Date(criadaEm),
  });
}

async function ativar(versao: number, instante: number, effectiveFrom: string) {
  await testDb("sla_policy_versions").where({ state: "active" }).update({ state: "superseded" });
  await testDb("sla_policy_versions")
    .where({ policy_version_id: versao })
    .update({
      state: "active",
      activated_by: "teste",
      activated_at: new Date(instante),
      cutover_at: new Date(instante),
      effective_from: effectiveFrom,
    });
  await testDb("audit_history").insert({
    entity_type: "sla_policy",
    entity_id: String(versao),
    action_type: "sla_policy.activate",
    user_id: null,
    occurred_at: new Date(instante),
    new_value: JSON.stringify({
      versionId: versao,
      effectiveFrom,
      cutoverAt: new Date(instante).toISOString(),
      state: "active",
    }),
  });
}

it("não invalida vínculos por ativações posteriores e ainda detecta mudanças relevantes", async () => {
  const a1 = await captureValidityWitness(testDb, A);
  const b1 = await captureValidityWitness(testDb, B);
  const e1 = await captureValidityWitness(testDb, E);

  const nova = await testDb.transaction(async (trx) =>
    insertVersion(trx, {
      versionNumber: await getNextVersionNumber(trx),
      justification: "teste proporcional",
      createdBy: "teste",
    }),
  );
  const agora1 = base + 100;
  await ativar(Number(nova.policy_version_id), agora1, new Date(agora1).toISOString().slice(0, 10));

  // A e B foram criadas antes da ativação: o intervalo aplicável continua o mesmo.
  expect(await captureValidityWitness(testDb, A)).toEqual(a1);
  expect(await captureValidityWitness(testDb, B)).toEqual(b1);
  // E não tem vínculo determinável: qualquer ativação pode resolver a ausência.
  expect(await captureValidityWitness(testDb, E)).not.toEqual(e1);

  // C nasce depois da ativação; outra ativação posterior não muda seu vínculo.
  await solicitar(C, "TEST-WIT-C", agora1 + 100, 1);
  const c1 = await captureValidityWitness(testDb, C);
  await ativar(
    Number(nova.policy_version_id),
    agora1 + 200,
    new Date(agora1 + 200).toISOString().slice(0, 10),
  );
  expect(await captureValidityWitness(testDb, C)).toEqual(c1);

  // Dependência compartilhada continua detectável.
  await solicitar(D, "TEST-WIT-D", agora1 + 300, 1);
  const d1 = await captureValidityWitness(testDb, D);
  await testDb("priorities").where({ priority_id: 1 }).update({ level: "Nível alterado" });
  expect(await captureValidityWitness(testDb, D)).not.toEqual(d1);

  // Fato individual continua detectável.
  await testDb("requests").where({ request_id: A }).update({ updated_at: new Date() });
  expect(await captureValidityWitness(testDb, A)).not.toEqual(a1);
});
