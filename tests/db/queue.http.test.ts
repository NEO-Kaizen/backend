import { app } from "../../src/app.ts";
import { openQueuePublication } from "../../src/modules/queue/queueMonitoring.repository.ts";
import { registrarAvaliacao } from "../../src/modules/sla/slaEvaluation.service.ts";
import {
  planejarAtualizacao,
  solicitarAtualizacoes,
  type Item,
  type Estrategias,
} from "../../src/modules/sla/slaEvaluationStrategies.ts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanupTestUploads,
  startTestServer,
  TestClient,
  type TestServer,
} from "../helpers/http.ts";
import {
  closeTestDb,
  DEFAULT_TEST_PASSWORD,
  insertUser,
  resetTestDb,
  testDb,
  updateRequestStatusForTest,
} from "../helpers/testDb.ts";

vi.mock("../../src/database/conection.ts", async () => {
  const { testDb } = await import("../helpers/testDb.ts");
  return { default: testDb };
});

let server: TestServer;
let client: TestClient;

/**
 * Instantes nas bordas do dia UTC: 23:00Z de 31/10, 00:00Z e 23:59Z de 01/11
 * e 00:00Z de 02/11. `createdFrom`/`createdTo` são inclusivos em UTC, sem
 * depender do dia comercial `America/Sao_Paulo` do dashboard.
 */
const REQUESTS = [
  {
    protocol: "TESTE-0001",
    createdAt: "2026-10-31T23:00:00Z",
    department: "Desenvolvimento",
    label: "Alfa",
  },
  {
    protocol: "TESTE-0002",
    createdAt: "2026-11-01T00:00:00Z",
    department: "desenvolvimento",
    label: "Beta",
  },
  {
    protocol: "TESTE-0003",
    createdAt: "2026-11-01T23:59:00Z",
    department: "Financeiro",
    label: "Gamma",
  },
  {
    protocol: "TESTE-0004",
    createdAt: "2026-11-02T00:00:00Z",
    department: "Desenvolvimento",
    label: "Delta",
  },
] as const;

async function seedQueue(): Promise<void> {
  const status = await testDb("statuses").where({ name: "Aguardando triagem" }).first("status_id");
  const category = await testDb("categories").first("category_id");

  if (!status || !category) throw new Error("Dados de referência ausentes no banco de teste.");

  for (const [index, item] of REQUESTS.entries()) {
    const [requester] = (await testDb("requesters")
      .insert({
        full_name: `Solicitante ${index + 1}`,
        corporate_email: `solicitante${index + 1}@neo.com`,
        area: "TI",
        department: item.department,
        manager_name: "Gestor de Teste",
      })
      .returning("requester_id")) as Array<{ requester_id: string }>;

    if (!requester) throw new Error("Falha ao inserir solicitante de teste.");

    await testDb("requests").insert({
      request_id: 9001 + index,
      protocol: item.protocol,
      requester_id: requester.requester_id,
      category_id: category.category_id,
      status_id: status.status_id,
      title: `Titulo ${item.label}`,
      request_type: "Automação",
      process_name: `Processo ${item.label}`,
      need_description: `Necessidade ${item.label}`,
      problem_opportunity: `Problema ${item.label}`,
      expected_result: `Resultado ${item.label}`,
      justification: "Justificativa do teste.",
      process_description: "Descrição operacional.",
      process_steps: "Passo 1; passo 2.",
      systems_used: "Sistema de teste",
      execution_frequency: "Diário",
      approximate_volume: "100/dia",
      people_involved: 2,
      average_duration: "1h",
      estimated_monthly_effort: 10,
      has_manual_controls: false,
      main_risks: "Riscos de teste.",
      client_impact: "Impacto de teste.",
      operational_impact: "Médio",
      desired_deadline: "2099-12-31",
      perceived_criticality: "Alta",
      created_by: "teste@neo.com",
      created_at: item.createdAt,
    });
  }
}

interface QueueResponse {
  data: Array<{
    protocol: string;
    requesterAvatarUrl: string | null;
    mappingAssignee: string | null;
  }>;
  page: number;
  total: number;
  totalPages: number;
  departments: string[];
}

async function getQueue(requestClient: TestClient, query: string): Promise<QueueResponse> {
  const response = await requestClient.get<QueueResponse>(`/queue?${query}`);
  expect(response.status).toBe(200);
  return response.body;
}

