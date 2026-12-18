/**
 * Cenário operacional do produtor corrente.
 *
 * Pré-requisito: banco isolado já migrado e semeado, apontado por DB_*.
 * Executar fora do diretório do repositório (ou com NODE_ENV=test) para que o
 * `.env` de desenvolvimento não substitua o banco do ensaio.
 *
 * Não consulta GET /queue nem GET /queue/metrics: a publicação é exercitada
 * pela fronteira interna `app.locals.queuePublication`.
 */
process.env.SLA_OPERATIONAL_ENABLED = "true";
process.env.SLA_CURRENT_PRODUCER_ENABLED = "true";
process.env.SLA_CURRENT_PRODUCER_INTERVAL_MS = "60000";
process.env.SLA_CURRENT_PRODUCER_BATCH_LIMIT = "50";
process.env.SLA_CURRENT_PRODUCER_VERIFICATION_INTERVAL_MS = "1";
process.env.SLA_CURRENT_PRODUCER_FAILURE_BASE_MS = "1";
process.env.SLA_CURRENT_PRODUCER_FAILURE_MAX_MS = "2";

const { createAppServer } = await import("../src/bootstrap.ts");
const { app } = await import("../src/app.ts");
const { default: db } = await import("../src/database/conection.ts");

const PROTOCOLO = "TESTE-R02-0001";
const REQUEST_ID = 990001;
const USUARIO_PUBLICACAO = 106; // Visualizador, custódia "all" e queue:read.

const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function ate<T>(descricao: string, ler: () => Promise<T | undefined>, limiteMs = 120000) {
  const inicio = Date.now();
  for (;;) {
    const valor = await ler();
    if (valor !== undefined) return valor;
    if (Date.now() - inicio > limiteMs) throw new Error("Tempo esgotado: " + descricao);
    await esperar(250);
  }
}

async function prepararSolicitacaoLimpa() {
  await db("sla_current_results").where({ request_id: REQUEST_ID }).del();
  await db("requests").where({ request_id: REQUEST_ID }).del();
  const categoria = await db("categories").first("category_id");
  if (!categoria) throw new Error("Categoria de referência ausente");
  const [requester] = await db("requesters")
    .insert({
      full_name: "Solicitante Cenário R02",
      corporate_email: "cenario-r02@example.invalid",
      area: "TI",
      department: "TI",
      manager_name: "Gestor",
    })
    .returning("requester_id");
  if (!requester) throw new Error("Solicitante de referência não criado");
  await db("requests").insert({
    request_id: REQUEST_ID,
    protocol: PROTOCOLO,
    requester_id: requester.requester_id,
    category_id: categoria.category_id,
    status_id: 1,
    priority_id: 1,
    title: "Cenário corrente R02",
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
    created_by: "cenario-r02@example.invalid",
    created_at: new Date(),
  });
}

async function lerCorrente() {
  return db("sla_current_results").where({ request_id: REQUEST_ID }).first();
}

async function esperarProdutorOcioso(servidor: Awaited<ReturnType<typeof createAppServer>>) {
  await ate("produtor ocioso", async () =>
    servidor.slaCurrentProducer?.isRunning() ? undefined : true,
  );
}

async function executarCiclo(servidor: Awaited<ReturnType<typeof createAppServer>>) {
  for (;;) {
    const r = await servidor.slaCurrentProducer!.runOnce();
    if (r.estado !== "sobreposto") return r;
    await esperar(25);
  }
}

async function lerPublicacao() {
  const observador = app.locals.queuePublication?.(USUARIO_PUBLICACAO);
  if (!observador) throw new Error("Fronteira de publicação não instalada");
  return observador.read();
}

const evidencia: Record<string, unknown> = { protocolo: PROTOCOLO, requestId: REQUEST_ID };

