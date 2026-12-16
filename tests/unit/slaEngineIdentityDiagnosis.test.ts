import { expect, it } from "vitest";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";
import type {
  AchadoDeIdentidade,
  EntradaDiagnostico,
  RepresentacaoHistorica,
} from "../../src/modules/sla/engine/contracts/identityDiagnosis.ts";
import { diagnosticar } from "../../src/modules/sla/engine/domain/diagnoseIdentity.ts";

const ref = (asOf = 5, revisao = "1", origem = "controle"): Referencia => ({
  origem,
  revisao,
  asOf,
  precisao: "ms",
  fusoDeclarado: "UTC",
});

function rep(id: string, dados: Partial<RepresentacaoHistorica> = {}): RepresentacaoHistorica {
  return {
    solicitacao: "P",
    registro: "reg-" + id,
    representacao: "rep-" + id,
    status: "5",
    assinatura: "conteudo-" + id,
    disponibilidade: ref(),
    ...dados,
  };
}

function entrada(
  representacoes: RepresentacaoHistorica[],
  corte = ref(10),
  autoridadeDePrevalencia?: string,
): EntradaDiagnostico {
  return {
    solicitacao: "P",
    corte,
    representacoes,
    ...(autoridadeDePrevalencia === undefined ? {} : { autoridadeDePrevalencia }),
  };
}

function avaliar(x: EntradaDiagnostico) {
  const r = diagnosticar(x);
  if (!r.ok) throw new Error(r.motivo);
  return r.valor;
}

const tipos = (achados: readonly AchadoDeIdentidade[]) => achados.map((a) => a.tipo);

it("ID-01 mesmo Status literal em registros distintos não prova mesmo acontecimento", () => {
  const a = rep("a", { status: "5" });
  const b = rep("b", { status: "5" });
  const d = avaliar(entrada([a, b]));
  expect(d.representacoes.map((r) => r.status)).toEqual(["5", "5"]);
  expect(tipos(d.achados)).toContain("identidade-insuficiente");
  expect(tipos(d.achados).some((t) => t.startsWith("mesmo-acontecimento"))).toBe(false);
});

it("ID-02 Status 5 e 6 permanecem identidades distintas, sem alias", () => {
  const a = rep("a", { status: "5", assinatura: "igual" });
  const b = rep("b", { status: "6", assinatura: "igual" });
  const d = avaliar(entrada([a, b]));
  expect(d.representacoes.map((r) => r.status)).toEqual(["5", "6"]);
  // Conteúdo igual produz equivalência, nunca identidade de acontecimento.
  expect(tipos(d.achados)).toEqual(["equivalente"]);
});

it("ID-03 mesmo conteúdo em acontecimentos comprovadamente distintos", () => {
  const a = rep("a", { acontecimento: "ato-1", assinatura: "igual" });
  const b = rep("b", { acontecimento: "ato-2", assinatura: "igual" });
  expect(tipos(avaliar(entrada([a, b])).achados)).toEqual(["equivalente"]);
});

it("ID-03b ciclos distintos não são comparados como o mesmo acontecimento", () => {
  const a = rep("a", { ciclo: "C1", acontecimento: "ato-1", assinatura: "igual" });
  const b = rep("b", { ciclo: "C2", acontecimento: "ato-1", assinatura: "igual" });
  const d = avaliar(entrada([a, b]));
  expect(tipos(d.achados)).toContain("ciclos-distintos");
  expect(tipos(d.achados)).not.toContain("mesmo-acontecimento-equivalente");
});

it("ID-04 repetição comprovada da mesma representação", () => {
  const a = rep("a");
  expect(tipos(avaliar(entrada([a, a])).achados)).toContain("repetida");
});

it("ID-05 mesmo acontecimento demonstrado com representações equivalentes", () => {
  const a = rep("a", { acontecimento: "ato-1", assinatura: "igual" });
  const b = rep("b", { acontecimento: "ato-1", assinatura: "igual" });
  expect(tipos(avaliar(entrada([a, b])).achados)).toEqual(["mesmo-acontecimento-equivalente"]);
});

it("ID-06 mesmo acontecimento demonstrado com conteúdos incompatíveis", () => {
  const a = rep("a", { acontecimento: "ato-1", assinatura: "um" });
  const b = rep("b", { acontecimento: "ato-1", assinatura: "outro" });
  const d = avaliar(entrada([a, b]));
  expect(tipos(d.achados)).toContain("mesmo-acontecimento-incompativel");
  expect(d.estado).toBe("divergente");
});

it("ID-07 identidade de acontecimento não demonstrada", () => {
  const d = avaliar(entrada([rep("a"), rep("b")]));
  expect(tipos(d.achados)).toEqual(["identidade-insuficiente"]);
  expect(d.estado).toBe("insuficiente");
});

it("ID-08 revisões incompatíveis sem autoridade de prevalência", () => {
  const a = rep("a", { acontecimento: "ato-1", revisao: ref(5, "r1") });
  const b = rep("b", { acontecimento: "ato-1", revisao: ref(5, "r2") });
  const achado = avaliar(entrada([a, b])).achados.find((x) => x.tipo === "revisao-sem-prevalencia");
  expect(achado).toEqual({
    tipo: "revisao-sem-prevalencia",
    registros: ["reg-a", "reg-b"],
    revisoes: [ref(5, "r1"), ref(5, "r2")],
  });
  expect(achado && "autoridadeDeclarada" in achado).toBe(false);
});

