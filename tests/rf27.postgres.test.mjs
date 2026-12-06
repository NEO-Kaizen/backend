// Execute com NODE_ENV=test e conexão explícita de um cluster de testes, no
// mesmo padrão de tests/rf07.postgres.test.mjs. O harness provisiona um banco
// separado para migrations, seeds e fixtures.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { after, before, test } from "node:test";
import { Client } from "pg";

const root = join(import.meta.dirname, "..");
const sandbox = mkdtempSync(join(tmpdir(), "maat-rf27-"));
const database = `maat_rf27_${randomUUID().replaceAll("-", "")}`;
const connection = {
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT ?? 5432),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionTimeoutMillis: 5000,
};
let db;
let server;
let origin;
let cookies;
let nextId = 20000;
const actorIds = { requester: 112, other: 104, admin: 102 };
const triage = {
  adherentToScope: "Não",
  adherentJustification: "Fora do escopo do exemplo.",
  changeCategory: "Não",
  exitStatus: 5,
  result: "Avaliada",
  conclusionJustification: "Justificativa da avaliação.",
  lastTechnicalMessage: "Avaliação registrada.",
};

before(async () => {
  assert.equal(process.env.NODE_ENV, "test");
  assert.match(connection.database ?? "", /^(test|[a-z0-9_]+_test)$/i);
  assert.ok(connection.host, "Informe DB_HOST para o cluster de testes.");
  const provisioner = new Client(connection);
  try {
    await provisioner.connect();
    await provisioner.query('CREATE DATABASE "' + database + '"');
  } finally {
    await provisioner.end();
  }
  console.log(`Banco isolado: ${database}`);

  process.chdir(sandbox);
  process.env.DB_NAME = database;
  process.env.JWT_SECRET = randomUUID();
  process.env.SWAGGER_ENABLED = "false";
  ({ default: db } = await import("../src/database/conection.ts"));
  assert.equal((await db.raw("select current_database() as name")).rows[0].name, database);
  await db.migrate.latest({
    directory: ["migrations", "migrations/requester_request", "migrations/users"].map((dir) =>
      join(root, dir),
    ),
    extension: "js",
  });
  await db.seed.run({ directory: join(root, "seeds/requester_request"), extension: "js" });

  const { generateToken } = await import("../src/shared/utils/jwtUtil.ts");
  const { default: config } = await import("../src/configs.ts");
  cookies = {};
  for (const [key, id] of Object.entries(actorIds)) {
    const user = await db("users").where({ user_id: id }).first();
    const token = generateToken({
      id: String(id),
      name: user.full_name,
      email: user.email,
      password_changed_at: user.password_changed_at.getTime(),
    });
    cookies[key] = `${config.COOKIE_NAME}=${token}`;
  }

  const { app } = await import("../src/app.ts");
  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  origin = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server)
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  await db?.destroy();
});

async function fixture(status = 1, owner = actorIds.requester) {
  const original = await db("requests").where({ request_id: 1 }).first();
  const request = {
    ...original,
    request_id: ++nextId,
    protocol: `RF27-TEST-${nextId}`,
    status_id: status,
    last_public_status_id: status,
    requester_user_id: owner,
  };
  await db("requests").insert(request);
  return request;
}

