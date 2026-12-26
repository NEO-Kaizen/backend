import { expect, it } from "vitest";
import type { Knex } from "knex";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type { LinhaDeAuditoria } from "../../src/modules/sla/slaAuditSource.ts";
import {
  adquirirFatosDeAuditoria,
  mapearLinhaDeAuditoria,
} from "../../src/modules/sla/slaAuditSource.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";

const ref = (asOf = 100): Referencia => ({
  origem: "audit_history",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const janela = { inicio: 0, fim: 50 };
const cobertura = {
  evidencia: "COB",
  referencia: ref(49),
  conhecida: [janela],
  completa: [janela],
};
const linha = (over: Partial<LinhaDeAuditoria> = {}): LinhaDeAuditoria => ({
  audit_id: 1,
  user_id: 7,
  entity_type: "request",
  entity_id: "P",
  action_type: "request.status_change",
  request_protocol: "P",
  previous_value: '"1"',
  new_value: '"3"',
  occurred_at: new Date(20),
  ...over,
});

function fakeDb(linhas: LinhaDeAuditoria[] | Error) {
  const chamadas: string[] = [];
  const builder: Record<string, unknown> = {};
  const encadear = (nome: string) => {
    chamadas.push(nome);
    return builder;
  };
  builder.select = (..._: unknown[]) => encadear("select");
  builder.where = (...args: unknown[]) => encadear("where:" + args.map((a) => String(a)).join(":"));
  builder.andWhere = (cb: (b: Record<string, unknown>) => void) => {
    chamadas.push("andWhere");
    const interno: Record<string, unknown> = {};
    interno.where = () => {
      chamadas.push("onde:protocolo");
      return interno;
    };
    interno.orWhere = () => {
      chamadas.push("ou:entity");
      return interno;
    };
    cb(interno);
    return builder;
  };
  builder.orderBy = (..._: unknown[]) => encadear("orderBy");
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
  janela,
  instanteDaAquisicao: 100,
  cobertura,
  ...over,
});

it("INT2-01/03/07 mapeia identidade persistida, protocolo, escritor, Status e instante", () => {
  const r = mapearLinhaDeAuditoria(linha(), 100);
  expect(r).toMatchObject({
    protocolo: "P",
    acao: "transicao",
    ocorridoEm: 20,
    disponivelEm: 100,
    escritor: "audit_history",
    statusAnterior: "1",
    statusNovo: "3",
  });
  expect(r?.auditoria).toBe("1");
  expect(r?.referencia).toMatchObject({ origem: "audit_history", asOf: 100, precisao: "ms" });
});

it("INT2-07 informação temporal insuficiente e ação não pertinente são ignoradas", () => {
  expect(mapearLinhaDeAuditoria(linha({ occurred_at: "invalida" }), 100)).toBeUndefined();
  expect(
    mapearLinhaDeAuditoria(linha({ action_type: "conversation.create" }), 100),
  ).toBeUndefined();
});

it("INT2-01/02/05/06 consulta única delimitada, sem N+1, e falha de leitura", async () => {
  const { db, chamadas } = fakeDb([linha()]);
  const v = await adquirirFatosDeAuditoria(db, entrada());
  expect(v.ok).toBe(true);
  expect(chamadas.filter((c) => c.startsWith("from:"))).toEqual(["from:audit_history as a"]);
  expect(chamadas.filter((c) => c === "select")).toHaveLength(1);
  expect(chamadas.some((c) => c.startsWith("where:"))).toBe(true);
  expect(chamadas).toContain("andWhere");
  expect(chamadas).toContain("orderBy");
  expect(chamadas).toContain("onde:protocolo");
  expect(chamadas).toContain("ou:entity");
  const falha = await adquirirFatosDeAuditoria(fakeDb(new Error("db")).db, entrada());
  expect(falha).toEqual({ ok: false, motivo: "falha de leitura da fonte" });
});

it("INT2-04 corte: consulta usa instante do corte, não o relógio da consulta", async () => {
  const { db } = fakeDb([]);
  const v = await adquirirFatosDeAuditoria(db, entrada({ corte: ref(77) }));
  expect(v.ok).toBe(true);
  if (!v.ok) return;
  expect(v.valor.lote.corte.asOf).toBe(77);
});

it("INT2-05/08/10 sem registros com e sem cobertura; cooperação com normalização", async () => {
  const comCobertura = await adquirirFatosDeAuditoria(fakeDb([]).db, entrada());
  if (!comCobertura.ok) throw new Error(comCobertura.motivo);
  const n1 = normalizarFatos(comCobertura.valor.lote);
  if (!n1.ok) throw new Error(n1.motivo);
  expect(n1.valor.conhecimento.estado).toBe("determinado");
  const semCobertura = await adquirirFatosDeAuditoria(
    fakeDb([]).db,
    entrada({ cobertura: undefined }),
  );
  if (!semCobertura.ok) throw new Error(semCobertura.motivo);
  const n2 = normalizarFatos(semCobertura.valor.lote);
  if (!n2.ok) throw new Error(n2.motivo);
  expect(n2.valor.conhecimento.estado).toBe("insuficiente");
  const comFato = await adquirirFatosDeAuditoria(fakeDb([linha()]).db, entrada());
  if (!comFato.ok) throw new Error(comFato.motivo);
  const n3 = normalizarFatos(comFato.valor.lote);
  if (!n3.ok) throw new Error(n3.motivo);
  expect(n3.valor.conhecimento.estado).toBe("determinado");
  expect(n3.valor.aceitas).toHaveLength(1);
});

it("INT2-09 ordem de retorno não altera o resultado normalizado", async () => {
  const a = linha();
  const b = linha({ entity_id: "Q", request_protocol: "Q", occurred_at: new Date(21) });
  const direto = await adquirirFatosDeAuditoria(fakeDb([a, b]).db, entrada());
  const inverso = await adquirirFatosDeAuditoria(fakeDb([b, a]).db, entrada());
  if (!direto.ok || !inverso.ok) throw new Error("falha");
  expect(inverso.valor.lote).toEqual(direto.valor.lote);
});

it("INT2-08 identidade persistida: registros distintos não são eliminados", async () => {
  const v = await adquirirFatosDeAuditoria(
    fakeDb([linha({ audit_id: 1 }), linha({ audit_id: 2 })]).db,
    entrada(),
  );
  if (!v.ok) throw new Error(v.motivo);
  expect(v.valor.lote.observacoes.map((o) => o.fato.identidade)).toEqual(["audit:1", "audit:2"]);
  const n = normalizarFatos(v.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).toBe("determinado");
  expect(n.valor.aceitas).toHaveLength(2);
});

it("INT2-A/B entidade estrangeira é excluída pelo discriminador; visibilidade é delimitada pela aquisição", async () => {
  const { db, chamadas } = fakeDb([linha()]);
  const v = await adquirirFatosDeAuditoria(db, entrada());
  if (!v.ok) throw new Error(v.motivo);
  expect(chamadas.some((c) => c.startsWith("where:a.entity_type:request"))).toBe(true);
  expect(chamadas.some((c) => c.startsWith("where:a.occurred_at"))).toBe(true);
});

it("INT2-C linha temporalmente inválida não produz falsa completude", async () => {
  const v = await adquirirFatosDeAuditoria(
    fakeDb([linha({ occurred_at: "invalida" })]).db,
    entrada(),
  );
  if (!v.ok) throw new Error(v.motivo);
  expect(v.valor.limitacoes).toContain("completude-nao-atestada:linhas-nao-mapeaveis");
  const n = normalizarFatos(v.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).not.toBe("determinado");
});

it("DISP-01/02/03/05/06 histórico: disponibilidade não demonstrada preserva insuficiência", async () => {
  const v = await adquirirFatosDeAuditoria(
    fakeDb([linha()]).db,
    entrada({ corte: ref(50), instanteDaAquisicao: 100 }),
  );
  if (!v.ok) throw new Error(v.motivo);
  expect(v.valor.limitacoes).toContain("disponibilidade-historica-nao-demonstrada:occurred_at");
  expect(v.valor.lote.estado).toBe("presente");
  if (v.valor.lote.estado === "presente") {
    expect(v.valor.lote.cobertura?.completa).toEqual([]);
    expect(v.valor.lote.observacoes[0]?.fato.referencia.asOf).toBe(100);
    expect(v.valor.lote.observacoes[0]?.fato.identidade).toBe("audit:1");
    expect(v.valor.lote.observacoes[0]?.fato.conteudo).toMatchObject({ destino: "3", efetivo: 20 });
  }
  const n = normalizarFatos(v.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).not.toBe("determinado");
});

it("DISP-04/07 aquisição contemporânea preserva avaliação legitimamente qualificada", async () => {
  const v = await adquirirFatosDeAuditoria(
    fakeDb([linha()]).db,
    entrada({ corte: ref(100), instanteDaAquisicao: 100 }),
  );
  if (!v.ok) throw new Error(v.motivo);
  expect(v.valor.limitacoes).not.toContain("disponibilidade-historica-nao-demonstrada:occurred_at");
  expect(v.valor.lote.estado).toBe("presente");
  if (v.valor.lote.estado === "presente")
    expect(v.valor.lote.cobertura?.completa).toEqual([janela]);
  const n = normalizarFatos(v.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).toBe("determinado");
});

it("DISP-POST corte posterior à aquisição não atesta completude", async () => {
  const v = await adquirirFatosDeAuditoria(
    fakeDb([linha()]).db,
    entrada({ corte: ref(150), instanteDaAquisicao: 100 }),
  );
  if (!v.ok) throw new Error(v.motivo);
  expect(v.valor.limitacoes).toContain("corte-posterior-a-aquisicao");
  if (v.valor.lote.estado === "presente") expect(v.valor.lote.cobertura?.completa).toEqual([]);
  const n = normalizarFatos(v.valor.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).not.toBe("determinado");
});
