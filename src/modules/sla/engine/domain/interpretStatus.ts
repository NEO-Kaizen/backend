import type { Conhecimento, Janela } from "../contracts/foundation.ts";
import {
  consultaValida, type ClassificacaoConsume, type ConsultaStatus, type ContextoTemporalStatus,
  type LinhaStatus, type ResultadoStatus,
} from "../contracts/statusMetadata.ts";
import { normalizar } from "./intervals.ts";

type Dados = LinhaStatus["conteudo"];
const externos = new Set(["pause", "wait", "close_cycle_wait", "close_cycle", "close_terminal", "none"]);

function vigente({ inicio, fim }: Dados, t: number): boolean | null {
  if (t === inicio.instante) return inicio.incluido;
  if (t === fim.instante) return fim.incluido;
  return inicio.instante < t && t < fim.instante;
}

function classificar({ etapa, nextStageId }: Dados): ClassificacaoConsume | undefined {
  if (etapa === "assignment") {
    if (nextStageId === 2) return { etapa, contexto: "triage" };
    if (nextStageId === 3) return { etapa, contexto: "mapping" };
  } else if (nextStageId === null && (etapa === "triage" || etapa === "mapping"
    || etapa === "development" || etapa === "homologation")) {
    return { etapa, contexto: null };
  }
  return undefined;
}

// Só conclusões explícitas incompatíveis demonstram oposição.
function conflito(a: Dados, b: Dados): boolean {
  const m = a.modoTemporal;
  const n = b.modoTemporal;
  if (!m || !n || (m !== "consume" && !externos.has(m))
    || (n !== "consume" && !externos.has(n))) return false;
  if (m !== n) return true;
  if (m !== "consume") return false;
  if (a.etapa && b.etapa && a.etapa !== b.etapa) return true;
  const x = classificar(a);
  const y = classificar(b);
  return !!x && !!y && (x.etapa !== y.etapa || x.contexto !== y.contexto);
}

// Converte os extremos declarados em um intervalo semiaberto de inteiros.
// (inicio, ...] vira [inicio+1, ...]; a inclusão incerta é tratada fora.
function intervaloEfetivo(l: LinhaStatus): Readonly<{ a: number; b: number }> | undefined {
  const { inicio, fim } = l.conteudo;
  const a = inicio.incluido === true ? inicio.instante : inicio.instante + 1;
  const b = fim.incluido === false ? fim.instante : fim.instante + 1;
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a >= b) return undefined;
  return { a, b };
}

type Qualificacao = Pick<ContextoTemporalStatus, "extensao" | "componente" | "suporte" | "uniforme">;

// Varre as fronteiras das linhas disponíveis. Uma célula [p, q) só é sustentada
// quando há prova vigente, modo consume interpretável e nenhum par contraditório.
// Fronteiras com inclusão incerta nunca são cruzadas: o instante fica fora.
function qualificarSuporte(
  linhas: readonly LinhaStatus[],
  status: string,
  grade: string,
  t: number,
): Qualificacao {
  const relevantes: Array<Readonly<{ l: LinhaStatus; a: number; b: number }>> = [];
  const pontos = new Set<number>([t]);
  const indeterminados = new Set<number>();
  const ordenadas = [...linhas].sort((x, y) =>
    x.identidade < y.identidade ? -1 : x.identidade > y.identidade ? 1 : 0);
  for (const l of ordenadas) {
    if (l.conteudo.grade !== grade || l.conteudo.status !== status) continue;
    const { inicio, fim } = l.conteudo;
    if (inicio.incluido === null) {
      indeterminados.add(inicio.instante);
      pontos.add(inicio.instante);
      pontos.add(inicio.instante + 1);
    }
    if (fim.incluido === null) {
      indeterminados.add(fim.instante);
      pontos.add(fim.instante);
      pontos.add(fim.instante + 1);
    }
    const iv = intervaloEfetivo(l);
    if (!iv) continue;
    relevantes.push({ l, a: iv.a, b: iv.b });
    pontos.add(iv.a);
    pontos.add(iv.b);
  }
  const cortes = [...pontos].filter(Number.isSafeInteger).sort((x, y) => x - y);
  const celulas: Array<Readonly<{ inicio: number; fim: number; classe: string }>> = [];
  for (let i = 0; i + 1 < cortes.length; i++) {
    const inicio = cortes[i]!;
    const fim = cortes[i + 1]!;
    if (inicio >= fim || indeterminados.has(inicio)) continue;
    const ativos = relevantes.filter((r) => r.a <= inicio && inicio < r.b).map((r) => r.l);
    if (!ativos.length) continue;
    if (ativos.some((l) => l.conteudo.modoTemporal !== "consume" || !classificar(l.conteudo))) continue;
    let contraditorio = false;
    for (const x of ativos) {
      for (const y of ativos) if (conflito(x.conteudo, y.conteudo)) contraditorio = true;
    }
    if (contraditorio) continue;
    const c = classificar(ativos[0]!.conteudo)!;
    celulas.push({ inicio, fim, classe: JSON.stringify([c.etapa, c.contexto]) });
  }

  const regioes: Janela[] = [];
  for (const c of celulas) {
    const ultima = regioes.at(-1);
    if (ultima && ultima.fim === c.inicio) regioes[regioes.length - 1] = { inicio: ultima.inicio, fim: c.fim };
    else regioes.push({ inicio: c.inicio, fim: c.fim });
  }
  const uniformes: Janela[] = [];
  let classeAnterior: string | undefined;
  for (const c of celulas) {
    const ultima = uniformes.at(-1);
    if (ultima && classeAnterior === c.classe && ultima.fim === c.inicio) {
      uniformes[uniformes.length - 1] = { inicio: ultima.inicio, fim: c.fim };
    } else {
      uniformes.push({ inicio: c.inicio, fim: c.fim });
    }
    classeAnterior = c.classe;
  }
  const normal = normalizar(regioes);
  const extensao = normal.ok ? normal.valor : [];
  const ponto: Janela = { inicio: t, fim: Math.min(t + 1, Number.MAX_SAFE_INTEGER) };
  const componente = extensao.find((j) => j.inicio <= t && t < j.fim) ?? ponto;
  const suporte = uniformes.find((j) => j.inicio <= t && t < j.fim) ?? ponto;
  return {
    extensao,
    componente,
    suporte,
    uniforme: componente.inicio === suporte.inicio && componente.fim === suporte.fim,
  };
}

