import { expect, it } from "vitest";
import type { Janela, Operacao } from "../../src/modules/sla/engine/contracts/foundation.ts";
import {
  intersectar,
  normalizar,
  subtrair,
  unir,
} from "../../src/modules/sla/engine/domain/intervals.ts";

const j = (inicio: number, fim: number): Janela => ({ inicio, fim });
type Lista = readonly Janela[];
function valor(op: Operacao<Lista>): Lista {
  if (!op.ok) throw new Error(op.motivo);
  return op.valor;
}

it("normaliza uma cópia, preserva os fatos e congela a saída", () => {
  const dados = [j(5, 6), j(1, 4), j(3, 5), j(8, 9), j(1, 4), j(2, 2), j(2, 3)];
  const original = structuredClone(dados);
  const saida = valor(normalizar(dados));
  expect(saida).toEqual([j(1, 6), j(8, 9)]);
  expect(dados).toEqual(original);
  expect(Object.isFrozen(saida)).toBe(true);
  expect(saida.every(Object.isFrozen)).toBe(true);
  dados[3] = j(0, 9);
  expect(saida).toEqual([j(1, 6), j(8, 9)]);
});

it("respeita extremos semiabertos e exclusões atravessando lacunas", () => {
  const a = [j(1, 4)];
  const b = [j(4, 7)];
  expect(valor(intersectar(a, b))).toEqual([]);
  expect(valor(unir(a, b))).toEqual([j(1, 7)]);
  expect(valor(subtrair(a, b))).toEqual(a);
  expect(valor(subtrair([j(0, 10)], [j(1, 3), j(2, 4), j(6, 8)]))).toEqual([
    j(0, 1),
    j(4, 6),
    j(8, 10),
  ]);
  expect(valor(subtrair([j(-5, -2), j(0, 5)], [j(-3, 2)]))).toEqual([j(-5, -3), j(2, 5)]);
  expect(valor(normalizar([j(2, 2)]))).toEqual([]);
});

it("identifica lado e posição mesmo com outro operando vazio", () => {
  for (const posicao of [0, 1, 2]) {
    const lista = [j(0, 0), j(1, 2), j(3, 5)];
    lista[posicao] = j(5, 4);
    expect(normalizar(lista)).toMatchObject({ ok: false, posicao, motivo: "janela invertida" });
    for (const op of [unir, intersectar, subtrair]) {
      expect(op(lista, [])).toMatchObject({ ok: false, lado: "esquerda", posicao });
      expect(op([], lista)).toMatchObject({ ok: false, lado: "direita", posicao });
    }
  }
  for (const x of [null, {}, [undefined], [j(NaN, NaN)], Array(1)]) {
    expect(normalizar(x).ok).toBe(false);
  }
});

it("revalida a amplitude após fusão e ordena extremos distantes", () => {
  const m = Number.MAX_SAFE_INTEGER;
  expect(unir([j(-m, 0)], [j(0, 1)])).toEqual({ ok: false, motivo: "diferença insegura" });
  expect(valor(normalizar([j(m - 1, m), j(-m, -m + 1)]))).toEqual([j(-m, -m + 1), j(m - 1, m)]);
});

// Oráculo por células inteiras. Cada bit representa [p,p+1).
const pontos = [-2, -1, 0, 1];
const conjuntos = Array.from({ length: 2 ** pontos.length }, (_, mask) =>
  Object.freeze(pontos.filter((_, k) => mask & (1 << k)).map((p) => Object.freeze(j(p, p + 1)))),
);
function conferir(xs: Lista, esperado: number) {
  let anterior = -Infinity;
  for (const { inicio, fim } of xs) {
    if (!(
      Number.isInteger(inicio) &&
      Number.isInteger(fim) &&
      inicio >= -2 &&
      fim <= 2 &&
      anterior < inicio &&
      inicio < fim
    ))
      throw new Error("forma não canônica");
    anterior = fim;
  }
  const bits = pontos.reduce(
    (acc, p, k) => (xs.some((x) => x.inicio <= p && p < x.fim) ? acc | (1 << k) : acc),
    0,
  );
  expect(bits).toBe(esperado);
}

it("compara todo par com a pertinência independente e verifica identidades", () => {
  for (const [i, a] of conjuntos.entries()) {
    const n = valor(normalizar(a));
    conferir(n, i);
    expect(valor(normalizar(n))).toEqual(n);
    expect(valor(normalizar([...a].reverse()))).toEqual(n);
    expect(valor(normalizar(a))).toEqual(n);
    for (const [k, b] of conjuntos.entries()) {
      const u = valor(unir(a, b));
      const c = valor(intersectar(a, b));
      const d = valor(subtrair(a, b));
      conferir(u, i | k);
      conferir(c, i & k);
      conferir(d, i & ~k);
      expect(valor(unir(b, a))).toEqual(u);
      expect(valor(intersectar(b, a))).toEqual(c);
      expect(d.every((x) => b.every((y) => x.fim <= y.inicio || y.fim <= x.inicio))).toBe(true);
      expect([...c, ...d].reduce((s, x) => s + (x.fim - x.inicio), 0)).toBe(a.length);
    }
  }
});

it("verifica associatividade de união e interseção sobre todos os trios", () => {
  for (const a of conjuntos)
    for (const b of conjuntos)
      for (const c of conjuntos) {
        for (const op of [unir, intersectar]) {
          expect(valor(op(valor(op(a, b)), c))).toEqual(valor(op(a, valor(op(b, c)))));
        }
      }
});
