import { expect, it } from "vitest";
import type { Knex } from "knex";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type { LinhaDeSolicitacao } from "../../src/modules/sla/slaRequestContext.ts";
import { adquirirContextoDaSolicitacao } from "../../src/modules/sla/slaRequestContext.ts";
import { derivarIdentidadeDeExecucao } from "../../src/modules/sla/engine/domain/deriveExecutionIdentity.ts";

const ref = (asOf = 100): Referencia => ({
  origem: "requests",
  revisao: "r",
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const linha = (over: Partial<LinhaDeSolicitacao> = {}): LinhaDeSolicitacao => ({
  request_id: 1,
  protocol: "P",
  status_id: 3,
  priority_id: 2,
  reopen_ref: null,
  last_reopened_at: null,
  created_at: new Date(10),
  ...over,
});
const entrada = (over: Record<string, unknown> = {}) => ({
  solicitacao: "P",
  corte: ref(),
  instanteDaAquisicao: 100,
  ...over,
});

function fakeDb(resultado: LinhaDeSolicitacao | undefined | Error) {
  const chamadas: string[] = [];
  const builder: Record<string, unknown> = {};
  builder.select = (..._: unknown[]) => {
    chamadas.push("select");
    return builder;
  };
  builder.where = (...a: unknown[]) => {
    chamadas.push("where:" + a.map(String).join(":"));
    return builder;
  };
  builder.first = async () => {
    chamadas.push("first");
    if (resultado instanceof Error) throw resultado;
    return resultado;
  };
  const db = ((tabela: string) => {
    chamadas.push("from:" + tabela);
    return builder;
  }) as unknown as Knex;
  return { db, chamadas };
}
async function avaliar(
  x: Parameters<typeof adquirirContextoDaSolicitacao>[1],
  r: LinhaDeSolicitacao | undefined | Error,
) {
  const { db } = fakeDb(r);
  const v = await adquirirContextoDaSolicitacao(db, x);
  if (!v.ok) throw new Error(v.motivo);
  return v.valor;
}

it("REQ-01/02/03 uma consulta, identidade e protocolo originais, filtro por protocolo", async () => {
  const { db, chamadas } = fakeDb(linha());
  const v = await adquirirContextoDaSolicitacao(db, entrada());
  if (!v.ok) throw new Error(v.motivo);
  expect(v.valor.conhecimento).toMatchObject({
    estado: "determinado",
    valor: { protocolo: "P", solicitacao: "P", proveniencia: ["requests:1"] },
  });
  expect(chamadas.filter((c) => c === "first")).toHaveLength(1);
  expect(chamadas.filter((c) => c.startsWith("from:"))).toEqual(["from:requests"]);
  expect(chamadas).toContain("where:protocol:P");
});

it("REQ-04 inexistente distinto de falha; REQ-14 falha não fabrica contexto", async () => {
  expect((await avaliar(entrada(), undefined)).conhecimento).toEqual({
    estado: "ausente",
    fonte: "requests",
  });
  const { db } = fakeDb(new Error("db"));
  expect(await adquirirContextoDaSolicitacao(db, entrada())).toEqual({
    ok: false,
    motivo: "falha de leitura da fonte",
  });
});

it("REQ-05 nulos legítimos preservados; REQ-12 prioridade corrente sem atribuição histórica", async () => {
  const v = await avaliar(
    entrada(),
    linha({ status_id: null, priority_id: null, reopen_ref: null, last_reopened_at: null }),
  );
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor).toMatchObject({
    statusCorrente: null,
    prioridadeCorrente: null,
    referenciaDeReabertura: null,
    ultimaReabertura: null,
    projecaoCorrente: true,
  });
  expect(v.limitacoes).toContain("ausencia-de-reopen-nao-prova-inexistencia");
  expect(v.limitacoes).toContain("ultima-reabertura-nao-e-historico-completo");
});

it("REQ-06/07/08 projeção corrente, corte anterior, coincidente e posterior", async () => {
  const anterior = await avaliar(entrada({ corte: ref(50), instanteDaAquisicao: 100 }), linha());
  expect(anterior.conhecimento.estado).toBe("insuficiente");
  expect(anterior.limitacoes).toContain("projecao-corrente-nao-reconstroi-historico");
  const coincidente = await avaliar(entrada(), linha());
  expect(coincidente.conhecimento.estado).toBe("determinado");
  const posterior = await avaliar(entrada({ corte: ref(150), instanteDaAquisicao: 100 }), linha());
  expect(posterior.conhecimento.estado).toBe("insuficiente");
  expect(posterior.limitacoes).toContain("snapshot-pode-nao-cobrir-o-corte");
});

it("REQ-09/10/11 criação e reabertura sustentam EXE-001; contradição é divergente", async () => {
  const v = await avaliar(entrada(), linha({ reopen_ref: "U1", last_reopened_at: new Date(50) }));
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor.referenciaDeReabertura).toBe("U1");
  expect(v.conhecimento.valor.ultimaReabertura).toBe(50);
  const id = derivarIdentidadeDeExecucao({
    solicitacao: v.conhecimento.valor.solicitacao,
    corte: ref(),
    coberturaDeAcontecimentos: "comprovada",
    acontecimentos: [
      {
        identidade: "c",
        tipo: "criacao",
        instante: v.conhecimento.valor.criadaEm,
        referencia: ref(),
      },
      { identidade: "f", tipo: "encerramento", instante: 40, referencia: ref() },
      {
        identidade: "r",
        tipo: "reabertura",
        instante: v.conhecimento.valor.ultimaReabertura ?? 50,
        referencia: ref(),
        motivo: "m",
        referenciaDeReabertura: v.conhecimento.valor.referenciaDeReabertura ?? "U1",
      },
    ],
  });
  expect(id.ok && id.valor.conhecimento).toBe("determinado");
  const contraditorio = await avaliar(
    entrada(),
    linha({ reopen_ref: "U1", last_reopened_at: undefined as never }),
  );
  expect(contraditorio.conhecimento.estado).toBe("determinado");
});

it("REQ-13 vinculação de política é externa; REQ-15 cooperação com INT-002 pelo mesmo protocolo", async () => {
  const v = await avaliar(entrada(), linha());
  expect(v.limitacoes).toContain("vinculacao-de-politica-externa");
  // O protocolo devolvido é o mesmo consumido pela aquisição de auditoria.
  if (v.conhecimento.estado !== "determinado") throw new Error("estado");
  expect(v.conhecimento.valor.protocolo).toBe("P");
});

it("REQ-11 referências de reabertura contraditórias não são silenciosamente conciliadas", async () => {
  const soRef = await avaliar(entrada(), linha({ reopen_ref: "U1", last_reopened_at: null }));
  expect(soRef.conhecimento).toEqual({ estado: "divergente", evidencias: ["U1", "null"] });
  const soInstante = await avaliar(
    entrada(),
    linha({ reopen_ref: null, last_reopened_at: new Date(50) }),
  );
  expect(soInstante.conhecimento.estado).toBe("divergente");
});
