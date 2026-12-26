import { afterAll, beforeAll, expect, it } from "vitest";
import { closeTestDb, resetTestDb, testDb, updateRequestStatusForTest } from "../helpers/testDb.ts";
import {
  captureValidityWitness,
  saveCurrentResult,
} from "../../src/modules/sla/slaCurrentResult.repository.ts";
import {
  demandCurrentUpdate,
  recordCurrentOutcome,
} from "../../src/modules/sla/slaCurrentProgress.repository.ts";
import { applyStatusTransition } from "../../src/modules/requests/statusTransition.ts";
import { clearReopenedRequestProjections } from "../../src/modules/requests/requests.repository.ts";
import { recordAudit } from "../../src/shared/audit/auditLogger.ts";
import { STATUS_IDS } from "../../src/shared/types/status.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";
import { lookupCurrentResult } from "../../src/modules/sla/slaCurrentResult.repository.ts";

let requester: string;
let categoria: number;
let sequencia = 0;

beforeAll(async () => {
  await resetTestDb();
  const [r] = await testDb("requesters")
    .insert({
      full_name: "Solicitante Concorrência",
      corporate_email: "concorrencia@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  const c = await testDb("categories").first("category_id");
  if (!r || !c) throw new Error("Referência ausente");
  requester = r.requester_id;
  categoria = c.category_id;
});

afterAll(async () => {
  await closeTestDb();
});

async function solicitar(protocolo: string, requestId: number) {
  await testDb("requests").insert({
    request_id: requestId,
    protocol: protocolo,
    requester_id: requester,
    category_id: categoria,
    status_id: 1,
    priority_id: 1,
    title: "Concorrência",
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
    created_at: new Date(Date.now() - 1000),
  });
  return requestId;
}

async function reabrirSolicitacao(requestId: number) {
  const req = await testDb("requests")
    .where({ request_id: requestId })
    .first("request_id", "protocol", "meeting_scheduled_for", "meeting_link", "closure_ref");
  if (!req?.closure_ref) throw new Error("Encerramento ausente");
  await testDb.transaction(async (trx) => {
    await applyStatusTransition(trx, {
      requestId: String(requestId),
      target: {
        status_id: STATUS_IDS.requestSent,
        name: "Solicitação enviada",
        isPublic: true,
        isTerminal: false,
      },
      updatedBy: "teste",
      expectedStatusId: STATUS_IDS.completed,
      lastTechnicalMessage: "Solicitação reaberta pelo titular.",
    });
    await clearReopenedRequestProjections(trx, req);
    await recordAudit(trx, {
      entityType: "request",
      entityId: req.protocol,
      actionType: "request.reopen",
      userId: null,
      previousValue: "Concluído",
      newValue: "Solicitação enviada",
      changeOrigin: "system",
    });
  });
}

it("confirmação tardia de auditoria altera o testemunho", async () => {
  const protocolo = "CONC-AUD-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992001);
  const antes = await captureValidityWitness(testDb, requestId);

  let liberar!: () => void;
  const espera = new Promise<void>((resolve) => {
    liberar = resolve;
  });
  let inseriu!: () => void;
  const inserido = new Promise<void>((resolve) => {
    inseriu = resolve;
  });
  const tardia = testDb.transaction(async (trx) => {
    await trx("audit_history").insert({
      entity_type: "request",
      entity_id: protocolo,
      action_type: "request.update",
      user_id: null,
      occurred_at: new Date(),
    });
    inseriu();
    await espera;
  });
  await inserido;
  await testDb("audit_history").insert({
    entity_type: "request",
    entity_id: protocolo,
    action_type: "request.update",
    user_id: null,
    occurred_at: new Date(),
  });
  const durante = await captureValidityWitness(testDb, requestId);
  liberar();
  await tardia;
  const depois = await captureValidityWitness(testDb, requestId);

  expect((durante.audit as { count: number }).count).toBe(1);
  expect((depois.audit as { count: number }).count).toBe(2);
  expect(depois).not.toEqual(durante);
  expect(depois).not.toEqual(antes);
});

it("alteração que não muda os máximos de pausa ainda altera o testemunho", async () => {
  const protocolo = "CONC-PAUSA-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992002);
  const p1 = crypto.randomUUID();
  const p2 = crypto.randomUUID();
  await testDb("sla_pauses").insert([
    {
      pause_id: p1,
      request_id: requestId,
      reason: "requester",
      justification: "1",
      dependency_description: "d",
      started_at: new Date(1),
      ended_at: new Date(10),
      created_at: new Date(1),
    },
    {
      pause_id: p2,
      request_id: requestId,
      reason: "requester",
      justification: "2",
      dependency_description: "d",
      started_at: new Date(2),
      ended_at: new Date(20),
      created_at: new Date(2),
    },
  ]);
  const antes = await captureValidityWitness(testDb, requestId);
  await testDb("sla_pauses")
    .where({ pause_id: p1 })
    .update({ ended_at: new Date(15) });
  const depois = await captureValidityWitness(testDb, requestId);
  expect(depois).not.toEqual(antes);
});

it("demanda no mesmo timestamp é distinguida pela geração", async () => {
  const protocolo = "CONC-DEM-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992003);
  const agora = Date.now();
  await demandCurrentUpdate(testDb, { now: agora, requestIds: [requestId] });
  const g1 = String(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: requestId })
        .first("demand_generation")
    )?.demand_generation,
  );
  await demandCurrentUpdate(testDb, { now: agora, requestIds: [requestId] });
  const linha = await testDb("sla_current_producer_progress")
    .where({ request_id: requestId })
    .first("demand_generation", "requested_at");
  const g2 = String(linha.demand_generation);
  expect(g2).not.toBe(g1);

  await recordCurrentOutcome(testDb, {
    requestId,
    now: agora,
    outcome: "reused",
    verificationIntervalMs: 1000,
    failureBaseMs: 1000,
    failureMaxMs: 1000,
    demandGeneration: g1,
  });
  expect(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: requestId })
        .first("requested_at")
    )?.requested_at,
  ).not.toBeNull();

  await recordCurrentOutcome(testDb, {
    requestId,
    now: agora,
    outcome: "reused",
    verificationIntervalMs: 1000,
    failureBaseMs: 1000,
    failureMaxMs: 1000,
    demandGeneration: g2,
  });
  expect(
    (
      await testDb("sla_current_producer_progress")
        .where({ request_id: requestId })
        .first("requested_at")
    )?.requested_at,
  ).toBeNull();
});

