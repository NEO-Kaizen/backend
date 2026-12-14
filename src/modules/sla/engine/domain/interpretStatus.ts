import type { Conhecimento } from "../contracts/foundation.ts";
import {
  consultaValida, type ClassificacaoConsume, type ConsultaStatus, type ContextoTemporalStatus,
  type LinhaStatus, type ResultadoStatus,
} from "../contracts/statusMetadata.ts";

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
  } });
}
