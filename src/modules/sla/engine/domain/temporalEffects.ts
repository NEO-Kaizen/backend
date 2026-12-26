import {
  instante,
  janela,
  referencia,
  type Janela,
  type Operacao,
} from "../contracts/foundation.ts";
import type {
  EfeitoTemporal,
  EfeitosQualificados,
  EntradaEfeitos,
  Incompatibilidade,
  ModoDeSla,
  SuspensaoQualificada,
  TrechoQualificado,
} from "../contracts/temporalEffects.ts";
import { intersectar, normalizar, subtrair } from "./intervals.ts";

const MODOS: readonly ModoDeSla[] = [
  "consume",
  "pause",
  "wait",
  "close_cycle_wait",
  "close_cycle",
  "close_terminal",
  "none",
];

function objeto(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}
function texto(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && x.trim() === x;
}
function listaDeJanelas(x: unknown): x is readonly Janela[] {
  return Array.isArray(x) && x.every((j) => janela(j).ok);
}

function trechoValido(x: unknown): x is TrechoQualificado {
  if (
    !objeto(x) ||
    !janela(x.intervalo).ok ||
    !texto(x.status) ||
    !texto(x.modo) ||
    !MODOS.includes(x.modo as ModoDeSla) ||
    !Array.isArray(x.provas) ||
    !x.provas.every(texto) ||
    !objeto(x.classificacao)
  )
    return false;
  const c = x.classificacao;
  return texto(c.etapa) && (c.contexto === null || texto(c.contexto));
}

function suspensaoValida(x: unknown): x is SuspensaoQualificada {
  if (
    !objeto(x) ||
    !texto(x.identidade) ||
    !janela(x.intervalo).ok ||
    !texto(x.motivo) ||
    !referencia(x.referencia) ||
    !["ledger-manual", "status", "outra"].includes(x.origem as string)
  )
    return false;
  return (
    (x.ciclo === undefined || texto(x.ciclo)) &&
    (x.autoridade === undefined || texto(x.autoridade)) &&
    (x.aberta === undefined || typeof x.aberta === "boolean") &&
    (x.conhecidaAte === undefined || instante(x.conhecidaAte))
  );
}

function uniao(js: readonly Janela[]): Operacao<readonly Janela[]> {
  return normalizar(js);
}
function recorte(js: readonly Janela[], alvo: Janela): Operacao<readonly Janela[]> {
  return intersectar(js, [alvo]);
}
function diferenca(a: readonly Janela[], b: readonly Janela[]): Operacao<readonly Janela[]> {
  return subtrair(a, b);
}

/**
 * Produz efeitos temporais qualificados a partir de trechos de ocupação, modos,
 * suspensões e janela de ciclo. Não calcula duração útil, consumo, atraso ou
 * avaliação; não consome o calendário de FND-013.
 *
 * A tabela de efeitos por modo deriva de SLA-ARQ-DET-010-MOTOR M2–M4/L39 e é
 * referência documental sujeita à autoridade de Produto.
 */