it("gravação com testemunho anterior à suspensão é rejeitada", async () => {
  const protocolo = "CONC-SAVE-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992004);
  const witness = await captureValidityWitness(testDb, requestId);
  await testDb("sla_pauses").insert({
    pause_id: crypto.randomUUID(),
    request_id: requestId,
    reason: "requester",
    justification: "concorrente",
    dependency_description: "d",
    started_at: new Date(Date.now() - 100),
    ended_at: null,
    created_at: new Date(Date.now() - 100),
  });
  const salvo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-conc",
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: Date.now(),
    evaluatedAt: Date.now(),
    validUntil: Date.now() + 60_000,
    witness,
  });
  expect(salvo).toMatchObject({ ok: false, motivo: "stale-witness", requiresUpdate: true });
});

it("execução que deixou de ser aplicável não é gravada", async () => {
  const protocolo = "CONC-EXEC-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992005);
  const witness = await captureValidityWitness(testDb, requestId);
  await testDb("requests")
    .where({ request_id: requestId })
    .update({ reopen_ref: crypto.randomUUID(), last_reopened_at: new Date() });
  const salvo = await saveCurrentResult(testDb, {
    requestId,
    executionRef: "exec-antes-da-reabertura",
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: Date.now(),
    evaluatedAt: Date.now(),
    validUntil: Date.now() + 60_000,
    witness,
  });
  expect(salvo).toMatchObject({ ok: false, motivo: "stale-witness", requiresUpdate: true });
});

it("mantém um único resultado por solicitação (cardinalidade), inclusive ao atualizar/substituir execução", async () => {
  const protocolo = "CONC-UNI-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992006);
  const witness = await captureValidityWitness(testDb, requestId);
  const agora = Date.now();
  const comum = {
    requestId,
    knowledgeState: "determinado" as const,
    publicavel: true,
    classification: "em-curso",
    evaluatedAt: agora,
    validUntil: agora + 60_000,
    witness,
  };

  expect(
    (await saveCurrentResult(testDb, { ...comum, executionRef: "exec-1", corte: agora })).ok,
  ).toBe(true);
  // Atualização sucessiva da mesma execução: uma única linha.
  expect(
    (await saveCurrentResult(testDb, { ...comum, executionRef: "exec-1", corte: agora + 1 })).ok,
  ).toBe(true);
  let linhas = await testDb("sla_current_results").where({ request_id: requestId });
  expect(linhas).toHaveLength(1);
  expect(linhas[0]?.execution_ref).toBe("exec-1");

  // Outra execução com testemunho ainda válido substitui a linha (cardinalidade por solicitação).
  // Aplicabilidade por reabertura é certificada em teste próprio com transição real.
  expect(
    (
      await saveCurrentResult(testDb, {
        ...comum,
        executionRef: "exec-2",
        cycleRef: "ciclo-2",
        corte: agora + 2,
        classification: "violado",
      })
    ).ok,
  ).toBe(true);
  linhas = await testDb("sla_current_results").where({ request_id: requestId });
  expect(linhas).toHaveLength(1);
  expect(linhas[0]?.execution_ref).toBe("exec-2");
  expect(linhas[0]?.cycle_ref).toBe("ciclo-2");
  expect(linhas[0]?.classification).toBe("violado");
});

