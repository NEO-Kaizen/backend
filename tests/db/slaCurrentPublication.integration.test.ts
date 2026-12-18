import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, insertUser, resetTestDb, testDb } from "../helpers/testDb.ts";
import {
  captureValidityWitness,
  saveCurrentResult,
} from "../../src/modules/sla/slaCurrentResult.repository.ts";
import { abrirPublicacao, visaoRf01 } from "../../src/modules/sla/slaPublication.ts";
import type { Item } from "../../src/modules/sla/slaEvaluationStrategies.ts";

const protocolo = "CORRENTE-PUB-0001";
const execucao = "exec-pub-1";
let requestId: number;
let usuario: number;
let politica: number;
const agora = Date.now();

beforeAll(async () => {
  await resetTestDb();
  const [requester] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Publicação",
      corporate_email: "publicacao@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  const categoria = await testDb("categories").first("category_id");
  const versao = await testDb("sla_policy_versions")
    .where({ state: "active" })
    .first("policy_version_id");
  if (!requester || !categoria || !versao) throw new Error("Referência de teste ausente");
  politica = Number(versao.policy_version_id);
  const [request] = await testDb("requests")
    .insert({
      request_id: 991002,
      protocol: protocolo,
      requester_id: requester.requester_id,
      category_id: categoria.category_id,
      status_id: 1,
      priority_id: 1,
      title: "Publicação corrente",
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
      created_at: new Date(agora - 1000),
    })
    .returning("request_id");
  if (!request) throw new Error("Solicitação não criada");
  requestId = Number(request.request_id);
  usuario = Number(
    (await insertUser({ email: "publicacao@neo.com", profileName: "Visualizador" })).user_id,
  );
});

afterAll(async () => {
  await testDb("requests").where({ request_id: requestId }).del();
  await closeTestDb();
});

function item(): Item {
  return {
    requestId,
    solicitacao: protocolo,
    ciclo: "ciclo-pub",
    execucao,
    prioridade: 1,
    politica,
    tecnologia: "T",
    revisaoDasEvidencias: "R",
    calendario: "C",
    validoAte: agora + 60_000,
    impactoGlobal: false,
    eventos: [],
    selecao: { agora, horizonteEmMs: 3_600_000, expediente: [] },
    acionamento: {
      agora,
      corte: agora,
      janelaDeConsolidacaoEmMs: 0,
      limiteDeEsperaEmMs: 1000,
    },
    candidato: {
      solicitacao: protocolo,
      elegibilidade: "elegivel",
      evidencia: "suficiente",
      condicoesAtuais: ["aberta"],
    },
  };
}

const estrategias = {
  antecedenciaEmMs: 0,
  prioridades: { atual: 30, seguinte: 20, externa: 10 },
  reconciliar: true,
  recursos: "normal" as const,
};

it("publica somente o resultado corrente válido e retira o inválido", async () => {
  const witness = await captureValidityWitness(testDb, requestId);
  const salvo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: execucao,
    cycleRef: "ciclo-pub",
    policyVersionId: politica,
    priorityId: 1,
    classification: "em-curso",
    knowledgeState: "determinado",
    publicavel: true,
    corte: agora - 1000,
    evaluatedAt: agora - 1000,
    validUntil: agora + 60_000,
    witness,
    reasons: [],
    provenance: { fonte: "teste" },
  });
  expect(salvo.ok).toBe(true);

  const publicacao = abrirPublicacao(
    testDb,
    visaoRf01(usuario),
    { agora: () => agora, agendar: () => () => {}, comunicar: async () => {} },
    "correntes",
  );
  const consulta = { agora, corte: agora, inicio: 0, tamanho: 10, estrategias };
  const fonte = async () => [item()];

  const valida = await publicacao.publicar(consulta, fonte);
  expect(valida.linhas).toMatchObject([{ solicitacao: protocolo, classificacao: "em-curso" }]);

  // Uma execução anterior com corte cronologicamente posterior não pode
  // substituir a execução efetivamente aplicável ao item.
  const antiga = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-antiga",
    cycleRef: "ciclo-antigo",
    policyVersionId: politica,
    priorityId: 1,
    classification: "violado",
    knowledgeState: "determinado",
    publicavel: true,
    corte: agora - 500,
    evaluatedAt: agora - 500,
    validUntil: agora + 60_000,
    witness,
    reasons: [],
    provenance: { fonte: "teste" },
  });
  expect(antiga.ok).toBe(true);
  expect((await publicacao.publicar(consulta, fonte)).linhas).toMatchObject([
    { solicitacao: protocolo, classificacao: "em-curso" },
  ]);

  const outraPrioridade = await testDb("priorities")
    .whereNot({ priority_id: 1 })
    .first("priority_id");
  await testDb("requests")
    .where({ request_id: requestId })
    .update({ priority_id: outraPrioridade.priority_id });
  expect((await publicacao.publicar(consulta, fonte)).linhas).toHaveLength(0);

  await testDb("requests").where({ request_id: requestId }).update({ priority_id: 1 });
  await testDb("sla_current_results")
    .where({ request_id: requestId })
    .update({ valid_until: new Date(agora - 1) });
  expect((await publicacao.publicar(consulta, fonte)).linhas).toHaveLength(0);

  publicacao.fechar();
});