async function listQueue(query: string): Promise<QueueResponse> {
  return await getQueue(client, `page=1&pageSize=10&${query}`);
}

function queueProtocols(queue: QueueResponse): string[] {
  return queue.data.map((item) => item.protocol);
}

function protocols(queue: QueueResponse): string[] {
  // A ordem da fila é verificada em testes de ordenação; aqui só importa o conjunto.
  return queueProtocols(queue).sort();
}

beforeAll(async () => {
  server = await startTestServer();
});

beforeEach(async () => {
  await resetTestDb();
  await seedQueue();
  await insertUser({ email: "visualizador@neo.com", profileName: "visualizador" });

  client = new TestClient(server.baseUrl);
  const login = await client.post("/auth/login", {
    email: "visualizador@neo.com",
    password: DEFAULT_TEST_PASSWORD,
  });
  expect(login.status).toBe(200);
});

afterAll(async () => {
  await server.close();
  await cleanupTestUploads();
  await closeTestDb();
});

describe("HTTP real — filtros de data e departamento na fila", () => {
  it("createdFrom usa o começo do dia UTC", async () => {
    const queue = await listQueue("createdFrom=2026-11-01");

    expect(queue.total).toBe(3);
    expect(protocols(queue)).toEqual(["TESTE-0002", "TESTE-0003", "TESTE-0004"]);
  });

  it("createdTo isolado inclui o último minuto do dia UTC", async () => {
    const queue = await listQueue("createdTo=2026-10-31");

    expect(queue.total).toBe(1);
    expect(protocols(queue)).toEqual(["TESTE-0001"]);
  });

  it("createdTo exclui o primeiro minuto do dia seguinte", async () => {
    const queue = await listQueue("createdTo=2026-11-01");

    expect(queue.total).toBe(3);
    expect(protocols(queue)).toEqual(["TESTE-0001", "TESTE-0002", "TESTE-0003"]);
  });

  it("intervalo de um dia inclui as duas pontas em UTC", async () => {
    const queue = await listQueue("createdFrom=2026-11-01&createdTo=2026-11-01");

    expect(queue.total).toBe(2);
    expect(protocols(queue)).toEqual(["TESTE-0002", "TESTE-0003"]);
  });

  it("department compara de forma exata e case-insensitive", async () => {
    const queue = await listQueue("department=DESENVOLVIMENTO");

    expect(queue.total).toBe(3);
    expect(protocols(queue)).toEqual(["TESTE-0001", "TESTE-0002", "TESTE-0004"]);
  });

  it("department sem correspondência devolve zero resultados", async () => {
    const queue = await listQueue("department=Inexistente");

    expect(queue.total).toBe(0);
    expect(queue.data).toEqual([]);
  });

  it("combina data e departamento com AND", async () => {
    const queue = await listQueue(
      "createdFrom=2026-11-01&createdTo=2026-11-01&department=desenvolvimento",
    );

    expect(queue.total).toBe(1);
    expect(protocols(queue)).toEqual(["TESTE-0002"]);
  });

  it("recusa data inválida com 400", async () => {
    const response = await client.get("/queue?page=1&pageSize=10&createdFrom=2026-11-31");

    expect(response.status).toBe(400);
  });

  it("recusa intervalo invertido nas duas rotas com 400", async () => {
    const queue = await client.get(
      "/queue?page=1&pageSize=10&createdFrom=2026-11-02&createdTo=2026-11-01",
    );
    expect(queue.status).toBe(400);

    const csv = await client.get(
      "/reports/requests.csv?createdFrom=2026-11-02&createdTo=2026-11-01",
    );
    expect(csv.status).toBe(400);
  });

  it("expõe a foto do solicitante com conta vinculada e null sem conta", async () => {
    const requesterUser = await insertUser({
      fullName: "Solicitante Com Conta",
      email: "com.conta@neo.com",
      profileName: "solicitante",
    });
    await testDb("users")
      .where({ user_id: requesterUser.user_id })
      .update({ avatar_url: "/uploads/avatars/2-foto.jpg" });
    await testDb("requesters")
      .where({ corporate_email: "solicitante1@neo.com" })
      .update({ user_id: requesterUser.user_id });

    const queue = await listQueue("sortBy=protocol&sortOrder=asc");
    const avatars = Object.fromEntries(
      queue.data.map((item) => [item.protocol, item.requesterAvatarUrl]),
    );

    expect(avatars["TESTE-0001"]).toBe("/uploads/avatars/2-foto.jpg");
    expect(avatars["TESTE-0002"]).toBeNull();
  });

  it("expõe o Designado do mapeamento (custódia) e null sem designação", async () => {
    const mappingUser = await insertUser({
      fullName: "Mapeador Custódia",
      email: "mapeador.custodia@neo.com",
    });
    const [professional] = (await testDb("details_professional")
      .insert({ user_id: mappingUser.user_id, job_title: "Analista" })
      .returning("professional_id")) as Array<{ professional_id: string }>;
    await testDb("requests")
      .where({ protocol: "TESTE-0001" })
      .update({ mapping_professional_id: professional?.professional_id });

    const queue = await listQueue("sortBy=protocol&sortOrder=asc");
    const mappers = Object.fromEntries(
      queue.data.map((item) => [item.protocol, item.mappingAssignee]),
    );

    expect(mappers["TESTE-0001"]).toBe("Mapeador Custódia");
    expect(mappers["TESTE-0002"]).toBeNull();
  });

  it("departments é global, distinto e ordenado, independente dos filtros", async () => {
    const queue = await listQueue("department=Financeiro");

    expect(protocols(queue)).toEqual(["TESTE-0003"]);
    expect(queue.departments).toEqual(["Desenvolvimento", "Financeiro"]);
  });
});