async function call(request, route, { method = "POST", actor = "requester", body, headers } = {}) {
  const path = route
    ? `${origin}/requests/${request.protocol}/${route}`
    : `${origin}/requests/${request.protocol}`;
  const response = await fetch(path, {
    method,
    headers: {
      "content-type": "application/json",
      ...(actor ? { cookie: cookies[actor] } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  return { status: response.status, body: await response.json() };
}

async function payloadFor(request, overrides = {}) {
  const internal = await call(request, "internal", { method: "GET", actor: "admin" });
  assert.equal(internal.status, 200);
  const { requester, demand, operational, complementary } = internal.body;
  return {
    requester: { ...requester, ...overrides.requester },
    demand: {
      ...demand,
      ...(overrides.title ? { title: overrides.title } : {}),
      ...overrides.demand,
    },
    // A data semeada está no passado; o update exige hoje ou futura.
    operational: { ...operational, desiredDeadline: "2030-01-31", ...overrides.operational },
    ...(complementary ? { complementary } : {}),
  };
}

const edit = (request, body, options = {}) =>
  call(request, "", { method: "PATCH", body, ...options });
const assess = (request) => call(request, "triage", { actor: "admin", body: triage });
const audit = (request, action) =>
  db("audit_history").where({ entity_id: request.protocol, action_type: action });
const current = (request) => db("requests").where({ request_id: request.request_id }).first();
const requesterRow = (request) =>
  db("requesters").where({ requester_id: request.requester_id }).first();

async function updateStatus(request, targetStatus) {
  return call(request, "status", {
    method: "PATCH",
    actor: "admin",
    body: {
      targetStatus,
      justification: "Ajuste administrativo de teste.",
      lastTechnicalMessage: "Estado atualizado.",
    },
  });
}

test("sessão, Posse por requester_user_id, vínculo e validação do payload", async () => {
  const request = await fixture();
  const legacy = await fixture(1, null);
  const other = await fixture(1, actorIds.other);
  const payload = await payloadFor(request);
  const missing = await edit({ protocol: "RF27-INEXISTENTE" }, payload);

  assert.equal(missing.status, 404);
  assert.equal((await edit(request, payload, { actor: null })).status, 401);
  assert.deepEqual(await edit(request, payload, { actor: "admin" }), missing);
  assert.deepEqual(await edit(other, payload), missing);
  assert.deepEqual(await edit(legacy, payload), missing);

  for (const body of [
    {},
    { ...payload, demand: undefined },
    { ...payload, demand: { ...payload.demand, title: "" } },
    { ...payload, operational: { ...payload.operational, desiredDeadline: "2020-01-01" } },
  ]) {
    assert.equal((await edit(request, body)).status, 422);
  }
  assert.equal((await audit(request, "request.update")).length, 0);
  assert.equal(
    (await current(request)).title,
    (await db("requests").where({ request_id: 1 }).first()).title,
  );
});

test("edita antes da triagem; nome/e-mail ignorados; auditoria só dos campos alterados", async () => {
  const request = await fixture();
  const payload = await payloadFor(request, {
    title: "Título corrigido pelo titular",
    requester: {
      fullName: "Nome Falso",
      corporateEmail: "falso@example.invalid",
      department: "Departamento Corrigido",
    },
  });
  const before = await current(request);
  const requesterBefore = await requesterRow(request);

  assert.deepEqual(await edit(request, payload), {
    status: 200,
    body: { protocol: request.protocol, updated: true },
  });

  const after = await current(request);
  const requesterAfter = await requesterRow(request);
  assert.equal(after.title, "Título corrigido pelo titular");
  assert.equal(requesterAfter.area, requesterBefore.area);
  assert.equal(requesterAfter.manager_name, requesterBefore.manager_name);
  assert.equal(requesterAfter.department, "Departamento Corrigido");
  assert.equal(requesterAfter.full_name, requesterBefore.full_name);
  assert.equal(requesterAfter.corporate_email, requesterBefore.corporate_email);
  assert.equal(after.status_id, 1);
  assert.equal(after.requester_user_id, actorIds.requester);

  const events = await audit(request, "request.update");
  assert.equal(events.length, 1);
  assert.equal(events[0].user_id, actorIds.requester);
  assert.equal(events[0].change_origin, "requester");
  assert.equal(events[0].actor_profile_id, 1);
  const previous = JSON.parse(events[0].previous_value);
  const next = JSON.parse(events[0].new_value);
  assert.deepEqual(Object.keys(previous).sort(), [
    "demand.title",
    "operational.desiredDeadline",
    "requester.department",
  ]);
  assert.deepEqual(Object.keys(next), Object.keys(previous));
  assert.equal(previous["demand.title"], before.title);
  assert.equal(next["demand.title"], "Título corrigido pelo titular");
  assert.equal(next["requester.department"], "Departamento Corrigido");
  assert.ok(!JSON.stringify(events[0]).includes("falso@example.invalid"));

  // Payload idêntico: sem UPDATE, sem nova auditoria.
  const repeated = await edit(request, payload);
  assert.deepEqual(repeated, {
    status: 200,
    body: { protocol: request.protocol, updated: false },
  });
  assert.deepEqual(await current(request), after);
  assert.equal((await audit(request, "request.update")).length, 1);
});

test("categoria alterada é gravada e aparece na auditoria", async () => {
  const request = await fixture();
  const before = await current(request);
  const [target] = await db("categories")
    .where({ status: "active" })
    .whereNot("category_id", before.category_id)
    .select("category_id", "name")
    .orderBy("category_id")
    .limit(1);
  const payload = await payloadFor(request, { demand: { category: target.name } });

  assert.deepEqual(await edit(request, payload), {
    status: 200,
    body: { protocol: request.protocol, updated: true },
  });

  assert.equal((await current(request)).category_id, target.category_id);

  const events = await audit(request, "request.update");
  assert.equal(events.length, 1);
  const previous = JSON.parse(events[0].previous_value);
  const next = JSON.parse(events[0].new_value);
  const beforeCategory = await db("categories")
    .where({ category_id: before.category_id })
    .first("name");
  assert.equal(previous["demand.category"], beforeCategory.name);
  assert.equal(next["demand.category"], target.name);
});

test("categoria inexistente recusa a edição com 400 e não grava nada", async () => {
  const request = await fixture();
  const before = await current(request);
  const payload = await payloadFor(request, {
    title: "Título que não deve gravar",
    demand: { category: "Categoria Inexistente RF27" },
  });

  const response = await edit(request, payload);
  assert.equal(response.status, 400);
  assert.equal(response.body.statusCode, 400);
  assert.equal((await current(request)).category_id, before.category_id);
  assert.equal((await current(request)).title, before.title);
  assert.equal((await audit(request, "request.update")).length, 0);
});

test("edição do titular atualiza a Última atualização do acompanhamento", async () => {
  const request = await fixture();
  // A fixture herda a linha original; zera a percepção externa para provar a gravação.
  await db("requests")
    .where({ request_id: request.request_id })
    .update({ last_external_update_at: null });
  const trackingBefore = await call(request, "tracking", { method: "GET" });
  assert.equal(trackingBefore.status, 200);

  const payload = await payloadFor(request, { title: "Edição que toca a percepção" });
  assert.deepEqual(await edit(request, payload), {
    status: 200,
    body: { protocol: request.protocol, updated: true },
  });

  const after = await current(request);
  assert.ok(after.last_external_update_at);
  assert.ok(after.updated_at);

  const trackingAfter = await call(request, "tracking", { method: "GET" });
  assert.equal(trackingAfter.status, 200);
  assert.notEqual(trackingAfter.body.details.lastUpdate, trackingBefore.body.details.lastUpdate);
});

test("analista atribuído não bloqueia a edição do titular", async () => {
  const request = await fixture();
  const candidate = await db("details_professional").where({ user_id: 101 }).first();
  await db("requests")
    .where({ request_id: request.request_id })
    .update({ professional_id: candidate.professional_id });
  const payload = await payloadFor(request, { title: "Edição com responsável" });

  assert.deepEqual(await edit(request, payload), {
    status: 200,
    body: { protocol: request.protocol, updated: true },
  });
  assert.equal((await current(request)).professional_id, candidate.professional_id);
  assert.equal((await audit(request, "request.update")).length, 1);
});

test("status diferente de Solicitação enviada e triagem registrada recusam a edição", async () => {
  for (const status of [3, 5, 16, 17]) {
    const request = await fixture(status);
    const payload = await payloadFor(request);
    const response = await edit(request, payload);
    assert.equal(response.status, 422);
    assert.equal(response.body.code, "rf27_not_eligible");
    assert.equal((await audit(request, "request.update")).length, 0);
  }

  const request = await fixture();
  assert.equal((await assess(request)).status, 201);
  assert.equal((await updateStatus(request, 1)).status, 200);
  const response = await edit(request, await payloadFor(request));
  assert.equal(response.status, 422);
  assert.equal(response.body.code, "rf27_not_eligible");
  assert.equal((await current(request)).status_id, 1);
  assert.equal(
    (await db("triages").where({ request_id: request.request_id }).first()) !== undefined,
    true,
  );
  assert.equal((await audit(request, "request.update")).length, 0);
});

test("falha de auditoria reverte blocos e dados do solicitante", async () => {
  const request = await fixture();
  const before = await current(request);
  const requesterBefore = await requesterRow(request);
  await db.raw(
    "alter table audit_history add constraint rf27_reject_fixture check (entity_id <> " +
      "'RF27-TEST-" +
      Number(request.request_id) +
      "')",
  );
  try {
    assert.equal(
      (await edit(request, await payloadFor(request, { title: "Não grava" }))).status,
      500,
    );
    assert.deepEqual(await current(request), before);
    assert.deepEqual(await requesterRow(request), requesterBefore);
    assert.equal((await audit(request, "request.update")).length, 0);
  } finally {
    await db.raw("alter table audit_history drop constraint rf27_reject_fixture");
  }
});

async function waitForBlocked(queryFragment) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const { rows } = await db.raw(
      "select pid, pg_blocking_pids(pid) as blockers from pg_stat_activity " +
        "where datname = current_database() and pid <> pg_backend_pid() and cardinality(pg_blocking_pids(pid)) > 0 and query ilike ?",
      [`%${queryFragment}%`],
    );
    if (rows.length > 0) return rows[0];
    await delay(20);
  }
  throw new Error(`Espera por lock não observada: ${queryFragment}`);
}

async function overlap(action, startWinner, startLoser, losingQuery) {
  // Pausa depois da escrita na solicitação, imediatamente antes da auditoria.
  await db.raw(`
    create or replace function rf27_audit_barrier() returns trigger language plpgsql as $$
    begin
      if new.action_type = TG_ARGV[0] then perform pg_advisory_xact_lock(70261); end if;
      return new;
    end $$;
    create or replace trigger rf27_pause_winner before insert on audit_history
    for each row execute function rf27_audit_barrier('${action}');
  `);
  const gate = await db.transaction();
  let winner;
  let loser;
  try {
    await gate.raw("select pg_advisory_xact_lock(70261)");
    winner = startWinner();
    const paused = await waitForBlocked('insert into "audit_history"');
    loser = startLoser();
    const waiting = await waitForBlocked(losingQuery);
    assert.ok(waiting.blockers.includes(paused.pid), "operações reais sobrepostas");
  } finally {
    await gate.commit();
    await Promise.allSettled([winner, loser]);
    await db.raw("drop trigger rf27_pause_winner on audit_history");
  }
  return Promise.all([winner, loser]);
}

test("triagem vence a disputa: edição recusada e nenhuma auditoria de update", async () => {
  const request = await fixture();
  const payload = await payloadFor(request, { title: "Edição perdedora" });
  const [assessed, edited] = await overlap(
    "request.triage",
    () => assess(request),
    () => edit(request, payload),
    "for no key update",
  );
  assert.equal(assessed.status, 201);
  assert.equal(edited.status, 422);
  assert.equal(edited.body.code, "rf27_not_eligible");
  assert.notEqual((await current(request)).title, "Edição perdedora");
  assert.equal((await db("triages").where({ request_id: request.request_id })).length, 1);
  assert.equal((await audit(request, "request.update")).length, 0);
});

test("edição vence a disputa: grava primeiro e a triagem usa o estado consistente", async () => {
  const request = await fixture();
  const payload = await payloadFor(request, { title: "Edição vencedora" });
  const [edited, assessed] = await overlap(
    "request.update",
    () => edit(request, payload),
    () => assess(request),
    "for no key update",
  );
  assert.deepEqual(edited, {
    status: 200,
    body: { protocol: request.protocol, updated: true },
  });
  assert.equal(assessed.status, 201);
  assert.equal((await current(request)).title, "Edição vencedora");
  assert.equal((await db("triages").where({ request_id: request.request_id })).length, 1);
  assert.equal((await audit(request, "request.update")).length, 1);
  assert.equal((await audit(request, "request.triage")).length, 1);
});

test("duas edições sobrepostas geram uma única auditoria", async () => {
  const request = await fixture();
  const payload = await payloadFor(request, { title: "Edição única" });
  const [first, second] = await overlap(
    "request.update",
    () => edit(request, payload),
    () => edit(request, payload),
    "for no key update",
  );
  assert.equal(first.body.updated, true);
  assert.equal(second.body.updated, false);
  assert.equal((await current(request)).title, "Edição única");
  assert.equal((await audit(request, "request.update")).length, 1);
});

test("OpenAPI descreve o contrato novo e rejeita protocolo em branco", async () => {
  const { openapiSpec } = await import("../src/docs/swagger.ts");
  const operation = openapiSpec.paths["/requests/{protocol}"].patch;
  assert.equal(operation.operationId, "patchRequesterRequest");
  assert.ok(operation.responses["200"]);
  assert.ok(operation.responses["404"]);
  assert.ok(operation.responses["422"]);
  assert.equal(
    operation.requestBody.content["application/json"].schema.$ref,
    "#/components/schemas/UpdateInternalRequestPayload",
  );
  assert.ok(new RegExp(operation.parameters[0].schema.pattern).test("RF27-TEST-1"));
  assert.ok(!new RegExp(operation.parameters[0].schema.pattern).test(" "));
  const request = await fixture();
  assert.equal((await edit({ protocol: "%20" }, await payloadFor(request))).status, 400);
});
