import {
  janela,
  somarDuracoes,
  type Conhecimento,
  type Fato,
  type Operacao,
} from "../contracts/foundation.ts";
import {
  erroDeEstrutura,
  type EntradaMedida,
  type Fonte,
  type Janelas,
  type Medida,
  type Serie,
  type Sustentacao,
  type Vinculo,
} from "../contracts/temporalMeasure.ts";
import { intersectar, normalizar, subtrair } from "./intervals.ts";

type Resultado = Operacao<Conhecimento<Medida>>;
const papeis = ["ativos", "uteis", "suspensos"] as const;

function obter(x: Fonte): Fato<Serie> | undefined {
  if (x.estado === "determinado") return x.valor;
  if (x.estado === "parcial") return x.parcela;
  return undefined;
}

function contem(xs: Janelas, t: number, pontos?: readonly number[]): boolean {
  return xs.some((x) => x.inicio <= t && t < x.fim) || !!pontos?.includes(t);
}

function insuficiente(motivo: string): Resultado {
  return { ok: true, valor: { estado: "insuficiente", lacunas: [motivo] } };
}

function divergente(a: string, b: string): Resultado {
  return { ok: true, valor: { estado: "divergente", evidencias: [a, b] } };
}

type Parte = { id: string; regiao: Janelas };
type Grupo = { grupo: string; procedencia: string; partes: Parte[] };

function demonstrar(g: Grupo, ponto?: number): Operacao<Sustentacao> {
  const { grupo, procedencia, partes } = g;
  const ids = partes.map((p) => p.id);
  if (ponto !== undefined) {
    // Cada parte já passou pela verificação explícita de aplicabilidade.
    return {
      ok: true,
      valor: {
        grupo,
        procedencia,
        ids,
        ponto,
        regiao: [],
        suficientes: ids,
        dispensaveis: ids.length > 1 ? ids : [],
      },
    };
  }
  const uniao = normalizar(partes.flatMap((p) => p.regiao));
  if (!uniao.ok) return uniao;
  const regiao = uniao.valor;
  const suficientes: string[] = [];
  const dispensaveis: string[] = [];
  for (const parte of partes) {
    const falta = subtrair(regiao, parte.regiao);
    if (!falta.ok) return falta;
    if (!falta.valor.length) suficientes.push(parte.id);
    // A remoção é individual. Duas cópias podem ser dispensáveis, nunca ambas de uma vez.
    const outras = partes.filter((p) => p !== parte).flatMap((p) => p.regiao);
    const exclusiva = subtrair(parte.regiao, outras);
    if (!exclusiva.ok) return exclusiva;
    if (!exclusiva.valor.length) dispensaveis.push(parte.id);
  }
  return { ok: true, valor: { grupo, procedencia, ids, regiao, suficientes, dispensaveis } };
}

type Trilha = Pick<Medida["proveniencia"], "alternativas" | "redundantes" | "exteriores">;

function classificar(vinculos: Vinculo[], base: Janelas, ponto?: number): Operacao<Trilha> {
  const grupos = new Map<string, Grupo>();
  const exteriores: string[] = [];
  for (const v of vinculos) {
    let regiao: Janelas = [];
    if (ponto === undefined) {
      const recorte = intersectar(base, v.abrangencia);
      if (!recorte.ok) return recorte;
      if (!recorte.valor.length) {
        exteriores.push(v.id);
        continue;
      }
      regiao = recorte.valor;
    }
    const chave = JSON.stringify([v.grupo, v.procedencia]);
    const g: Grupo = grupos.get(chave) ?? {
      grupo: v.grupo,
      procedencia: v.procedencia,
      partes: [],
    };
    g.partes.push({ id: v.id, regiao });
    grupos.set(chave, g);
  }

  const provas: Sustentacao[] = [];
  for (const g of grupos.values()) {
    const prova = demonstrar(g, ponto);
    if (!prova.ok) return prova;
    provas.push(prova.valor);
  }
  const alternativas: Sustentacao[] = [];
  const redundantes: Sustentacao[] = [];
  for (const candidata of provas) {
    let suficiente = true;
    if (ponto === undefined) {
      for (const outra of provas) {
        if (outra === candidata) continue;
        const fora = subtrair(outra.regiao, candidata.regiao);
        if (!fora.ok) return fora;
        if (fora.valor.length) {
          suficiente = false;
          break;
        }
      }
    }
    if (suficiente) alternativas.push(candidata);
    else redundantes.push(candidata);
  }
  return { ok: true, valor: { alternativas, redundantes, exteriores } };
}

