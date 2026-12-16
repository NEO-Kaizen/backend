import type { Conhecimento, Fato } from "../contracts/foundation.ts";
import {
  entradaTrajetoValida,
  type EntradaTrajeto,
  type EvidenciaTrajeto,
  type ResultadoTrajeto,
  type Trajeto,
  type TrechoStatus,
} from "../contracts/statusTrajectory.ts";

type Dado = EvidenciaTrajeto["conteudo"];
type Prova<T extends Dado["tipo"]> = Fato<Extract<Dado, { tipo: T }>>;

export function reconstruirTrajeto(entrada: EntradaTrajeto): ResultadoTrajeto {
  if (!entradaTrajetoValida(entrada))
    return { ok: false, motivo: "entrada de trajetória inválida" };
  const { solicitacao, janela, corte } = entrada;
  const { inicio, fim } = janela;
  const dentro = (t: number) => inicio <= t && t < fim;
  const excluidas: string[] = [];
  const disponiveis = entrada.evidencias
    .filter((e) => {
      if (e.referencia.asOf > corte.asOf) {
        excluidas.push(e.identidade);
        return false;
      }
      return e.conteudo.solicitacao === solicitacao;
    })
    .sort((a, b) => (a.identidade < b.identidade ? -1 : a.identidade > b.identidade ? 1 : 0));
  excluidas.sort();
  function de<T extends Dado["tipo"]>(tipo: T) {
    return disponiveis.filter((e): e is Prova<T> => e.conteudo.tipo === tipo);
  }
  const saida = (conhecimento: Conhecimento<Trajeto>): ResultadoTrajeto => ({
    ok: true,
    valor: { conhecimento, entrada, excluidas },
  });
  const falta = (motivo: string) => saida({ estado: "insuficiente", lacunas: [motivo] });
  const conflito = (a: string, b: string) => saida({ estado: "divergente", evidencias: [a, b] });
  if (inicio === fim) return falta("janela sem extensão positiva");
  if (fim - 1 > corte.asOf) return falta("janela além do corte");

  const iniciais = de("inicial").filter(
    (e) => e.conteudo.antesDe === inicio && e.referencia.asOf >= inicio,
  );
  const inicial = iniciais[0];
  if (!inicial) return falta("estado anterior não demonstrado");
  const oposta = iniciais.find((e) => e.conteudo.status !== inicial.conteudo.status);
  if (oposta) return conflito(inicial.identidade, oposta.identidade);

  const historicos = de("historico").filter(
    (e) =>
      e.conteudo.janela.inicio === inicio &&
      e.conteudo.janela.fim === fim &&
      e.referencia.asOf >= fim - 1,
  );
  const h = historicos.find((e) => e.conteudo.completo);
  if (!h) return falta("mudanças sem completude demonstrada");
  const parcial = historicos.find((e) => !e.conteudo.completo);
  if (parcial) return conflito(h.identidade, parcial.identidade);

  const todas = de("mudanca");
  const mudancas = todas
    .filter((e) => dentro(e.conteudo.instante))
    .sort((a, b) => a.conteudo.instante - b.conteudo.instante);
  const sustentacao = [...iniciais, ...historicos].map((e) => e.identidade);
  const tempos = new Map<string, number>();
  for (const e of mudancas) {
    const x = e.conteudo;
    if (x.instante > e.referencia.asOf) return falta("mudança não comprovada na referência");
    const outra = todas.find((p) => p.conteudo.acontecimento === x.acontecimento && p !== e);
    if (outra) {
      const y = outra.conteudo;
      if (x.instante !== y.instante || x.origem !== y.origem || x.destino !== y.destino)
        return conflito(e.identidade, outra.identidade);
      return falta("representações ainda não consolidadas");
    }
    tempos.set(x.acontecimento, x.instante);
    sustentacao.push(e.identidade);
  }
  if (mudancas.length && historicos.some((e) => e.conteudo.destinoNoInstante !== true))
    return falta("fronteira de mudança não confirmada");

  if (mudancas.some((e, i) => mudancas[i - 1]?.conteudo.instante === e.conteudo.instante))
    return falta("mudanças simultâneas");

  // Cadeia explícita entre vizinhos. A cronologia sozinha não demonstra precedência.
  const sucessores = new Map<string, Set<string>>();
  for (const e of de("precedencia")) {
    const { antes, depois } = e.conteudo;
    const a = tempos.get(antes);
    const b = tempos.get(depois);
    if (a === undefined && b === undefined) continue;
    if (a === undefined || b === undefined) return falta("extremo causal fora da cadeia");
    if (e.referencia.asOf < b) return falta("precedência não comprovada na referência");
    if (antes === depois || a > b)
      return conflito(
        e.identidade,
        mudancas.find((m) => m.conteudo.acontecimento === antes)!.identidade,
      );
    const proximos = sucessores.get(antes) ?? new Set<string>();
    proximos.add(depois);
    sucessores.set(antes, proximos);
    sustentacao.push(e.identidade);
  }

  const trechos: TrechoStatus[] = [];
  const metadados = de("interpretacao");
  const fotos = de("snapshot");
  let status = inicial.conteudo.status;
  let cursor = inicio;
  let entradaPor = inicial.identidade;
  let anterior: Prova<"mudanca"> | undefined;
  function emitir(ate: number): ResultadoTrajeto | undefined {
    if (cursor === ate) return undefined;
    for (const e of fotos) {
      const x = e.conteudo;
      if (x.instante < cursor || x.instante >= ate) continue;
      if (x.instante > e.referencia.asOf) return falta("snapshot não comprovado");
      if (x.status !== status) return conflito(entradaPor, e.identidade);
      sustentacao.push(e.identidade);
    }
    const aplicaveis = metadados.filter(
      ({ conteudo: x }) =>
        x.status === status && x.vigencia.inicio < ate && cursor < x.vigencia.fim,
    );
    const primeira = aplicaveis[0];
    if (!primeira) return falta("interpretação ausente");
    for (const e of aplicaveis) {
      const v = e.conteudo.valor;
      if (v.modo === "contraditorio") return conflito(v.par[0], v.par[1]);
    }
    for (const a of aplicaveis)
      for (const b of aplicaveis) {
        const x = a.conteudo;
        const y = b.conteudo;
        if (
          !x.estavel ||
          !y.estavel ||
          x.vigencia.fim <= y.vigencia.inicio ||
          y.vigencia.fim <= x.vigencia.inicio
        )
          continue;
        const u = x.valor;
        const v = y.valor;
        if (u.modo === "desconhecido" || v.modo === "desconhecido") continue;
        if (
          u.modo !== v.modo ||
          (u.modo === "consume" &&
            v.modo === "consume" &&
            (u.etapa !== v.etapa || u.contexto !== v.contexto))
        )
          return conflito(a.identidade, b.identidade);
      }
    if (aplicaveis.some((e) => e.conteudo.valor.modo === "desconhecido"))
      return falta("modo desconhecido");
    const valor = primeira.conteudo.valor;
    for (const e of aplicaveis) {
      const x = e.conteudo;
      const v = x.valor;
      if (
        v.modo !== valor.modo ||
        (v.modo === "consume" &&
          valor.modo === "consume" &&
          (v.etapa !== valor.etapa || v.contexto !== valor.contexto))
      ) {
        return falta("interpretação não uniforme");
      }
    }
    if (valor.modo !== "consume") return falta("modo exterior: " + valor.modo);
    if (
      !aplicaveis.some(
        ({ conteudo: x }) => x.estavel && x.vigencia.inicio <= cursor && x.vigencia.fim >= ate,
      )
    )
      return falta("estabilidade não demonstrada");
    trechos.push({
      intervalo: { inicio: cursor, fim: ate },
      status,
      entradaPor,
      classificacao:
        valor.etapa === "assignment"
          ? { etapa: valor.etapa, contexto: valor.contexto }
          : { etapa: valor.etapa, contexto: null },
      provas: aplicaveis.map((e) => e.identidade),
    });
    return undefined;
  }

  for (const e of mudancas) {
    const x = e.conteudo;
    if (anterior) {
      if (!sucessores.get(anterior.conteudo.acontecimento)?.has(x.acontecimento))
        return falta("precedência insuficiente");
    }
    if (x.origem !== status) return conflito(entradaPor, e.identidade);
    const erro = emitir(x.instante);
    if (erro) return erro;
    status = x.destino;
    cursor = x.instante;
    entradaPor = e.identidade;
    anterior = e;
  }
  const erro = emitir(fim);
  if (erro) return erro;
  return saida({
    estado: "determinado",
    valor: {
      solicitacao,
      janela,
      corte,
      trechos,
      mudancas: mudancas.map((e) => e.conteudo.acontecimento),
      sustentacao: sustentacao.sort(),
    },
  });
}