it("ID-09 maior revisão ou maior asOf não elege vencedor", () => {
  const a = rep("a", { acontecimento: "ato-1", revisao: ref(9, "r9") });
  const b = rep("b", { acontecimento: "ato-1", revisao: ref(1, "r1") });
  const direto = avaliar(entrada([a, b])).achados.find((x) => x.tipo === "revisao-sem-prevalencia");
  const inverso = avaliar(entrada([b, a])).achados.find(
    (x) => x.tipo === "revisao-sem-prevalencia",
  );
  expect(direto).toEqual(inverso);
  // As revisões acompanham seus registros; não há campo de vencedor.
  expect(direto).toMatchObject({
    registros: ["reg-a", "reg-b"],
    revisoes: [ref(9, "r9"), ref(1, "r1")],
  });
  expect(direto && "vencedor" in direto).toBe(false);
});

it("ID-10 informação futura não modifica o conhecimento atual", () => {
  const atual = [rep("a"), rep("b", { acontecimento: "ato-1", assinatura: "conteudo-a" })];
  const base = avaliar(entrada(atual, ref(10)));
  const futura = rep("f", { disponibilidade: ref(11, "r2") });
  const comFutura = avaliar(entrada([...atual, futura], ref(10)));
  expect(comFutura.representacoes).toEqual(base.representacoes);
  expect(comFutura.achados).toEqual(base.achados);
  expect(comFutura.estado).toBe(base.estado);
  expect(comFutura.excluidas).toEqual(["reg-f"]);
});

it("ID-11 colisão ou ambiguidade de identificadores", () => {
  const a = rep("a", { registro: "X", representacao: "R1" });
  const b = rep("b", { registro: "X", representacao: "R2" });
  const c = rep("c", { registro: "Y", representacao: "R1" });
  const d = rep("d", { registro: "Z", representacao: "Z" });
  const colisoes = avaliar(entrada([a, b, c, d])).achados.filter((x) => x.tipo === "colisao");
  expect(colisoes).toContainEqual({ tipo: "colisao", identificador: "X", usos: ["R1", "R2"] });
  expect(colisoes).toContainEqual({ tipo: "colisao", identificador: "R1", usos: ["X", "Y"] });
  expect(colisoes).toContainEqual({
    tipo: "colisao",
    identificador: "Z",
    usos: ["registro", "representacao"],
  });
});

it("ID-11b mesmo acontecimento em ciclos diferentes é colisão de identificador", () => {
  const a = rep("a", { ciclo: "C1", acontecimento: "E" });
  const b = rep("b", { ciclo: "C2", acontecimento: "E" });
  expect(avaliar(entrada([a, b])).achados).toContainEqual({
    tipo: "colisao",
    identificador: "E",
    usos: ["P|C1", "P|C2"],
  });
});

it("ID-12 proveniência preservada e nenhuma identidade fabricada", () => {
  const a = rep("a", { instanteEfetivo: 3, instanteDeRegistro: 4, revisao: ref(5, "r1") });
  const b = rep("b", { acontecimento: "ato-1", status: "6" });
  const d = avaliar(entrada([a, b]));
  expect(d.representacoes).toEqual([a, b]);
  expect(d.representacoes[0]?.acontecimento).toBeUndefined();
  expect(d.representacoes.map((r) => r.revisao?.revisao ?? null)).toEqual(["r1", null]);
  expect("identidadeCanonica" in d).toBe(false);
});

it("ID-12b determinismo, permutação e imutabilidade", () => {
  const a = rep("a", { acontecimento: "ato-1", revisao: ref(5, "r1") });
  const b = rep("b", { acontecimento: "ato-1", revisao: ref(5, "r2") });
  const entradaOriginal = entrada([a, b]);
  const copia = structuredClone(entradaOriginal);
  const k = avaliar(entradaOriginal);
  expect(avaliar(entradaOriginal)).toEqual(k);
  // A ordem das representações é preservada; o diagnóstico é invariante.
  expect({
    estado: avaliar(entrada([b, a])).estado,
    achados: avaliar(entrada([b, a])).achados,
  }).toEqual({ estado: k.estado, achados: k.achados });
  expect(entradaOriginal).toEqual(copia);
});

it("ID-12c entrada inválida não produz diagnóstico", () => {
  expect(
    diagnosticar({
      solicitacao: "P",
      corte: ref(),
      representacoes: [rep("a", { solicitacao: "Q" })],
    }).ok,
  ).toBe(false);
  expect(
    diagnosticar({
      solicitacao: "P",
      corte: ref(),
      representacoes: [
        rep("a", {
          disponibilidade: {
            origem: "",
            revisao: "1",
            asOf: 5,
            precisao: "ms",
            fusoDeclarado: "UTC",
          },
        }),
      ],
    }).ok,
  ).toBe(false);
});
