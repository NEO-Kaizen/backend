import { janela, type Janela, type Operacao } from "../contracts/foundation.ts";

type Conjunto = readonly Janela[];
type Resultado = Operacao<Conjunto>;

function comparar(a: number, b: number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function normalizar(janelas: unknown): Resultado {
  if (!Array.isArray(janelas)) return { ok: false, motivo: "lista inválida" };
  const copia: Janela[] = [];
  for (let posicao = 0; posicao < janelas.length; posicao++) {
    const item = janela(janelas[posicao]);
    if (!item.ok) return { ...item, posicao };
    copia.push(item.valor);
  }
  copia.sort((a, b) => comparar(a.inicio, b.inicio) || comparar(a.fim, b.fim));
  const saida: Janela[] = [];
  for (const atual of copia) {
    if (atual.inicio === atual.fim) continue;
    const ultima = saida.at(-1);
    if (!ultima || atual.inicio > ultima.fim) {
      saida.push(atual);
    } else if (atual.fim > ultima.fim) {
      const fusao = janela({ inicio: ultima.inicio, fim: atual.fim });
      if (!fusao.ok) return fusao;
      saida[saida.length - 1] = fusao.valor;
    }
  }
  return { ok: true, valor: Object.freeze(saida) };
}

function combinar(
  esquerda: unknown,
  direita: unknown,
  calcular: (a: Conjunto, b: Conjunto) => Resultado,
): Resultado {
  const a = normalizar(esquerda);
  if (!a.ok) return { ...a, lado: "esquerda" };
  const b = normalizar(direita);
  if (!b.ok) return { ...b, lado: "direita" };
  return calcular(a.valor, b.valor);
}

export function unir(esquerda: unknown, direita: unknown): Resultado {
  return combinar(esquerda, direita, (a, b) => normalizar([...a, ...b]));
}

export function intersectar(esquerda: unknown, direita: unknown): Resultado {
  return combinar(esquerda, direita, (a, b) => {
    const saida: Janela[] = [];
    let i = 0;
    let j = 0;
    while (true) {
      const x = a[i];
      const y = b[j];
      if (!x || !y) break;
      const inicio = Math.max(x.inicio, y.inicio);
      const fim = Math.min(x.fim, y.fim);
      if (inicio < fim) saida.push(Object.freeze({ inicio, fim }));
      if (x.fim <= y.fim) i++;
      if (y.fim <= x.fim) j++;
    }
    return { ok: true, valor: Object.freeze(saida) };
  });
}

export function subtrair(esquerda: unknown, direita: unknown): Resultado {
  return combinar(esquerda, direita, (a, b) => {
    const saida: Janela[] = [];
    let j = 0;
    for (const x of a) {
      let inicio = x.inicio;
      while (true) {
        const corte = b[j];
        if (!corte || corte.inicio >= x.fim) break;
        if (corte.fim <= inicio) {
          j++;
          continue;
        }
        if (inicio < corte.inicio) saida.push(Object.freeze({ inicio, fim: corte.inicio }));
        inicio = Math.max(inicio, corte.fim);
        // Um corte pode alcançar a próxima janela esquerda.
        if (inicio >= x.fim) break;
        j++;
      }
      if (inicio < x.fim) saida.push(Object.freeze({ inicio, fim: x.fim }));
    }
    return { ok: true, valor: Object.freeze(saida) };
  });
}
