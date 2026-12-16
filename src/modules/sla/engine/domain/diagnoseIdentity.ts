import { instante, referencia, type Operacao, type Referencia } from "../contracts/foundation.ts";
import type {
  AchadoDeIdentidade,
  DiagnosticoDeIdentidade,
  EntradaDiagnostico,
  RepresentacaoHistorica,
} from "../contracts/identityDiagnosis.ts";

function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function representacaoValida(x: unknown, solicitacao: string): x is RepresentacaoHistorica {
  if (!objeto(x)) return false;
  return (
    texto(x.solicitacao) &&
    x.solicitacao === solicitacao &&
    (x.ciclo === undefined || texto(x.ciclo)) &&
    texto(x.registro) &&
    texto(x.representacao) &&
    (x.acontecimento === undefined || texto(x.acontecimento)) &&
    (x.revisao === undefined || referencia(x.revisao)) &&
    texto(x.status) &&
    texto(x.assinatura) &&
    (x.instanteEfetivo === undefined || instante(x.instanteEfetivo)) &&
    (x.instanteDeRegistro === undefined || instante(x.instanteDeRegistro)) &&
    referencia(x.disponibilidade)
  );
}

const chaveRevisao = (r: Referencia) =>
  JSON.stringify([r.origem, r.revisao, r.asOf, r.precisao, r.fusoDeclarado]);

const chaveRepresentacao = (r: RepresentacaoHistorica) => r.registro + "\u0000" + r.representacao;

function par(a: RepresentacaoHistorica, b: RepresentacaoHistorica) {
  return chaveRepresentacao(a) <= chaveRepresentacao(b) ? ([a, b] as const) : ([b, a] as const);
}

function acrescentar(m: Map<string, Set<string>>, chave: string, uso: string) {
  const usos = m.get(chave) ?? new Set<string>();
  usos.add(uso);
  m.set(chave, usos);
}

/**
 * Diagnostica representações históricas sem eleger vencedor, sem consolidar
 * revisões e sem fabricar identidade canônica. Igualdade de assinatura é
 * equivalência de conteúdo, não identidade de acontecimento.
 */
export function diagnosticar(entrada: EntradaDiagnostico): Operacao<DiagnosticoDeIdentidade> {
  if (
    !objeto(entrada) ||
    !texto(entrada.solicitacao) ||
    !referencia(entrada.corte) ||
    !Array.isArray(entrada.representacoes) ||
    (entrada.autoridadeDePrevalencia !== undefined && !texto(entrada.autoridadeDePrevalencia))
  ) {
    return { ok: false, motivo: "entrada de diagnóstico inválida" };
  }
  for (const r of entrada.representacoes) {
    if (!representacaoValida(r, entrada.solicitacao)) {
      return { ok: false, motivo: "representação histórica inválida" };
    }
  }
  const excluidas = entrada.representacoes
    .filter((r) => r.disponibilidade.asOf > entrada.corte.asOf)
    .map((r) => r.registro)
    .sort();
  const representacoes = entrada.representacoes.filter(
    (r) => r.disponibilidade.asOf <= entrada.corte.asOf,
  );

  const achados: AchadoDeIdentidade[] = [];
  for (let i = 0; i < representacoes.length; i++) {
    for (let j = i + 1; j < representacoes.length; j++) {
      const [a, b] = par(representacoes[i]!, representacoes[j]!);
      const registros = [a.registro, b.registro] as const;
      if (a.representacao === b.representacao) {
        if (a.registro === b.registro) achados.push({ tipo: "repetida", registros });
      } else if (a.ciclo !== undefined && b.ciclo !== undefined && a.ciclo !== b.ciclo) {
        achados.push({ tipo: "ciclos-distintos", registros });
      } else if (
        a.acontecimento !== undefined &&
        b.acontecimento !== undefined &&
        a.acontecimento === b.acontecimento
      ) {
        achados.push({
          tipo:
            a.assinatura === b.assinatura
              ? "mesmo-acontecimento-equivalente"
              : "mesmo-acontecimento-incompativel",
          registros,
        });
      } else if (a.assinatura === b.assinatura) {
        achados.push({ tipo: "equivalente", registros });
      } else if (a.acontecimento === undefined || b.acontecimento === undefined) {
        achados.push({ tipo: "identidade-insuficiente", registros });
      } else {
        achados.push({ tipo: "distinta", registros });
      }
      if (a.revisao && b.revisao && chaveRevisao(a.revisao) !== chaveRevisao(b.revisao)) {
        achados.push({
          tipo: "revisao-sem-prevalencia",
          registros,
          revisoes: [a.revisao, b.revisao],
          ...(entrada.autoridadeDePrevalencia === undefined
            ? {}
            : { autoridadeDeclarada: entrada.autoridadeDePrevalencia }),
        });
      }
    }
  }

  const porRegistro = new Map<string, Set<string>>();
  const porRepresentacao = new Map<string, Set<string>>();
  const porAcontecimento = new Map<string, Set<string>>();
  for (const r of representacoes) {
    acrescentar(porRegistro, r.registro, r.representacao);
    acrescentar(porRepresentacao, r.representacao, r.registro);
    if (r.acontecimento !== undefined) {
      acrescentar(porAcontecimento, r.acontecimento, r.solicitacao + "|" + (r.ciclo ?? ""));
    }
  }
  for (const [identificador, usos] of porRegistro) {
    if (usos.size > 1) achados.push({ tipo: "colisao", identificador, usos: [...usos].sort() });
  }
  for (const [identificador, usos] of porRepresentacao) {
    if (usos.size > 1) achados.push({ tipo: "colisao", identificador, usos: [...usos].sort() });
  }
  for (const [identificador, usos] of porAcontecimento) {
    if (usos.size > 1) achados.push({ tipo: "colisao", identificador, usos: [...usos].sort() });
  }
  for (const identificador of porRegistro.keys()) {
    if (porRepresentacao.has(identificador)) {
      achados.push({ tipo: "colisao", identificador, usos: ["registro", "representacao"] });
    }
  }

  const chaveAchado = (a: AchadoDeIdentidade) =>
    a.tipo === "colisao"
      ? [a.tipo, a.identificador, a.usos.join(",")].join("|")
      : [a.tipo, a.registros[0], a.registros[1]].join("|");
  achados.sort((x, y) =>
    chaveAchado(x) < chaveAchado(y) ? -1 : chaveAchado(x) > chaveAchado(y) ? 1 : 0,
  );

  const tipos = new Set(achados.map((a) => a.tipo));
  let estado: DiagnosticoDeIdentidade["estado"];
  if (!representacoes.length) estado = "ausente";
  else if (achados.length && [...tipos].every((t) => t === "identidade-insuficiente"))
    estado = "insuficiente";
  else if (tipos.has("mesmo-acontecimento-incompativel") || tipos.has("colisao"))
    estado = "divergente";
  else if (
    tipos.has("identidade-insuficiente") ||
    tipos.has("revisao-sem-prevalencia") ||
    tipos.has("ciclos-distintos")
  )
    estado = "parcial";
  else estado = "determinado";

  return {
    ok: true,
    valor: {
      solicitacao: entrada.solicitacao,
      corte: entrada.corte,
      estado,
      representacoes,
      achados,
      excluidas,
    },
  };
}