it("não permite avaliação anterior sobrescrever resultado posterior (inclusive entre execuções)", async () => {
  const protocolo = "CONC-ANT-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992007);
  const witness = await captureValidityWitness(testDb, requestId);
  const agora = Date.now();
  const base = {
    requestId,
    knowledgeState: "determinado" as const,
    publicavel: true,
    classification: "em-curso",
    evaluatedAt: agora,
    validUntil: agora + 60_000,
    witness,
  };
  expect(
    (await saveCurrentResult(testDb, { ...base, executionRef: "exec-nova", corte: agora + 10 })).ok,
  ).toBe(true);
  const antigo = await saveCurrentResult(testDb, {
    ...base,
    executionRef: "exec-antiga",
    corte: agora + 5,
  });
  expect(antigo).toMatchObject({ ok: false, motivo: "not-newer", requiresUpdate: true });
  const linhas = await testDb("sla_current_results").where({ request_id: requestId });
  expect(linhas).toHaveLength(1);
  expect(linhas[0]?.execution_ref).toBe("exec-nova");
});

it("gravações concorrentes preservam unicidade e atualidade", async () => {
  const protocolo = "CONC-RACE-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992008);
  const witness = await captureValidityWitness(testDb, requestId);
  const agora = Date.now();
  const entradas = [1, 2, 3, 4].map((n) => ({
    requestId,
    executionRef: "exec-" + n,
    knowledgeState: "determinado" as const,
    publicavel: true,
    classification: "em-curso" as const,
    corte: agora + n,
    evaluatedAt: agora + n,
    validUntil: agora + 60_000,
    witness,
  }));
  const resultados = await Promise.all(entradas.map((e) => saveCurrentResult(testDb, e)));
  expect(resultados.some((r) => r.ok)).toBe(true);
  const linhas = await testDb("sla_current_results").where({ request_id: requestId });
  expect(linhas).toHaveLength(1);
  // O vencedor deve corresponder ao maior corte submetido entre entradas válidas.
  const vencedor = Math.max(...entradas.map((e) => e.corte));
  expect(Number(new Date(linhas[0]!.corte as Date).getTime())).toBe(vencedor);
  expect(linhas[0]?.execution_ref).toBe("exec-4");
  expect(linhas[0]?.cycle_ref).toBeNull();
});

