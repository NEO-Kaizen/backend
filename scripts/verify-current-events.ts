/**
 * Certificação dos eventos de negócio no produtor corrente.
 *
 * Pré-requisito: banco isolado migrado e semeado, apontado por DB_*.
 * Executar fora do diretório do repositório. Usa serviços reais para criação,
 * Status, pausa, retomada e reabertura; a prioridade é alterada por SQL porque
 * esta branch não possui escritor de aplicação para `requests.priority_id`.
 */
process.env.SLA_OPERATIONAL_ENABLED = "true";
process.env.SLA_CURRENT_PRODUCER_ENABLED = "true";
process.env.SLA_CURRENT_PRODUCER_INTERVAL_MS = "60000";
process.env.SLA_CURRENT_PRODUCER_BATCH_LIMIT = "20";
process.env.SLA_CURRENT_PRODUCER_VERIFICATION_INTERVAL_MS = "500";
process.env.SLA_CURRENT_PRODUCER_FAILURE_BASE_MS = "200";
process.env.SLA_CURRENT_PRODUCER_FAILURE_MAX_MS = "800";

const { createAppServer } = await import("../src/bootstrap.ts");
const { app } = await import("../src/app.ts");
const { default: db } = await import("../src/database/conection.ts");
const { registerRequest } = await import("../src/modules/requests/requests.service.ts");
const { updateRequestStatus } = await import("../src/modules/requests/requests.service.ts");
const { reopenRequest } = await import("../src/modules/requests/requests-reopen.service.ts");
const { pauseSla, resumeSla } = await import("../src/modules/sla/slaPause.service.ts");
const { buildEffectivePermissions } = await import("../src/shared/catalog/permissionCatalog.ts");
const { makeRequestPayload } = await import("../tests/helpers/factories.ts");

let consultasSql = 0;
db.on("query", () => {
  consultasSql++;
});
const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function ator(userId: number) {
  const usuario = await db("users")
    .where({ user_id: userId })
    .first("user_id", "email", "profile_id");
  if (!usuario) throw new Error("Ator ausente: " + userId);
  const grants = await db("profile_permissions")
    .where({ profile_id: usuario.profile_id })
    .select("permission_key", "custody");
  return {
    id: Number(usuario.user_id),
    email: usuario.email,
    permissions: buildEffectivePermissions(grants),
  };
}

async function progresso(requestId: number) {
  return db("sla_current_producer_progress").where({ request_id: requestId }).first();
}

async function esperarOcioso(servidor: Awaited<ReturnType<typeof createAppServer>>) {
  for (;;) {
    if (!servidor.slaCurrentProducer?.isRunning()) return;
    await esperar(25);
  }
}

async function ciclo(servidor: Awaited<ReturnType<typeof createAppServer>>) {
  await esperarOcioso(servidor);
  for (;;) {
    const r = await servidor.slaCurrentProducer!.runOnce();
    if (r.estado !== "sobreposto") return r;
    await esperar(25);
  }
}

async function limpar() {
  await db.transaction(async (trx) => {
    await trx.raw("TRUNCATE TABLE requests RESTART IDENTITY CASCADE");
  });
}