describe("HTTP real — busca textual do contrato RF04", () => {
  it("busca por título, processo, descrição, problema e resultado esperado", async () => {
    const cases = [
      ["Titulo Alfa", "TESTE-0001"],
      ["Processo Beta", "TESTE-0002"],
      ["Necessidade Gamma", "TESTE-0003"],
      ["Problema Delta", "TESTE-0004"],
      ["Resultado Alfa", "TESTE-0001"],
    ] as const;

    for (const [term, expected] of cases) {
      const queue = await listQueue(`search=${encodeURIComponent(term)}`);
      expect(queueProtocols(queue), term).toEqual([expected]);
    }
  });

  it("busca por título e resultado esperado com a custódia de notas somando triagem e mapeamento", async () => {
    const analyst = await insertUser({ email: "analista@neo.com", fullName: "Analista de Teste" });
    const [professional] = (await testDb("details_professional")
      .insert({ user_id: analyst.user_id, job_title: "Analista" })
      .returning("professional_id")) as Array<{ professional_id: string }>;

    if (!professional) throw new Error("Falha ao inserir profissional de teste.");

    // 0001 está sob responsabilidade do Analista; 0002 apenas sob mapeamento.
    await testDb("requests")
      .where({ protocol: "TESTE-0001" })
      .update({ professional_id: professional.professional_id });
    await testDb("requests")
      .where({ protocol: "TESTE-0002" })
      .update({ mapping_professional_id: professional.professional_id });

    await testDb("request_internal_notes").insert([
      {
        request_id: 9001,
        author_user_id: analyst.user_id,
        author_profile_id_at_creation: analyst.profile_id,
        author_profile_name_at_creation: "Analista",
        content: "NotaAlfaReservada",
      },
      {
        request_id: 9002,
        author_user_id: analyst.user_id,
        author_profile_id_at_creation: analyst.profile_id,
        author_profile_name_at_creation: "Analista",
        content: "NotaBetaReservada",
      },
    ]);

    const analystClient = new TestClient(server.baseUrl);
    const login = await analystClient.post("/auth/login", {
      email: "analista@neo.com",
      password: DEFAULT_TEST_PASSWORD,
    });
    expect(login.status).toBe(200);

    const search = async (term: string): Promise<string[]> => {
      const queue = await getQueue(
        analystClient,
        `page=1&pageSize=10&search=${encodeURIComponent(term)}`,
      );
      return queueProtocols(queue);
    };

    expect(await search("Titulo Alfa")).toEqual(["TESTE-0001"]);
    expect(await search("Resultado Beta")).toEqual(["TESTE-0002"]);
    expect(await search("NotaAlfaReservada")).toEqual(["TESTE-0001"]);
    expect(await search("NotaBetaReservada")).toEqual(["TESTE-0002"]);
  });
});