it("reabertura real invalida resultado anterior e só aceita gravação da execução aplicável com testemunho atual", async () => {
  const protocolo = "CONC-REAB-" + ++sequencia;
  const requestId = await solicitar(protocolo, 992009);
  const agora = Date.now();

  // Execução aplicável inicial derivada pelo mecanismo real (EXE-001).
  const reqAntes = await testDb("requests")
    .where({ request_id: requestId })
    .first("request_id", "protocol", "created_at", "reopen_ref", "last_reopened_at");
  const idAntes = derivarIdentidadeDeExecucao({
    solicitacao: String(reqAntes.request_id),
    corte: { asOf: agora, origem: "teste", revisao: "1", precisao: "ms", fusoDeclarado: "UTC" },
    acontecimentos: [
      {
        identidade: `req:${reqAntes.request_id}:created`,
        tipo: "criacao",
        instante: new Date(reqAntes.created_at as Date).getTime(),
        referencia: {
          asOf: new Date(reqAntes.created_at as Date).getTime(),
          origem: "requests",
          revisao: String(reqAntes.request_id),
          precisao: "ms",
          fusoDeclarado: "UTC",
        },
      },
    ],
    coberturaDeAcontecimentos: "comprovada",
  });
  if (!idAntes.ok || idAntes.valor.conhecimento !== "determinado")
    throw new Error("identidade inicial não determinada");
  const execAntes = idAntes.valor.execucoes[0]!.execucao;

  const witnessAntes = await captureValidityWitness(testDb, requestId);
  const salvoAntes = await saveCurrentResult(testDb, {
    requestId,
    executionRef: execAntes,
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: agora,
    evaluatedAt: agora,
    validUntil: agora + 60_000,
    witness: witnessAntes,
  });
  expect(salvoAntes.ok).toBe(true);

  // Transição real de reabertura (encerra e reabre com reopen_ref/last_reopened_at reais).
  await updateRequestStatusForTest(protocolo, STATUS_IDS.completed);
  const encerramento = await testDb("audit_history")
    .where({ entity_type: "request", entity_id: protocolo, action_type: "request.status_change" })
    .first("audit_id", "occurred_at");
  await reabrirSolicitacao(requestId);
  const reqDepois = await testDb("requests")
    .where({ request_id: requestId })
    .first("request_id", "protocol", "created_at", "reopen_ref", "last_reopened_at");
  expect(reqDepois.reopen_ref).toBeTruthy();
  const instanteReabertura = new Date(reqDepois.last_reopened_at as Date).getTime();
  // Corte efetivamente posterior/igual ao acontecimento real de reabertura e ao corte anterior.
  const cortePos = Math.max(instanteReabertura, agora + 1);

  // Invalidação do resultado anterior (testemunho diverge após reabertura real).
  const lookupApos = await lookupCurrentResult(testDb, {
    requestId,
    executionRef: execAntes,
    now: cortePos,
  });
  expect(lookupApos).toMatchObject({ condition: "invalid" });
  if (lookupApos.condition === "invalid") expect(lookupApos.changed).toContain("request");

  // Rejeição de gravação com testemunho anterior à reabertura.
  const stale = await saveCurrentResult(testDb, {
    requestId,
    executionRef: execAntes,
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: cortePos,
    evaluatedAt: cortePos,
    validUntil: cortePos + 60_000,
    witness: witnessAntes,
  });
  expect(stale).toMatchObject({ ok: false, motivo: "stale-witness", requiresUpdate: true });

  // Nova execução aplicável derivada pelo mecanismo real após reabertura.
  const fim = `audit:${encerramento.audit_id}`;
  const reabertura = `req:${reqDepois.request_id}:reopened:${reqDepois.reopen_ref}`;
  const idDepois = derivarIdentidadeDeExecucao({
    precedenciasQualificadas: [[fim, reabertura]],
    solicitacao: String(reqDepois.request_id),
    corte: { asOf: cortePos, origem: "teste", revisao: "2", precisao: "ms", fusoDeclarado: "UTC" },
    acontecimentos: [
      {
        identidade: `req:${reqDepois.request_id}:created`,
        tipo: "criacao",
        instante: new Date(reqDepois.created_at as Date).getTime(),
        referencia: {
          asOf: new Date(reqDepois.created_at as Date).getTime(),
          origem: "requests",
          revisao: String(reqDepois.request_id),
          precisao: "ms",
          fusoDeclarado: "UTC",
        },
      },
      {
        identidade: fim,
        tipo: "encerramento",
        instante: new Date(encerramento.occurred_at).getTime(),
        referencia: {
          asOf: cortePos,
          origem: "audit_history",
          revisao: String(encerramento.audit_id),
          precisao: "ms",
          fusoDeclarado: "UTC",
        },
      },
      {
        identidade: reabertura,
        tipo: "reabertura",
        motivo: "audit_history",
        referenciaDeReabertura: reqDepois.reopen_ref,
        instante: instanteReabertura,
        referencia: {
          asOf: instanteReabertura,
          origem: "requests",
          revisao: String(reqDepois.reopen_ref),
          precisao: "ms",
          fusoDeclarado: "UTC",
        },
      },
    ],
    coberturaDeAcontecimentos: "comprovada",
  });
  if (!idDepois.ok || idDepois.valor.conhecimento !== "determinado")
    throw new Error("identidade pós-reabertura não determinada");
  const execDepois = idDepois.valor.execucoes.at(-1)!.execucao;
  expect(execDepois).not.toBe(execAntes);

  // Produção/substituição pelo resultado da nova execução aplicável.
  const witnessDepois = await captureValidityWitness(testDb, requestId);
  const salvoDepois = await saveCurrentResult(testDb, {
    requestId,
    executionRef: execDepois,
    knowledgeState: "determinado",
    publicavel: true,
    classification: "em-curso",
    corte: cortePos,
    evaluatedAt: cortePos,
    validUntil: cortePos + 60_000,
    witness: witnessDepois,
  });
  expect(salvoDepois.ok).toBe(true);
  const linhas = await testDb("sla_current_results").where({ request_id: requestId });
  expect(linhas).toHaveLength(1);
  expect(linhas[0]?.execution_ref).toBe(execDepois);

  // Execução anterior não é encontrada/publicável; apenas a execução atual persiste.
  expect(
    await lookupCurrentResult(testDb, { requestId, executionRef: execAntes, now: cortePos }),
  ).toEqual({ condition: "missing" });
  expect(
    await lookupCurrentResult(testDb, { requestId, executionRef: execDepois, now: cortePos }),
  ).toMatchObject({ condition: "valid-determined" });
});