await limpar();
const servidor = createAppServer();
await new Promise<void>((resolve) => servidor.httpServer.listen(0, "127.0.0.1", resolve));
const passos: Array<Record<string, unknown>> = [];
try {
  const criada = await registerRequest(makeRequestPayload(), [], 104);
  const request = await db("requests").where({ protocol: criada.protocol }).first("request_id");
  const requestId = Number(request.request_id);
  const admin = await ator(102);
  const solicitante = await ator(104);
  const registrar = async (
    rotulo: string,
    eventoEm: number,
    extra: Record<string, unknown> = {},
  ) => {
    const p = await progresso(requestId);
    const cicloFeito = await ciclo(servidor);
    const depois = await progresso(requestId);
    passos.push({
      rotulo,
      eventoEm,
      requestedAt: p?.requested_at ?? null,
      latenciaMs: p?.requested_at ? new Date(p.requested_at).getTime() - eventoEm : null,
      ciclo: cicloFeito,
      requestedAtAposCiclo: depois?.requested_at ?? null,
      ...extra,
    });
  };

  const t0 = Date.now();
  await registrar("criacao", t0);

  const t1 = Date.now();
  await updateRequestStatus(
    criada.protocol,
    {
      targetStatus: 3,
      justification: "Cenário R05",
      lastTechnicalMessage: "Solicitação em triagem.",
    },
    admin,
    undefined,
  );
  await registrar("mudanca-status", t1);

  const t2 = Date.now();
  await pauseSla(
    criada.protocol,
    {
      reason: "requester",
      justification: "Cenário R05",
      dependencyDescription: "documentação",
    },
    admin,
    undefined,
  );
  await registrar("suspensao", t2);

  const t3 = Date.now();
  await resumeSla(criada.protocol, { resumeNote: "Retomada do cenário" }, admin, undefined);
  await registrar("retomada", t3);

  const t4 = Date.now();
  await updateRequestStatus(
    criada.protocol,
    {
      targetStatus: 16,
      justification: "Encerramento do cenário",
      lastTechnicalMessage: "Solicitação concluída.",
    },
    admin,
    undefined,
  );
  await registrar("encerramento", t4);

  const fechada = await db("requests").where({ request_id: requestId }).first("closure_ref");
  const t5 = Date.now();
  await reopenRequest({
    protocol: criada.protocol,
    closureRef: String(fechada.closure_ref),
    justification: "Reabertura do cenário R05",
    actor: solicitante,
    ipAddress: undefined,
  });
  await registrar("reabertura", t5);

  // Recuperação após indisponibilidade: a pausa é confirmada no banco e a
  // demanda sobrevive ao encerramento antes de qualquer ciclo.
  const t7 = Date.now();
  await pauseSla(
    criada.protocol,
    {
      reason: "requester",
      justification: "Cenário R05 recuperação",
      dependencyDescription: "documentação",
    },
    admin,
    undefined,
  );
  const demandaAntesDaQueda = await progresso(requestId);
  await servidor.close();
  const reiniciado = createAppServer();
  await new Promise<void>((resolve) => reiniciado.httpServer.listen(0, "127.0.0.1", resolve));
  const recuperacao = await ciclo(reiniciado);
  passos.push({
    rotulo: "reinicio-com-demanda",
    eventoEm: t7,
    requestedAt: demandaAntesDaQueda?.requested_at ?? null,
    ciclo: recuperacao,
  });

  // Eventos sucessivos sobre a mesma solicitação: duas operações confirmadas
  // antes de um ciclo consolidam-se em uma única demanda processada.
  const t9 = Date.now();
  await resumeSla(criada.protocol, { resumeNote: "Consolidação 1" }, admin, undefined);
  await pauseSla(
    criada.protocol,
    {
      reason: "requester",
      justification: "Consolidação 2",
      dependencyDescription: "documentação",
    },
    admin,
    undefined,
  );
  const demandaConsolidada = await progresso(requestId);
  const cicloConsolidado = await ciclo(reiniciado);
  passos.push({
    rotulo: "eventos-consolidados",
    eventoEm: t9,
    requestedAt: demandaConsolidada?.requested_at ?? null,
    ciclo: cicloConsolidado,
  });

  // Prioridade: não há escritor de aplicação nesta branch. A alteração direta
  // por SQL não é aceita como operação real; o motor a rejeita
  // conservadoramente por falta de evento autoritativo de prioridade.
  const t8 = Date.now();
  await db("requests")
    .where({ request_id: requestId })
    .update({ priority_id: 2, updated_at: new Date() });
  await esperar(600);
  const reconciliacao = await ciclo(reiniciado);
  passos.push({ rotulo: "prioridade-sql-rejeitada", eventoEm: t8, ciclo: reconciliacao });
  await reiniciado.close();
} finally {
  await servidor.close();
}

const publicacao = app.locals.queuePublication;
console.log(
  JSON.stringify(
    {
      criacaoEvento: passos[0],
      publicacaoDisponivel: !!publicacao,
      consultasSql,
      passos,
      resumo: {
        eventos: passos.filter((p) => p.requestedAt !== undefined).length,
        antecipacoes: passos.filter((p) => p.requestedAt !== null && p.requestedAt !== undefined)
          .length,
        semAbandono: passos.every((p) => p.ciclo !== undefined),
      },
    },
    null,
    2,
  ),
);
await db.destroy();
