/**
 * Medição comparável à linha de base PREP-003-R01: N=3, pageSize=1.
 * Requer banco isolado migrado e semeado, apontado por DB_*.
 * Executar fora do repositório.
 */
process.env.JWT_SECRET ??= "f03-local-only-secret";
process.env.SLA_OPERATIONAL_ENABLED = "true";
process.env.SLA_CURRENT_PRODUCER_ENABLED = "true";
process.env.SLA_CURRENT_PRODUCER_INTERVAL_MS = "60000";
process.env.SLA_CURRENT_PRODUCER_BATCH_LIMIT = "20";

const { createAppServer } = await import("../src/bootstrap.ts");
const { default: db } = await import("../src/database/conection.ts");
const { processCurrentBatch, evaluateWithOperationalEngine } =
  await import("../src/modules/sla/slaCurrentProducer.ts");
const { hashPassword } = await import("../src/shared/utils/passwordHandler.ts");

const tabelas = new Map<string, number>();
let emMedicao = false;
db.on("query", (q: { sql: string }) => {
  if (!emMedicao) return;
  const m = /from\s+"?([a-z_]+)"?/i.exec(q.sql);
  const tabela = m?.[1] ?? "outras";
  tabelas.set(tabela, (tabelas.get(tabela) ?? 0) + 1);
});

async function limpar() {
  await db.transaction(async (trx) => {
    await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
  });
}

async function inserir(id: number, protocolo: string) {
  const categoria = await db("categories").first("category_id");
  const email = "leituras-f03@example.invalid";
  await db("requesters")
    .insert({
      full_name: "Solicitante Leituras",
      corporate_email: email,
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .onConflict("corporate_email")
    .ignore();
  const requester = await db("requesters").where({ corporate_email: email }).first("requester_id");
  if (!requester || !categoria) throw new Error("Referência ausente");
  await db("requests").insert({
    request_id: id,
    protocol: protocolo,
    requester_id: requester.requester_id,
    category_id: categoria.category_id,
    status_id: 1,
    priority_id: 1,
    title: "Leitura " + id,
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
    created_at: new Date(),
    updated_at: new Date(),
  });
}

await limpar();
for (const [n, id] of [9001, 9002, 9003].entries()) await inserir(id, "TESTE-000" + (n + 1));
const producao = await processCurrentBatch(db, {
  now: Date.now(),
  limit: 20,
  evaluate: (entrada) => evaluateWithOperationalEngine(db, entrada),
  verificationIntervalMs: 60_000,
});

const servidor = createAppServer();
await new Promise<void>((resolve) => servidor.httpServer.listen(0, "127.0.0.1", resolve));
const endereco = servidor.httpServer.address();
if (!endereco || typeof endereco === "string") throw new Error("Endereço inválido");
const base = "http://127.0.0.1:" + endereco.port;

const emailLeitura = "leitura-f03@example.invalid";
const senhaLeitura = "SenhaF03@123";
const perfil = await db("profiles").where({ name: "Visualizador" }).first("profile_id");
if (!perfil) throw new Error("Perfil Visualizador ausente");
await db("users")
  .insert({
    full_name: "Leitor F03",
    email: emailLeitura,
    password_hash: await hashPassword(senhaLeitura),
    profile_id: perfil.profile_id,
    is_active: true,
    must_change_password: false,
    password_changed_at: new Date(),
  })
  .onConflict("email")
  .merge(["password_hash", "profile_id", "is_active", "must_change_password"]);
const login = await fetch(base + "/auth/login", {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ email: emailLeitura, password: senhaLeitura }),
});
if (login.status !== 200) throw new Error("Login falhou: " + login.status);
const cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
if (!cookie) throw new Error("Cookie ausente");

async function medir(rotulo: string, caminho: string) {
  tabelas.clear();
  emMedicao = true;
  const inicio = performance.now();
  const resposta = await fetch(base + caminho, { headers: { cookie } });
  const duracaoMs = performance.now() - inicio;
  emMedicao = false;
  const corpo = await resposta.json();
  return {
    rotulo,
    caminho,
    status: resposta.status,
    duracaoMs: Number(duracaoMs.toFixed(2)),
    consultasSql: [...tabelas.values()].reduce((a, b) => a + b, 0),
    porTabela: Object.fromEntries([...tabelas].sort(([a], [b]) => a.localeCompare(b))),
    resumo:
      rotulo === "fila"
        ? { total: corpo.total, itens: corpo.data.length, monitoring: corpo.data[0]?.monitoring }
        : corpo,
  };
}

const antes = {
  resultados: Number((await db("sla_current_results").count("* as n").first())?.n ?? 0),
  progresso: Number((await db("sla_current_producer_progress").count("* as n").first())?.n ?? 0),
};
const leituras = [
  await medir("fila", "/queue?page=1&pageSize=1"),
  await medir("fila-repeticao", "/queue?page=1&pageSize=1"),
  await medir("metricas", "/queue/metrics"),
  await medir("filtro-atraso", "/queue?page=1&pageSize=1&monitoring=overdue"),
];
const depois = {
  resultados: Number((await db("sla_current_results").count("* as n").first())?.n ?? 0),
  progresso: Number((await db("sla_current_producer_progress").count("* as n").first())?.n ?? 0),
};

console.log(
  JSON.stringify(
    {
      cenario: { universo: 3, pageSize: 1, producao },
      leituras,
      semEscritaNaLeitura:
        antes.resultados === depois.resultados && antes.progresso === depois.progresso,
      antes,
      depois,
      nota: "Referência experimental local; não é benchmark de produção.",
    },
    null,
    2,
  ),
);
await servidor.close();
await db.destroy();
