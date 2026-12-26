// Instantes e durações compartilham a escala, mas não a restrição de sinal.
export type Instante = number;
export type Duracao = number;
export type Janela = Readonly<{ inicio: Instante; fim: Instante }>;
export type Referencia = Readonly<{
  origem: string;
  revisao: string;
  asOf: Instante;
  precisao: "ms";
  fusoDeclarado: string;
}>;
export type Fato<T> = Readonly<{ identidade: string; referencia: Referencia; conteudo: T }>;

type Lacunas = readonly [string, ...string[]];
export type Conhecimento<T> =
  | { readonly estado: "determinado"; readonly valor: T }
  | { readonly estado: "ausente"; readonly fonte: string }
  | { readonly estado: "insuficiente"; readonly lacunas: Lacunas }
  | { readonly estado: "divergente"; readonly evidencias: readonly [string, string] }
  | {
      readonly estado: "parcial";
      readonly parcela: T;
      readonly cobertura: readonly [Janela, ...Janela[]];
      readonly lacunas: Lacunas;
    };

/** Estados possíveis de conhecimento, derivados do contrato de Conhecimento. */
export type EstadoDeConhecimento = Conhecimento<unknown>["estado"];

export type Operacao<T> =
  | { readonly ok: true; readonly valor: T }
  | {
      readonly ok: false;
      readonly motivo: string;
      readonly posicao?: number;
      readonly lado?: "esquerda" | "direita";
    };

export function instante(x: unknown): x is Instante {
  return typeof x === "number" && Number.isSafeInteger(x);
}

export function duracao(x: unknown): x is Duracao {
  return instante(x) && x >= 0;
}

export function somarDuracoes(a: unknown, b: unknown): Operacao<Duracao> {
  if (!duracao(a) || !duracao(b) || a > Number.MAX_SAFE_INTEGER - b) {
    return { ok: false, motivo: "duração ou soma insegura" };
  }
  return { ok: true, valor: a + b };
}

export function janela(x: unknown): Operacao<Janela> {
  if (!registro(x)) return { ok: false, motivo: "janela inválida" };
  const { inicio, fim } = x;
  if (!instante(inicio) || !instante(fim)) return { ok: false, motivo: "instante inválido" };
  if (fim < inicio) return { ok: false, motivo: "janela invertida" };
  if (inicio < 0 && fim > Number.MAX_SAFE_INTEGER + inicio) {
    return { ok: false, motivo: "diferença insegura" };
  }
  return { ok: true, valor: Object.freeze({ inicio: inicio || 0, fim: fim || 0 }) };
}

function registro(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function texto(x: unknown): x is string {
  return typeof x === "string" && x.trim().length > 0;
}

export function referencia(x: unknown): x is Referencia {
  return (
    registro(x) &&
    texto(x.origem) &&
    texto(x.revisao) &&
    instante(x.asOf) &&
    x.precisao === "ms" &&
    texto(x.fusoDeclarado)
  );
}

export function fato<T>(x: unknown, validar: (v: unknown) => v is T): x is Fato<T> {
  return (
    registro(x) &&
    texto(x.identidade) &&
    referencia(x.referencia) &&
    "conteudo" in x &&
    validar(x.conteudo)
  );
}

function lacunas(x: unknown): boolean {
  return Array.isArray(x) && x.length > 0 && Array.from(x).every(texto);
}

// A composição deve demonstrar o conflito e a cobertura a partir das fontes.
export function conhecimento<T>(x: unknown, validar: (v: unknown) => v is T): x is Conhecimento<T> {
  if (!registro(x)) return false;
  switch (x.estado) {
    case "determinado":
      return "valor" in x && validar(x.valor);
    case "ausente":
      return texto(x.fonte);
    case "insuficiente":
      return lacunas(x.lacunas);
    case "divergente": {
      const ids = x.evidencias;
      return (
        Array.isArray(ids) &&
        ids.length === 2 &&
        texto(ids[0]) &&
        texto(ids[1]) &&
        ids[0].trim() !== ids[1].trim()
      );
    }
    case "parcial":
      return (
        "parcela" in x &&
        validar(x.parcela) &&
        lacunas(x.lacunas) &&
        Array.isArray(x.cobertura) &&
        x.cobertura.length > 0 &&
        Array.from(x.cobertura).every((item) => {
          const j = janela(item);
          return j.ok && j.valor.inicio < j.valor.fim;
        })
      );
    default:
      return false;
  }
}
