import type { Conhecimento, Operacao, Referencia } from "../contracts/foundation.ts";
import {
  loteValido,
  type FatosNormalizados,
  type LoteDeObservacoes,
  type Normalizacao,
  type ObservacaoOperacional,
  type Par,
  type Precedencia,
} from "../contracts/operationalFacts.ts";
import { intersectar, normalizar, subtrair } from "./intervals.ts";

const comparar = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const ref = (r: Referencia) => [r.origem, r.revisao, r.asOf, r.precisao, r.fusoDeclarado];

// Projeção explícita dos campos contratuais, independente da ordem das chaves.
function assinatura(o: ObservacaoOperacional): string {
  const c = o.fato.conteudo;
  const dados =
    c.tipo === "snapshot"
      ? [c.estado, c.observado]
      : c.tipo === "evento"
        ? [c.acao, c.efetivo]
        : [c.origem, c.destino, c.efetivo];
  return JSON.stringify([
    ref(o.fato.referencia),
    c.solicitacao,
    c.escritor,
    c.composto,
    c.contexto,
    c.tipo,
    dados,
  ]);
}

function chave(p: Precedencia): string {
  return JSON.stringify([p.antes, p.depois, p.evidencia, ref(p.referencia)]);
}

// Só a precedência estrita declarada é transitiva. Não se criam novas evidências.
function ordem(ids: string[], diretas: Precedencia[]) {
  const sucessores = new Map(ids.map((id) => [id, new Set<string>()]));
  for (const p of diretas) sucessores.get(p.antes)?.add(p.depois);
  const alcance = new Map<string, Set<string>>();
  const obrigatorias: Par[] = [];
  const incomparaveis: Par[] = [];
  for (const origem of ids) {
    const vistos = new Set<string>();
    const pilha = [...(sucessores.get(origem) ?? [])];
    while (pilha.length) {
      const atual = pilha.pop();
      if (atual === undefined || vistos.has(atual)) continue;
      vistos.add(atual);
      for (const proximo of sucessores.get(atual) ?? []) pilha.push(proximo);
    }
    if (vistos.has(origem)) return { ciclo: origem } as const;
    alcance.set(origem, vistos);
  }
  for (const a of ids)
    for (const b of ids) {
      if (alcance.get(a)?.has(b)) obrigatorias.push([a, b]);
      else if (a < b && !alcance.get(b)?.has(a)) incomparaveis.push([a, b]);
    }
  return { obrigatorias, incomparaveis } as const;
}