export function interpretarStatus(entrada: ConsultaStatus): ResultadoStatus {
  if (!consultaValida(entrada)) return { ok: false, motivo: "consulta de Status inválida" };
  const { observacao, corte, catalogo } = entrada;
  const excluidas: string[] = [];
  const saida = (conhecimento: Conhecimento<ContextoTemporalStatus>): ResultadoStatus =>
    ({ ok: true, valor: { entrada, conhecimento, excluidas: excluidas.sort() } });
  const falta = (motivo: string) => saida({ estado: "insuficiente", lacunas: [motivo] });
  const disponivel = (f: LinhaStatus | ConsultaStatus["observacao"]) => {
    if (f.referencia.asOf <= corte.asOf) return true;
    excluidas.push(f.identidade);
    return false;
  };

  const conhecida = disponivel(observacao);
  const linhas = catalogo.estado === "presente" ? catalogo.linhas.filter(disponivel) : [];
  const { instante, status } = observacao.conteudo;
  if (!conhecida || instante > observacao.referencia.asOf) return falta("observação não demonstrada");
  if (catalogo.estado === "ausente") {
    if (catalogo.referencia.asOf > corte.asOf) return falta("ausência não demonstrada");
    return saida({ estado: "ausente", fonte: catalogo.fonte });
  }

  const provas: LinhaStatus[] = [];
  let fronteira = false;
  for (const l of linhas) {
    const x = l.conteudo;
    if (x.grade !== catalogo.grade || x.status !== status) continue;
    const pertence = vigente(x, instante);
    if (pertence === null) fronteira = true;
    if (pertence) provas.push(l);
  }
  // Ordem de apresentação e escolha reproduzível do par contraditório.
  provas.sort((a, b) => a.identidade < b.identidade ? -1 : a.identidade > b.identidade ? 1 : 0);
  for (const a of provas) {
    const b = provas.find(l => conflito(a.conteudo, l.conteudo));
    if (b) return saida({ estado: "divergente", evidencias: [a.identidade, b.identidade] });
  }
  if (fronteira) return falta("fronteira de vigência indefinida");
  const primeira = provas[0];
  if (!primeira) return falta("sem linha vigente para o Status");
  if (provas.some(({ conteudo: x }) => x.modoTemporal !== "consume"
    && (!x.modoTemporal || !externos.has(x.modoTemporal)))) return falta("modo temporal desconhecido");
  const modo = primeira.conteudo.modoTemporal;
  if (modo !== "consume") return falta("modo fora do recorte: " + modo);
  const classe = classificar(primeira.conteudo);
  if (!classe || provas.some(l => !classificar(l.conteudo))) return falta("etapa ou destino sem interpretação");
  return saida({ estado: "determinado", valor: {
    ...classe, modo, observacao, corte, provas,
    ...qualificarSuporte(linhas, status, catalogo.grade, instante),
  } });
}