export function medir(x: EntradaMedida): Resultado {
  const erro = erroDeEstrutura(x);
  if (erro) return { ok: false, motivo: erro };
  const w = janela({ inicio: x.inicioDaAnalise, fim: x.asOf });
  if (!w.ok) return w;
  const pontual = w.valor.inicio === x.asOf;
  const corte = x.referenciaDoCorte;
  const ids = new Set([corte.id.trim()]);
  const lacunas: string[] = [];
  let conflito: Resultado | undefined;
  let ausencia: Resultado | undefined;
  let dominio: Janelas = pontual ? [] : [w.valor];
  let pontoCoberto = true;

  // Validação integral de cada fonte antes de limitar a incidência ao corte.
  for (const papel of papeis) {
    const estado = x[papel];
    if (estado.estado === "divergente") conflito ??= { ok: true, valor: estado };
    if (estado.estado === "ausente") ausencia ??= { ok: true, valor: estado };
    if (estado.estado === "insuficiente") lacunas.push(...estado.lacunas);
    const f = obter(estado);
    if (!f) continue;
    if (ids.has(f.identidade.trim())) return { ok: false, motivo: "identidade repetida" };
    ids.add(f.identidade.trim());
    const s = f.conteudo;
    const fora = subtrair(s.janelas, s.cobertura);
    if (!fora.ok) return { ...fora, motivo: papel + ": " + fora.motivo };
    if (fora.valor.length) return { ok: false, motivo: papel + ": incidência fora da cobertura" };
    if (s.solicitacao !== x.solicitacao || s.ciclo !== x.ciclo) {
      conflito ??= divergente(corte.id, f.identidade);
    }
    if (estado.estado === "parcial") {
      const interna = intersectar(s.cobertura, [w.valor]);
      const externa = intersectar(estado.cobertura, [w.valor]);
      if (!interna.ok) return interna;
      if (!externa.ok) return externa;
      if (
        interna.valor.length !== externa.valor.length ||
        interna.valor.some(
          (j, i) => j.inicio !== externa.valor[i]?.inicio || j.fim !== externa.valor[i]?.fim,
        )
      ) {
        return { ok: false, motivo: papel + ": coberturas contraditórias" };
      }
      if (pontual && !contem(estado.cobertura, x.asOf)) pontoCoberto = false;
    }
    if (pontual && !contem(s.cobertura, x.asOf, s.pontos)) pontoCoberto = false;
    const comum = intersectar(dominio, s.cobertura);
    if (!comum.ok) return comum;
    dominio = comum.valor;
  }

  const ativos = obter(x.ativos);
  const uteis = obter(x.uteis);
  const suspensos = obter(x.suspensos);
  const aceitos: Vinculo[] = [];
  let idConflito: string | undefined;
  for (const v of x.vinculosDeCompatibilidade) {
    if (ids.has(v.id.trim())) return { ok: false, motivo: "identidade repetida" };
    ids.add(v.id.trim());
    const trecho = intersectar(v.abrangencia, [w.valor]);
    if (!trecho.ok) return trecho;
    if (
      v.corte !== corte.id ||
      v.asOf !== x.asOf ||
      v.solicitacao !== x.solicitacao ||
      v.ciclo !== x.ciclo ||
      v.fontes.ativos !== ativos?.identidade ||
      v.fontes.uteis !== uteis?.identidade ||
      v.fontes.suspensos !== suspensos?.identidade
    )
      continue;
    if (pontual && !contem(v.abrangencia, x.asOf, v.pontos)) continue;
    if (v.conclusao === "conflito") {
      if ((pontual || trecho.valor.length) && (idConflito === undefined || v.id < idConflito)) {
        idConflito = v.id;
      }
      continue;
    }
    aceitos.push(v);
  }

  if (conflito) return conflito;
  if (idConflito !== undefined) return divergente(corte.id, idConflito);
  if (ausencia) return ausencia;
  if (!ativos || !uteis || !suspensos) return insuficiente(lacunas.join(", "));
  if (!pontoCoberto || !aceitos.length) return insuficiente("sem suporte aplicável ao corte");

  // Ordem estável das referências e das provas, sem preferência semântica por ID.
  aceitos.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const trilha = classificar(aceitos, dominio, pontual ? x.asOf : undefined);
  if (!trilha.ok) return trilha;
  // Todas as alternativas contêm umas às outras e sustentam a mesma geometria.
  const prova = trilha.valor.alternativas[0];
  if (!prova) return insuficiente("sem região comum autonomamente sustentada");
  const cobertura = prova.regiao;
  const l = subtrair([w.valor], cobertura);
  if (!l.ok) return l;
  const a = intersectar(ativos.conteudo.janelas, cobertura);
  if (!a.ok) return a;
  const u = intersectar(a.valor, uteis.conteudo.janelas);
  if (!u.ok) return u;
  const e = subtrair(u.valor, suspensos.conteudo.janelas);
  if (!e.ok) return e;
  let total = 0;
  for (const [posicao, segmento] of e.valor.entries()) {
    const soma = somarDuracoes(total, segmento.fim - segmento.inicio);
    if (!soma.ok) return { ...soma, posicao };
    total = soma.valor;
  }
  const medida: Medida = {
    solicitacao: x.solicitacao,
    ciclo: x.ciclo,
    corte,
    cobertura,
    intervalosEfetivos: e.valor,
    duracao: total,
    lacunasTemporais: l.valor,
    proveniencia: { fontes: { ativos, uteis, suspensos }, vinculos: aceitos, ...trilha.valor },
  };
  if (!l.valor.length) return { ok: true, valor: { estado: "determinado", valor: medida } };
  const [primeira, ...resto] = cobertura;
  if (!primeira) return insuficiente("sem cobertura");
  return {
    ok: true,
    valor: {
      estado: "parcial",
      parcela: medida,
      cobertura: [primeira, ...resto],
      lacunas: ["cobertura comum incompleta"],
    },
  };
}