export function produzirEfeitos(entrada: EntradaEfeitos): Operacao<EfeitosQualificados> {
  if (!objeto(entrada) || !referencia(entrada.corte) || !Array.isArray(entrada.trechos)) {
    return { ok: false, motivo: "entrada de efeitos inválida" };
  }
  const w = janela(entrada.janela);
  if (!w.ok) return w;
  if (
    entrada.ciclo !== undefined &&
    (!objeto(entrada.ciclo) || !texto(entrada.ciclo.identidade) || !janela(entrada.ciclo.janela).ok)
  ) {
    return { ok: false, motivo: "janela de ciclo inválida" };
  }
  if (
    entrada.coberturaDeSuspensoes !== undefined &&
    !listaDeJanelas(entrada.coberturaDeSuspensoes)
  ) {
    return { ok: false, motivo: "cobertura de suspensões inválida" };
  }
  for (const t of entrada.trechos)
    if (!trechoValido(t)) return { ok: false, motivo: "trecho inválido" };
  for (const s of entrada.suspensoes ?? []) {
    if (!suspensaoValida(s)) return { ok: false, motivo: "suspensão inválida" };
  }

  // Compatibilidade de ocupação: a trajetória é univalente no tempo. Sobreposições
  // concordantes são legítimas; modo/classificação incompatíveis comprometem os
  // efeitos da região; Status distinto com mesma classificação é insuficiência.
  const assinatura = (c: TrechoQualificado["classificacao"]) =>
    JSON.stringify([c.etapa, c.contexto]);
  const interseccao = (a: Janela, b: Janela): Janela | undefined => {
    const inicio = Math.max(a.inicio, b.inicio);
    const fim = Math.min(a.fim, b.fim);
    return inicio < fim ? { inicio, fim } : undefined;
  };
  const incompatibilidades: Incompatibilidade[] = [];
  const regioesBrutas: Janela[] = [];
  for (let i = 0; i < entrada.trechos.length; i++) {
    for (let j = i + 1; j < entrada.trechos.length; j++) {
      const [x, y] =
        entrada.trechos[i]!.identidade <= entrada.trechos[j]!.identidade
          ? ([entrada.trechos[i]!, entrada.trechos[j]!] as const)
          : ([entrada.trechos[j]!, entrada.trechos[i]!] as const);
      const regiao = interseccao(x.intervalo, y.intervalo);
      if (!regiao) continue;
      const registros = [x.identidade, y.identidade] as const;
      if (
        x.modo === y.modo &&
        assinatura(x.classificacao) === assinatura(y.classificacao) &&
        x.status === y.status
      )
        continue;
      if (x.modo !== y.modo) {
        incompatibilidades.push({
          tipo: "modo",
          registros,
          regiao,
          efeitosComprometidos: ["atividade", "pausa"],
        });
        regioesBrutas.push(regiao);
      } else if (assinatura(x.classificacao) !== assinatura(y.classificacao)) {
        incompatibilidades.push({
          tipo: "classificacao",
          registros,
          regiao,
          efeitosComprometidos: ["atividade"],
        });
        regioesBrutas.push(regiao);
      } else {
        incompatibilidades.push({
          tipo: "identidade",
          registros,
          regiao,
          efeitosComprometidos: [],
        });
      }
    }
  }
  incompatibilidades.sort((a, b) => {
    const ka = [a.tipo, a.registros[0], a.registros[1], a.regiao.inicio, a.regiao.fim].join("|");
    const kb = [b.tipo, b.registros[0], b.registros[1], b.regiao.inicio, b.regiao.fim].join("|");
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
  const conflitos = uniao(regioesBrutas);
  if (!conflitos.ok) return conflitos;

  const atividade: Janela[] = [];
  const pausa: Janela[] = [];
  const espera: Janela[] = [];
  const cobertura: Janela[] = [];
  const encerramentos: EfeitoTemporal[] = [];
  const modos = new Set<ModoDeSla>();
  const cicloId = entrada.ciclo?.identidade;

  for (const t of entrada.trechos) {
    const rec = recorte([t.intervalo], w.valor);
    if (!rec.ok) return rec;
    if (!rec.valor.length) continue;
    modos.add(t.modo);
    cobertura.push(...rec.valor);
    const primeiro = rec.valor[0]!;
    switch (t.modo) {
      case "consume":
        atividade.push(...rec.valor);
        break;
      case "pause":
        pausa.push(...rec.valor);
        break;
      case "wait":
        espera.push(...rec.valor);
        break;
      case "close_cycle_wait":
        espera.push(...rec.valor);
        encerramentos.push({
          tipo: "encerramento-ciclo",
          intervalo: primeiro,
          modo: t.modo,
          fontes: t.provas,
          ...(cicloId === undefined ? {} : { ciclo: cicloId }),
        });
        break;
      case "close_cycle":
        encerramentos.push({
          tipo: "encerramento-ciclo",
          intervalo: primeiro,
          modo: t.modo,
          fontes: t.provas,
          ...(cicloId === undefined ? {} : { ciclo: cicloId }),
        });
        break;
      case "close_terminal":
        encerramentos.push({
          tipo: "encerramento-terminal",
          intervalo: primeiro,
          modo: t.modo,
          fontes: t.provas,
          ...(cicloId === undefined ? {} : { ciclo: cicloId }),
        });
        break;
      case "none":
        break;
    }
  }

  const naoQualificado: string[] = [];
  const suspensoesBrutas: Janela[] = [];
  const idsAplicados: string[] = [];
  for (const s of entrada.suspensoes ?? []) {
    if (s.referencia.asOf > entrada.corte.asOf) {
      naoQualificado.push("futura:" + s.identidade);
      continue;
    }
    if (entrada.ciclo !== undefined && s.ciclo !== entrada.ciclo.identidade) {
      naoQualificado.push(
        (s.ciclo === undefined ? "ciclo-nao-qualificado:" : "ciclo-incompativel:") + s.identidade,
      );
      continue;
    }
    let fim = s.intervalo.fim;
    if (s.aberta) {
      if (s.conhecidaAte === undefined) {
        naoQualificado.push("aberta-sem-continuidade:" + s.identidade);
        continue;
      }
      fim = Math.min(s.conhecidaAte, entrada.corte.asOf, s.intervalo.fim);
      if (fim <= s.intervalo.inicio) {
        naoQualificado.push("aberta-sem-intervalo:" + s.identidade);
        continue;
      }
    }
    const rec = recorte([{ inicio: s.intervalo.inicio, fim }], w.valor);
    if (!rec.ok) return rec;
    if (!rec.valor.length) continue;
    suspensoesBrutas.push(...rec.valor);
    idsAplicados.push(s.identidade);
  }

  const atestada =
    entrada.coberturaDeSuspensoes === undefined
      ? { ok: true as const, valor: [] as readonly Janela[] }
      : uniao(entrada.coberturaDeSuspensoes);
  if (!atestada.ok) return atestada;
  const faltaSuspensao = diferenca([w.valor], atestada.valor);
  if (!faltaSuspensao.ok) return faltaSuspensao;
  if (faltaSuspensao.valor.length) naoQualificado.push("cobertura-de-suspensoes-nao-comprovada");

  const ativBruta = uniao(atividade);
  if (!ativBruta.ok) return ativBruta;
  const ativ = diferenca(ativBruta.valor, conflitos.valor);
  if (!ativ.ok) return ativ;
  const susp = uniao(suspensoesBrutas);
  if (!susp.ok) return susp;
  const efetiva = diferenca(ativ.valor, susp.valor);
  if (!efetiva.ok) return efetiva;
  const pausBruta = uniao(pausa);
  if (!pausBruta.ok) return pausBruta;
  const paus = diferenca(pausBruta.valor, conflitos.valor);
  if (!paus.ok) return paus;
  const espBruta = uniao(espera);
  if (!espBruta.ok) return espBruta;
  const esp = diferenca(espBruta.valor, conflitos.valor);
  if (!esp.ok) return esp;
  const cob = uniao(cobertura);
  if (!cob.ok) return cob;
  const faltante = diferenca([w.valor], cob.valor);
  if (!faltante.ok) return faltante;

  const encerramentosFinais = encerramentos.filter((e) => {
    const comprometido = conflitos.valor.some(
      (j) => j.inicio < e.intervalo.fim && e.intervalo.inicio < j.fim,
    );
    if (comprometido) naoQualificado.push("encerramento-comprometido:" + e.modo);
    return !comprometido;
  });

  let cicloFinal: readonly Janela[] = [];
  if (entrada.ciclo !== undefined) {
    const c = recorte([entrada.ciclo.janela], w.valor);
    if (!c.ok) return c;
    cicloFinal = c.valor;
  }

  const bloqueioAberto = naoQualificado.some((x) => x.startsWith("aberta-sem-"));
  const bloqueioCiclo = naoQualificado.some((x) => x.startsWith("ciclo-nao-qualificado"));
  const bloqueioCobertura = naoQualificado.some((x) => x.startsWith("cobertura-de-suspensoes"));
  const material = incompatibilidades.some((i) => i.tipo !== "identidade");
  const identidade = incompatibilidades.some((i) => i.tipo === "identidade");
  const estado = !entrada.trechos.length
    ? "ausente"
    : material
      ? "divergente"
      : !cob.valor.length
        ? "insuficiente"
        : faltante.valor.length ||
            identidade ||
            bloqueioAberto ||
            bloqueioCiclo ||
            bloqueioCobertura
          ? "parcial"
          : "determinado";

  return {
    ok: true,
    valor: {
      janela: w.valor,
      atividade: ativ.valor,
      pausa: paus.valor,
      suspensao: susp.valor,
      atividadeEfetiva: efetiva.valor,
      espera: esp.valor,
      encerramentos: encerramentosFinais,
      ciclo: cicloFinal,
      cobertura: cob.valor,
      regioesConflitantes: conflitos.valor,
      incompatibilidades,
      naoQualificado,
      estado,
      proveniencia: {
        modos: [...modos].sort(),
        suspensoes: [...idsAplicados].sort(),
        ciclo: cicloId ?? null,
      },
    },
  };
}