describe("HTTP real — ordenação por domínio", () => {
  it("ordena status pelo ciclo de vida e prioridade pela gravidade, com nulos no fim", async () => {
    const statusIds = Object.fromEntries(
      (
        await testDb("statuses")
          .whereIn("name", ["Solicitação enviada", "Aguardando triagem", "Em triagem"])
          .select("name", "status_id")
      ).map((row) => [row.name, row.status_id]),
    );
    const priorityIds = Object.fromEntries(
      (
        await testDb("priorities")
          .whereIn("level", ["Baixa", "Média", "Crítica"])
          .select("level", "priority_id")
      ).map((row) => [row.level, row.priority_id]),
    );

    await testDb.transaction(async (trx) => {
      await updateRequestStatusForTest("TESTE-0001", statusIds["Aguardando triagem"], {
        source: trx,
      });
      await trx("requests")
        .where({ protocol: "TESTE-0001" })
        .update({ priority_id: priorityIds["Média"] });

      await updateRequestStatusForTest("TESTE-0002", statusIds["Em triagem"], { source: trx });
      await trx("requests")
        .where({ protocol: "TESTE-0002" })
        .update({ priority_id: priorityIds["Crítica"] });

      await updateRequestStatusForTest("TESTE-0003", statusIds["Solicitação enviada"], {
        source: trx,
      });
      await trx("requests")
        .where({ protocol: "TESTE-0003" })
        .update({ priority_id: priorityIds["Baixa"] });
    });

    const byStatus = await listQueue("sortBy=status&sortOrder=asc");
    expect(queueProtocols(byStatus)).toEqual([
      "TESTE-0003",
      "TESTE-0001",
      "TESTE-0004",
      "TESTE-0002",
    ]);

    const byPriority = await listQueue("sortBy=priority&sortOrder=desc");
    expect(queueProtocols(byPriority)).toEqual([
      "TESTE-0002",
      "TESTE-0001",
      "TESTE-0003",
      "TESTE-0004",
    ]);

    const byPriorityAsc = await listQueue("sortBy=priority&sortOrder=asc");
    expect(queueProtocols(byPriorityAsc)).toEqual([
      "TESTE-0003",
      "TESTE-0001",
      "TESTE-0002",
      "TESTE-0004",
    ]);
  });

  it("ordena antes de paginar", async () => {
    const firstPage = await getQueue(client, "page=1&pageSize=2&sortBy=protocol&sortOrder=desc");
    expect(firstPage.page).toBe(1);
    expect(firstPage.totalPages).toBe(2);
    expect(queueProtocols(firstPage)).toEqual(["TESTE-0004", "TESTE-0003"]);

    const secondPage = await getQueue(client, "page=2&pageSize=2&sortBy=protocol&sortOrder=desc");
    expect(secondPage.page).toBe(2);
    expect(queueProtocols(secondPage)).toEqual(["TESTE-0002", "TESTE-0001"]);
  });

  it("compara protocolo sem diferenciar maiúsculas", async () => {
    await testDb("requests").where({ protocol: "TESTE-0002" }).update({ protocol: "teste-0002" });

    expect(queueProtocols(await listQueue("sortBy=protocol&sortOrder=asc"))).toEqual([
      "TESTE-0001",
      "teste-0002",
      "TESTE-0003",
      "TESTE-0004",
    ]);
    expect(queueProtocols(await listQueue("sortBy=protocol&sortOrder=desc"))).toEqual([
      "TESTE-0004",
      "TESTE-0003",
      "teste-0002",
      "TESTE-0001",
    ]);
  });
});