export function normalizarFatos(entrada: LoteDeObservacoes): Operacao<Normalizacao> {
  if (!loteValido(entrada)) return { ok: false, motivo: "lote inválido" };
  const { janela, corte, solicitacao } = entrada;
  const janelaAlvo = [janela];
  if (entrada.estado === "ausente") {
    return {
      ok: true,
      valor: {
        lote: entrada,
        conhecimento: { estado: "ausente", fonte: entrada.fonte },
        aceitas: [],
        diretas: [],
        exteriores: [],
        semInstante: [],
        pendentes: [],
        conhecida: [],
        completa: [],
        lacunasTemporais: janelaAlvo,
      },
    };
  }

  const observacoes = [...entrada.observacoes].sort(
    (a, b) => comparar(a.fato.identidade, b.fato.identidade) || comparar(a.registro, b.registro),
  );
  const precedencias = [...entrada.precedencias].sort((a, b) => comparar(chave(a), chave(b)));
  const lote = { ...entrada, observacoes, precedencias };
  const c = lote.cobertura;
  const conhecida = normalizar(c?.conhecida ?? []);
  if (!conhecida.ok) return conhecida;
  const completa = normalizar(c?.completa ?? []);
  if (!completa.ok) return completa;
  const excesso = subtrair(completa.valor, conhecida.valor);
  if (!excesso.ok) return excesso;
  if (excesso.valor.length) return { ok: false, motivo: "completude fora da cobertura" };
  const disponivel = c && c.referencia.asOf <= corte.asOf;
  // Uma evidência anterior não certifica a cauda posterior à sua referência.
  const limite = disponivel
    ? c.referencia.asOf < janela.fim
      ? c.referencia.asOf + 1
      : janela.fim
    : janela.inicio;
  const alcance = limite > janela.inicio ? [{ inicio: janela.inicio, fim: limite }] : [];
  const vista = intersectar(alcance, conhecida.valor);
  if (!vista.ok) return vista;
  const prova = intersectar(alcance, completa.valor);
  if (!prova.ok) return prova;
  const falta = subtrair(janelaAlvo, prova.valor);
  if (!falta.ok) return falta;

  const exteriores: string[] = [];
  const semInstante: string[] = [];
  const aceitas: ObservacaoOperacional[] = [];
  const diretas: Precedencia[] = [];
  const pendentes: Precedencia[] = [];
  const trilha = {
    lote,
    exteriores,
    semInstante,
    aceitas,
    diretas,
    pendentes,
    conhecida: vista.valor,
    completa: prova.valor,
    lacunasTemporais: falta.valor,
  };
  function saida(
    conhecimento: Conhecimento<FatosNormalizados>,
    ordemConhecida?: FatosNormalizados,
  ): Operacao<Normalizacao> {
    return { ok: true, valor: { ...trilha, ordemConhecida, conhecimento } };
  }

  const representantes = new Map<string, ObservacaoOperacional>();
  const conflitos = new Set<string>();
  const fora = new Set<string>();
  const registrosExternos = new Set<string>();
  for (const o of observacoes) {
    const { identidade, referencia, conteudo } = o.fato;
    const t = conteudo.tipo === "snapshot" ? conteudo.observado : conteudo.efetivo;
    if (
      referencia.asOf > corte.asOf ||
      (t !== undefined && (t < janela.inicio || t >= janela.fim))
    ) {
      exteriores.push(o.registro);
      // A trilha inclui registros futuros, mas só evidência disponível prova exterioridade.
      if (referencia.asOf <= corte.asOf) fora.add(identidade);
      registrosExternos.add(o.registro);
      continue;
    }
    if (conteudo.solicitacao !== solicitacao) conflitos.add(identidade);
    const anterior = representantes.get(identidade);
    if (!anterior) representantes.set(identidade, o);
    else if (assinatura(anterior) !== assinatura(o)) conflitos.add(identidade);
    if (t === undefined) semInstante.push(o.registro);
  }
  // Um instante exterior já documentado pode contradizer a identidade de um
  // fato interior. Uma evidência futura, em contraste, ainda não está disponível.
  for (const o of observacoes) {
    const id = o.fato.identidade;
    if (!representantes.has(id)) continue;
    fora.delete(id);
    if (registrosExternos.has(o.registro) && o.fato.referencia.asOf <= corte.asOf)
      conflitos.add(id);
  }
  const fatos: FatosNormalizados["fatos"][number][] = [];
  const ids = new Set<string>();
  for (const o of observacoes) {
    const id = o.fato.identidade;
    if (conflitos.has(id) || registrosExternos.has(o.registro)) continue;
    const c = o.fato.conteudo;
    if ((c.tipo === "snapshot" ? c.observado : c.efetivo) === undefined) continue;
    aceitas.push(o);
    if (!ids.has(id)) {
      fatos.push(o.fato);
      ids.add(id);
    }
  }

  for (const p of precedencias) {
    if (p.referencia.asOf > corte.asOf) continue;
    if (ids.has(p.antes) && ids.has(p.depois)) diretas.push(p);
    else if (!fora.has(p.antes) && !fora.has(p.depois)) pendentes.push(p);
  }
  const conflito = conflitos.values().next().value;
  if (conflito !== undefined) {
    return saida({ estado: "divergente", evidencias: ["lote:" + solicitacao, "fato:" + conflito] });
  }
  const relacoes = ordem([...ids], diretas);
  if ("ciclo" in relacoes) {
    return saida({
      estado: "divergente",
      evidencias: ["ordem:estrita", "ciclo:" + relacoes.ciclo],
    });
  }
  const valor = { fatos, diretas, ...relacoes };
  if (semInstante.length || pendentes.length) {
    const motivos: string[] = [];
    if (semInstante.length) motivos.push("instante desconhecido");
    if (pendentes.length) motivos.push("extremo desconhecido");
    return saida({ estado: "insuficiente", lacunas: [motivos.join(", ")] }, valor);
  }
  const [primeira, ...resto] = prova.valor;
  if (!primeira)
    return saida({ estado: "insuficiente", lacunas: ["sem completude demonstrada"] }, valor);
  if (falta.valor.length) {
    return saida(
      {
        estado: "parcial",
        parcela: valor,
        cobertura: [primeira, ...resto],
        lacunas: ["completude descontínua ou limitada"],
      },
      valor,
    );
  }
  return saida({ estado: "determinado", valor }, valor);
}
