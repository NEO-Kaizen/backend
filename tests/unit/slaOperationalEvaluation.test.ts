import { expect, it, vi } from "vitest";
import type { Knex } from "knex";
import {
  avaliarOperacao,
  type EntradaOperacional,
} from "../../src/modules/sla/slaOperationalEvaluation.ts";

const corte = {
  origem: "ensaio",
  revisao: "r",
  asOf: 200,
  precisao: "ms",
  fusoDeclarado: "UTC",
} as const;
const entrada: EntradaOperacional = { solicitacao: "P", corte, instanteDaAquisicao: 200 };
const linha = {
  request_id: "7",
  protocol: "P",
  created_at: new Date(10),
  priority_id: 1,
  status_id: 1,
  reopen_ref: null,
  last_reopened_at: null,
};
function fonte(dado: unknown) {
  const first = vi.fn().mockImplementation(async () => {
    if (dado instanceof Error) throw dado;
    return dado;
  });
  const trx = vi.fn(() => ({ select: () => ({ where: () => ({ first }) }) }));
  const transaction = vi.fn(async (executar: (db: unknown) => Promise<unknown>) => executar(trx));
  return { db: { transaction } as unknown as Knex, transaction, trx };
}
it("não inicia leitura com referência inválida", async () => {
  const f = fonte(linha);
  expect(await avaliarOperacao(f.db, { ...entrada, corte: { ...corte, asOf: NaN } })).toMatchObject(
    { ok: false },
  );
  expect(f.transaction).not.toHaveBeenCalled();
});
it.each([199, 201])(
  "corte distinto da aquisição %i não admite projeção corrente",
  async (instanteDaAquisicao) => {
    const f = fonte(linha);
    const r = await avaliarOperacao(f.db, { ...entrada, instanteDaAquisicao });
    expect(r).toMatchObject({ ok: true, valor: { conhecimento: { estado: "insuficiente" } } });
    expect(f.trx).not.toHaveBeenCalled();
  },
);
it("snapshot corrente não atesta sozinho a história", async () => {
  const f = fonte(linha);
  const r = await avaliarOperacao(f.db, entrada);
  expect(f.transaction).toHaveBeenCalledWith(expect.any(Function), {
    isolationLevel: "repeatable read",
    readOnly: true,
  });
  expect(f.trx).toHaveBeenCalledTimes(1);
  expect(r).toMatchObject({ ok: true, valor: { conhecimento: { estado: "insuficiente" } } });
  if (r.ok) expect(r.valor.avaliacao).toBeUndefined();
});
it("preserva ausência da solicitação", async () => {
  expect(await avaliarOperacao(fonte(undefined).db, entrada)).toMatchObject({
    ok: true,
    valor: { conhecimento: { estado: "ausente", fonte: "requests" } },
  });
});
it("propaga divergência das referências de reabertura", async () => {
  expect(await avaliarOperacao(fonte({ ...linha, reopen_ref: "r" }).db, entrada)).toMatchObject({
    ok: true,
    valor: { conhecimento: { estado: "divergente" } },
  });
});
it("falha de consulta não produz classificação nem expõe o driver", async () => {
  expect(await avaliarOperacao(fonte(new Error("sql")).db, entrada)).toEqual({
    ok: false,
    motivo: "falha de leitura da fonte",
  });
});
it("falha transacional fecha a composição", async () => {
  const f = fonte(linha);
  f.transaction.mockRejectedValueOnce(new Error("pool"));
  expect(await avaliarOperacao(f.db, entrada)).toEqual({
    ok: false,
    motivo: "falha na composição operacional",
  });
});
