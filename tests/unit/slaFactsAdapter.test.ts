import { expect, it } from "vitest";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type { RegistroDeStatus } from "../../src/modules/sla/slaFactsAdapter.ts";
import { adaptarRegistrosDeStatus } from "../../src/modules/sla/slaFactsAdapter.ts";
import { normalizarFatos } from "../../src/modules/sla/engine/domain/normalizeFacts.ts";

const ref = (asOf = 5, revisao = "r1"): Referencia => ({
  origem: "audit_history",
  revisao,
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});
const janela = { inicio: 0, fim: 6 };
const reg = (over: Partial<RegistroDeStatus> = {}): RegistroDeStatus => ({
  auditoria: "a1",
  protocolo: "P",
  acao: "transicao",
  ocorridoEm: 2,
  disponivelEm: 5,
  escritor: "W1",
  statusAnterior: "1",
  statusNovo: "3",
  referencia: ref(),
  ...over,
});
const cobertura = { evidencia: "COB", referencia: ref(5), conhecida: [janela], completa: [janela] };
const entrada = (registros: RegistroDeStatus[], over: Record<string, unknown> = {}) => ({
  solicitacao: "P",
  corte: ref(5),
  janela,
  registros,
  cobertura,
  ...over,
});
function avaliar(x: Parameters<typeof adaptarRegistrosDeStatus>[0]) {
  const r = adaptarRegistrosDeStatus(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

it("INT-01/02/03/13 registro válido vira fato com identidade, origem e cooperação com o núcleo", () => {
  const v = avaliar(entrada([reg()]));
  expect(v.lote.observacoes).toHaveLength(1);
  expect(v.lote.observacoes[0]?.fato.identidade).toBe("audit:a1");
  expect(v.lote.observacoes[0]?.fato.referencia).toEqual(ref());
  expect(v.lote.observacoes[0]?.fato.conteudo).toMatchObject({
    solicitacao: "P",
    escritor: "W1",
    contexto: "transicao",
    origem: "1",
    destino: "3",
    efetivo: 2,
  });
  const n = normalizarFatos(v.lote);
  if (!n.ok) throw new Error(n.motivo);
  expect(n.valor.conhecimento.estado).toBe("determinado");
  expect(n.valor.aceitas).toHaveLength(1);
});

it("INT-04/05/06/07 disponibilidade, ausência comprovada, sem cobertura e cobertura parcial", () => {
  const futuro = avaliar(entrada([reg({ referencia: ref(6) })]));
  expect(futuro.lote.observacoes).toEqual([]);
  expect(futuro.limitacoes).toEqual(["indisponivel-no-corte:a1"]);
  const vazioComCobertura = avaliar(entrada([]));
  const n1 = normalizarFatos(vazioComCobertura.lote);
  if (!n1.ok) throw new Error(n1.motivo);
  expect(n1.valor.conhecimento.estado).toBe("determinado");
  const vazioSemCobertura = avaliar(entrada([], { cobertura: undefined }));
  const n2 = normalizarFatos(vazioSemCobertura.lote);
  if (!n2.ok) throw new Error(n2.motivo);
  expect(n2.valor.conhecimento.estado).toBe("insuficiente");
  const parcial = avaliar(
    entrada([], { cobertura: { ...cobertura, completa: [{ inicio: 0, fim: 5 }] } }),
  );
  const n3 = normalizarFatos(parcial.lote);
  if (!n3.ok) throw new Error(n3.motivo);
  expect(n3.valor.conhecimento.estado).toBe("parcial");
});

it("INT-08/11/12 estrutura inválida, snapshot e qualificação ausente", () => {
  expect(
    adaptarRegistrosDeStatus(entrada([{ ...reg(), auditoria: "" } as RegistroDeStatus])).ok,
  ).toBe(false);
  const snapshot = avaliar(entrada([reg({ acao: "snapshot", ocorridoEm: undefined })]));
  expect(snapshot.naoQualificados).toEqual(["snapshot-sem-evidencia:a1"]);
  expect(snapshot.lote.observacoes).toEqual([]);
  const semEscritor = avaliar(entrada([reg({ escritor: undefined })]));
  expect(semEscritor.naoQualificados).toEqual(["escritor-ausente:a1"]);
  expect(semEscritor.lote.observacoes).toEqual([]);
});

it("INT-09/10 representações repetidas e contraditórias são entregues ao núcleo", () => {
  const repetida = avaliar(entrada([reg(), reg({ referencia: ref(5, "r2") })]));
  const n1 = normalizarFatos(repetida.lote);
  if (!n1.ok) throw new Error(n1.motivo);
  expect(n1.valor.conhecimento.estado).toBe("divergente");
  const contraditoria = avaliar(
    entrada([reg(), reg({ statusNovo: "4", referencia: ref(5, "r2") })]),
  );
  const n2 = normalizarFatos(contraditoria.lote);
  if (!n2.ok) throw new Error(n2.motivo);
  expect(n2.valor.conhecimento.estado).toBe("divergente");
});

it("INT-14 ordem de leitura não altera o lote normalizado", () => {
  const a = reg();
  const b = reg({ auditoria: "a2", ocorridoEm: 3, statusAnterior: "3", statusNovo: "4" });
  expect(avaliar(entrada([a, b]))).toEqual(avaliar(entrada([b, a])));
});