describe("HTTP real — exportação CSV com os filtros compartilhados", () => {
  it("exporta apenas as solicitações do recorte", async () => {
    const response = await client.get(
      "/reports/requests.csv?createdFrom=2026-11-01&createdTo=2026-11-01&department=desenvolvimento",
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/csv");
    expect(response.text).toContain("TESTE-0002");
    expect(response.text).not.toContain("TESTE-0001");
    expect(response.text).not.toContain("TESTE-0003");
    expect(response.text).not.toContain("TESTE-0004");
  });

  it("aplica a ordenação recebida na exportação", async () => {
    const response = await client.get("/reports/requests.csv?sortBy=protocol&sortOrder=desc");

    expect(response.status).toBe(200);
    expect(response.text.match(/TESTE-\d{4}/g)).toEqual([
      "TESTE-0004",
      "TESTE-0003",
      "TESTE-0002",
      "TESTE-0001",
    ]);
  });

  it("recusa ordenação fora do contrato na exportação com 400", async () => {
    const response = await client.get("/reports/requests.csv?sortBy=requesterName");

    expect(response.status).toBe(400);
  });
});

describe("RF01 com HTTP, PER, OPS e PUB", () => {
  it("omite sinais e rejeita filtros para administrador com acesso à fila", async () => {
    await insertUser({ email: "adminrf@neo.com", profileName: "Administrador" });
    const admin = new TestClient(server.baseUrl);
    expect(
      (
        await admin.post("/auth/login", {
          email: "adminrf@neo.com",
          password: DEFAULT_TEST_PASSWORD,
        })
      ).status,
    ).toBe(200);
    expect((await getQueue(admin, "page=1&pageSize=1")).data[0]).not.toHaveProperty("monitoring");
    expect((await admin.get("/queue/metrics")).body).not.toHaveProperty("attentionRequests");
    expect((await admin.get("/queue?page=1&pageSize=1&monitoring=stopped")).status).toBe(403);
  });
  it("limita indicadores à custódia do analista e preserva incerteza sem fonte", async () => {
    const analyst = await insertUser({ email: "ar@neo.com" });
    const [p] = await testDb("details_professional")
      .insert({ user_id: analyst.user_id, job_title: "Analista" })
      .returning("professional_id");
    await testDb("requests")
      .where({ request_id: 9002 })
      .update({ professional_id: p.professional_id });
    const a = new TestClient(server.baseUrl);
    expect(
      (await a.post("/auth/login", { email: "ar@neo.com", password: DEFAULT_TEST_PASSWORD }))
        .status,
    ).toBe(200);
    expect(await getQueue(a, "page=1&pageSize=1&monitoring=indeterminate")).toMatchObject({
      total: 1,
      data: [{ protocol: "TESTE-0002", monitoring: { entryOrder: 1, isSlaOverdue: null } }],
    });
    expect((await a.get("/queue/metrics")).body).toMatchObject({
      totalRequests: 1,
      slaIndeterminateRequests: 1,
      slaOverdueRequests: 0,
    });
  });
  it("separa parada, prazo e SLA, filtra globalmente e comunica a invalidação", async () => {
    const start = Date.UTC(2030, 0, 1);
    let now = start + 10;
    const user = await testDb("users").where({ email: "visualizador@neo.com" }).first();
    const policy = await testDb("sla_policy_versions").where({ state: "active" }).first();
    const strategies: Estrategias = {
      antecedenciaEmMs: 100,
      prioridades: { atual: 30, seguinte: 20, externa: 10 },
      reconciliar: false,
      recursos: "normal",
    };
    const original = await testDb("system_settings").where({ settings_id: 1 }).first();

    const items = (time: number): Item[] =>
      REQUESTS.map(({ protocol }, n) => ({
        requestId: 9001 + n,
        solicitacao: protocol,
        ciclo: "C",
        execucao: "E",
        prioridade: 1,
        selecao: { agora: time, horizonteEmMs: 1000 },
        acionamento: {
          agora: time,
          corte: time,
          janelaDeConsolidacaoEmMs: 0,
          limiteDeEsperaEmMs: 1000,
        },
        candidato: {
          solicitacao: protocol,
          condicoesAtuais: ["A"],
          evidencia: "suficiente",
          elegibilidade: "elegivel",
        },
        eventos: [],
        politica: policy.policy_version_id,
        tecnologia: "T",
        calendario: "J",
        revisaoDasEvidencias: "R",
        validoAte: start + 120000,
        impactoGlobal: true,
      }));
    let run: (() => Promise<void>) | undefined;
    const receipts: string[] = [];
    const pub = openQueuePublication(
      Number(user.user_id),
      {
        agora: () => now,
        agendar: (ms, fn) => {
          expect(now + ms).toBe(start + 60010);
          run = fn;
          return () => {
            run = undefined;
          };
        },
        comunicar: async (a) => {
          receipts.push(a.recibo);
        },
      },
      strategies,
      async (_trx, _allowed, t) => items(t),
    );
    app.locals.queuePublication = () => pub;
    const counts: string[] = [];
    const query = ({ sql }: { sql: string }) => {
      if (sql.includes('from "sla_evaluations"') || sql.includes("LATERAL (")) counts.push(sql);
    };
    try {
      await testDb("system_settings")
        .where({ settings_id: 1 })
        .update({ inactivity_threshold_ms: 60000 });
      for (const [n, i] of items(start).entries()) {
        const late = n === 1 || n === 2;
        await testDb("requests")
          .where({ request_id: i.requestId })
          .update({
            created_at: new Date(start - [120000, 20000, 90000, 10000][n]!),
            desired_deadline: n === 0 ? "2000-01-01" : "2099-12-31",
          });
        expect(
          await registrarAvaliacao(testDb, {
            requestId: i.requestId,
            execucaoRef: i.execucao,
            cicloRef: i.ciclo,
            policyVersionId: i.politica,
            instanteAvaliacao: start,
            corte: start,
            knowledgeState: "determinado",
            publicavel: true,
            classification: late ? "violado" : "em-curso",
            targetMs: 100,
            percentual: late ? 101 : 50,
            consumedMs: late ? 101 : 50,
            balanceMs: late ? -1 : 50,
            proveniencia: { reuso: planejarAtualizacao(i, strategies).condicoes.reuso },
          }),
        ).toMatchObject({ ok: true });
      }
      testDb.on("query", query);
      expect(await getQueue(client, "page=1&pageSize=1")).toMatchObject({
        total: 4,
        data: [{ protocol: "TESTE-0004", monitoring: { entryOrder: 4, requiresAttention: false } }],
      });
      // Duas consultas da publicação + uma consulta em lote dos motivos de SLA.
      expect(counts).toHaveLength(3);
      counts.length = 0;
      expect(await listQueue("sortBy=protocol&sortOrder=asc")).toMatchObject({
        data: [
          {
            monitoring: {
              isStopped: true,
              isSlaOverdue: false,
              requiresAttention: true,
              entryOrder: 1,
              ageMilliseconds: 120010,
              idleMilliseconds: 120010,
            },
          },
          { monitoring: { isStopped: false, isSlaOverdue: true, requiresAttention: true } },
          { monitoring: { isStopped: true, isSlaOverdue: true, requiresAttention: true } },
          { monitoring: { isStopped: false, isSlaOverdue: false, requiresAttention: false } },
        ],
      });
      // Duas consultas da publicação + uma consulta em lote dos motivos de SLA.
      expect(counts).toHaveLength(3);
      expect((await client.get("/queue/metrics")).body).toMatchObject({
        totalRequests: 4,
        overdueRequests: 1,
        stoppedRequests: 2,
        slaOverdueRequests: 2,
        slaIndeterminateRequests: 0,
        attentionRequests: 3,
      });
      expect(await getQueue(client, "page=2&pageSize=1&monitoring=overdue")).toMatchObject({
        total: 2,
        data: [{ protocol: "TESTE-0003" }],
      });
      expect(protocols(await listQueue("monitoring=attention"))).toEqual([
        "TESTE-0001",
        "TESTE-0002",
        "TESTE-0003",
      ]);
      expect(protocols(await listQueue("monitoring=stopped"))).toEqual([
        "TESTE-0001",
        "TESTE-0003",
      ]);
      now++;
      const changed = items(now)[1]!;
      const event: Item = {
        ...changed,
        eventos: [
          { identidade: "mudou", tipo: "status", instante: now, solicitacao: changed.solicitacao },
        ],
      };
      expect(await solicitarAtualizacoes(testDb, [event], strategies)).toMatchObject({
        pendente: 1,
      });
      await pub.refresh();
      const state = await testDb("sla_publication_state").where({ user_id: user.user_id }).first();
      expect(state.progress.alteracoes.at(-1)).toMatchObject({
        solicitacao: "9002",
        referencia: "saida",
      });
      expect(protocols(await listQueue("monitoring=indeterminate"))).toEqual(["TESTE-0002"]);
      expect((await client.get("/queue/metrics")).body).toMatchObject({
        slaOverdueRequests: 1,
        slaIndeterminateRequests: 1,
        attentionRequests: 2,
      });
      expect(receipts).toEqual([]);
      now = start + 60010;
      await run!();
      expect(receipts).toHaveLength(1);
      expect(await pub.confirm(receipts[0]!)).toBe(true);
      expect(await pub.confirm(receipts[0]!)).toBe(false);
    } finally {
      testDb.off("query", query);
      delete app.locals.queuePublication;
      pub.close();
      await testDb("sla_publication_state").where({ user_id: user.user_id }).del();
      await testDb("sla_evaluation_work").whereBetween("request_id", [9001, 9004]).del();
      await testDb("sla_evaluations").whereBetween("request_id", [9001, 9004]).del();
      await testDb("system_settings")
        .where({ settings_id: 1 })
        .update({ inactivity_threshold_ms: original.inactivity_threshold_ms });
    }
  });
});