await prepararSolicitacaoLimpa();
let servidor = createAppServer();
await new Promise<void>((resolve) => servidor.httpServer.listen(0, "127.0.0.1", resolve));
try {
  evidencia.runtime = {
    produtorCorrenteIniciado: !!servidor.slaCurrentProducer,
    publicacaoInstalada: typeof app.locals.queuePublication === "function",
  };

  const corrente = await ate("resultado corrente persistido", async () => {
    const linha = await lerCorrente();
    return linha ?? undefined;
  });
  await esperarProdutorOcioso(servidor);
  evidencia.producaoInicial = {
    currentId: corrente.current_id,
    execucao: corrente.execution_ref,
    ciclo: corrente.cycle_ref,
    politica: corrente.policy_version_id,
    conhecimento: corrente.knowledge_state,
    publicavel: corrente.publicavel,
    classificacao: corrente.classification,
    consumidoMs: corrente.consumed_ms,
    provas: corrente.provenance,
  };

  const antigas = await db.raw(
    "SELECT to_regclass('public.sla_evaluations') AS avaliacoes, to_regclass('public.sla_evaluation_work') AS trabalho",
  );
  evidencia.workerAnterior = {
    estruturasRemovidas:
      antigas.rows[0]?.avaliacoes === null && antigas.rows[0]?.trabalho === null,
  };

  const publicacaoInicial = await lerPublicacao();
  evidencia.publicacaoInicial = publicacaoInicial.get(PROTOCOLO) ?? null;
  const estado = await db("sla_publication_state").where({ user_id: USUARIO_PUBLICACAO }).first();
  evidencia.marcaPublicada = estado?.progress?.marcas?.[String(REQUEST_ID)] ?? null;

  await esperar(5);
  const reuso = await executarCiclo(servidor);
  const aposReuso = await lerCorrente();
  evidencia.segundoCiclo = {
    ...reuso,
    corrente: aposReuso?.current_id,
    corteAntes: new Date(corrente.corte).getTime(),
    corteDepois: aposReuso ? new Date(aposReuso.corte).getTime() : null,
    reutilizada:
      aposReuso?.current_id === corrente.current_id &&
      new Date(aposReuso.corte).getTime() === new Date(corrente.corte).getTime(),
  };

  await db("requests").where({ request_id: REQUEST_ID }).update({ priority_id: 2 });
  evidencia.aposAlteracaoTestemunho = (await lerPublicacao()).get(PROTOCOLO) ?? null;
  await db("requests").where({ request_id: REQUEST_ID }).update({ priority_id: 1 });

  await db("sla_current_results")
    .where({ request_id: REQUEST_ID })
    .update({ valid_until: new Date(Date.now() - 1000) });
  evidencia.aposExpiracao = (await lerPublicacao()).get(PROTOCOLO) ?? null;

  await esperar(5);
  const novo = await executarCiclo(servidor);
  const regenerado = await lerCorrente();
  evidencia.cicloAposExpiracao = {
    ...novo,
    corrente: regenerado?.current_id,
    corte: regenerado ? new Date(regenerado.corte).getTime() : null,
    corteAvancou: regenerado
      ? new Date(regenerado.corte).getTime() > new Date(corrente.corte).getTime()
      : false,
  };
  await esperarProdutorOcioso(servidor);
  evidencia.publicacaoAposReproducao = (await lerPublicacao()).get(PROTOCOLO) ?? null;

  await servidor.close();
  servidor = createAppServer();
  await new Promise<void>((resolve) => servidor.httpServer.listen(0, "127.0.0.1", resolve));
  await esperarProdutorOcioso(servidor);
  await esperar(5);
  const recuperacao = await executarCiclo(servidor);
  evidencia.reinicio = {
    ciclo: recuperacao,
    corrente: (await lerCorrente())?.current_id,
    publicacao: (await lerPublicacao()).get(PROTOCOLO) ?? null,
  };
} finally {
  await servidor.close();
  await db.destroy();
}

console.log(JSON.stringify(evidencia, null, 2));
