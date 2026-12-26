import { expect, it } from "vitest";
import type { Knex } from "knex";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import { adquirirSuspensoes } from "../../src/modules/sla/slaSuspensionSource.ts";

const ref = (asOf = 100): Referencia => ({
  origem: "sla_pauses",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const linha = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  pause_id: "11111111-1111-4111-8111-111111111111",
  request_id: 1,
  reason: "third_party",
  justification: "just",
  dependency_description: "dep",
  supplier_name: "Fornecedor",
  external_protocol: "EXT",
  status_id_at_pause: 4,
  status_name_at_pause: "Pendente",
  started_at: new Date(10),
  ended_at: new Date(30),
  created_by_user_id: 7,
  ended_by_user_id: 7,
  resume_note: "ok",
  created_at: new Date(11),
  created_by_name: "Criador",
  ended_by_name: "Finalizador",
  ...over,
});
function fakeDb(linhas: Record<string, unknown>[] | Error) {
  const chamadas: string[] = [];
  const builder: Record<string, unknown> = {};
  builder.join = (...a: unknown[]) => {
    chamadas.push("join:" + a.slice(0, 2).map(String).join(":"));
    return builder;
  };
  builder.leftJoin = builder.join;
  builder.select = () => {
    chamadas.push("select");
    return builder;
  };
  builder.where = (...a: unknown[]) => {
    chamadas.push("where:" + a.map(String).join(":"));
    return builder;
  };
  builder.orderBy = () => {
    chamadas.push("orderBy");
    return builder;
  };
  builder.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
    linhas instanceof Error ? reject(linhas) : resolve(linhas);
  const db = ((tabela: string) => {
    chamadas.push("from:" + tabela);
    return builder;
  }) as unknown as Knex;
  return { db, chamadas };
}
const entrada = (over: Record<string, unknown> = {}) => ({
  solicitacao: "P",
  corte: ref(),
  instanteDaAquisicao: 100,
  ...over,
});
async function avaliar(x: ReturnType<typeof entrada>, linhas: Record<string, unknown>[] | Error) {
  const { db } = fakeDb(linhas);
  const r = await adquirirSuspensoes(db, x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("SUS-INT-01/03/04 uma consulta, identidade e proveniência, suspensão encerrada", async () => {
  const { db, chamadas } = fakeDb([linha()]);
  const r = await adquirirSuspensoes(db, entrada());
  if (!r.ok) throw new Error(r.motivo);
  expect(chamadas.filter((c) => c === "select")).toHaveLength(1);
  expect(chamadas).toContain("where:request.protocol:P");
  expect(chamadas).toContain("from:sla_pauses as p");
  if (r.valor.conhecimento.estado !== "determinado") throw new Error("estado");
  const s = r.valor.conhecimento.valor[0]!;
  expect(s.estadoNoCorte).toBe("encerrada");
  expect(s.suspensao).toMatchObject({
    identidade: "11111111-1111-4111-8111-111111111111",
    intervalo: { inicio: 10, fim: 30 },
    motivo: "third_party",
    origem: "ledger-manual",
    aberta: false,
  });
  expect(s.suspensao.ciclo).toBeUndefined();
  expect(s.evidencias).toEqual(["sla_pauses:11111111-1111-4111-8111-111111111111", "requests:1"]);
});

it("SUS-INT-02/06 isolamento por protocolo e corte: futura excluída, aberta limitada", async () => {
  const v = await avaliar(entrada({ corte: ref(50) }), [
    linha({
      pause_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      started_at: new Date(10),
      ended_at: null,
    }),
    linha({
      pause_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      started_at: new Date(80),
      ended_at: null,
    }),
    linha({
      pause_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      started_at: new Date(5),
      ended_at: new Date(90),
    }),
  ]);
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  const porId = new Map(v.conhecimento.valor.map((x) => [x.suspensao.identidade, x]));
  expect(porId.has("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")).toBe(false);
  expect(porId.get("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")?.suspensao.intervalo).toEqual({
    inicio: 10,
    fim: 50,
  });
  expect(porId.get("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")?.estadoNoCorte).toBe("aberta");
  expect(porId.get("cccccccc-cccc-4ccc-8ccc-cccccccccccc")?.suspensao.intervalo).toEqual({
    inicio: 5,
    fim: 50,
  });
  expect(porId.get("cccccccc-cccc-4ccc-8ccc-cccccccccccc")?.suspensao.aberta).toBe(true);
  expect(porId.get("cccccccc-cccc-4ccc-8ccc-cccccccccccc")?.suspensao.conhecidaAte).toBeUndefined();
  expect(porId.get("cccccccc-cccc-4ccc-8ccc-cccccccccccc")?.registroNaAquisicao.ended_at).toEqual(
    new Date(90),
  );
  expect(porId.get("cccccccc-cccc-4ccc-8ccc-cccccccccccc")?.estadoNoCorte).toBe("aberta");
});

it("SUS-INT-05 suspensão aberta preservada", async () => {
  const v = await avaliar(entrada(), [linha({ ended_at: null })]);
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor[0]?.suspensao.aberta).toBe(true);
  expect(v.limitacoes).toContain("suspensao-aberta-sem-continuidade-historica-distinta");
});

it("SUS-INT-07 ausência com e sem cobertura", async () => {
  const comCobertura = await avaliar(entrada({ cobertura: [{ inicio: 0, fim: 100 }] }), []);
  expect(comCobertura.conhecimento).toEqual({ estado: "determinado", valor: [] });
  const anterior = await avaliar(entrada({ cobertura: [{ inicio: 0, fim: 99 }] }), []);
  expect(anterior.conhecimento.estado).toBe("insuficiente");
  const semCobertura = await avaliar(entrada(), []);
  expect(semCobertura.conhecimento.estado).toBe("insuficiente");
});

it("SUS-INT-08 falha de aquisição não vira histórico vazio", async () => {
  const { db } = fakeDb(new Error("db"));
  expect(await adquirirSuspensoes(db, entrada())).toEqual({
    ok: false,
    motivo: "falha de leitura da fonte",
  });
});

it("SUS-INT-14 insuficiência histórica e pertencimento não fabricado", async () => {
  const v = await avaliar(entrada(), [
    linha({ created_at: new Date(200) }),
    linha({
      pause_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      ended_at: new Date(5),
      started_at: new Date(10),
    }),
  ]);
  expect(v.naoQualificadas).toEqual(["intervalo-invalido:dddddddd-dddd-4ddd-8ddd-dddddddddddd"]);
  expect(v.limitacoes).toContain("indisponivel-no-corte:11111111-1111-4111-8111-111111111111");
  expect(v.limitacoes).toContain("pertencimento-ao-ciclo-externo");
  const conhecimento = v.conhecimento;
  expect(conhecimento.estado).not.toBe("determinado");
});
