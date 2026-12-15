import type { Knex } from "knex";
import type { Janela, Operacao, Referencia } from "./engine/contracts/foundation.ts";
import {
  adaptarRegistrosDeStatus,
  type RegistroDeStatus,
  type ResultadoAdaptacao,
} from "./slaFactsAdapter.ts";
import { parseAuditedStatusName } from "../../shared/audit/statusTransition.ts";

/** Colunas efetivamente existentes em `audit_history` (sem presumir PK não recuperada). */
export type LinhaDeAuditoria = Readonly<{
  audit_id: number;
  user_id: number | null;
  entity_type: string;
  entity_id: string;
  action_type: string;
  request_protocol: string | null;
  previous_value: string | null;
  new_value: string | null;
  occurred_at: Date | string;
}>;

export type EntradaAuditoria = Readonly<{
  solicitacao: string;
  corte: Referencia;
  janela: Janela;
  /** Instante da leitura, fornecido explicitamente; não se usa relógio implícito. */
  instanteDaAquisicao: number;
  cobertura?: Readonly<{
    evidencia: string;
    referencia: Referencia;
    conhecida: readonly Janela[];
    completa: readonly Janela[];
  }>;
}>;

const acaoDeSla = (action: string): "transicao" | "reabertura" | undefined => {
  if (action.includes("reopen")) return "reabertura";
  return action.includes("status") || action.includes("triage") ? "transicao" : undefined;
};

/**
 * Mapeia uma linha real de auditoria para o registro do adaptador.
 * audit_id identifica o registro. A leitura prova visibilidade somente no
 * snapshot observado. occurred_at não informa o instante de commit.
 */
export function mapearLinhaDeAuditoria(
  l: LinhaDeAuditoria,
  observadoEm: number,
): RegistroDeStatus | undefined {
  const acao = acaoDeSla(l.action_type);
  if (!acao) return undefined;
  const ocorridoEm = new Date(l.occurred_at).getTime();
  if (
    !Number.isSafeInteger(ocorridoEm) ||
    !Number.isSafeInteger(observadoEm) ||
    ocorridoEm > observadoEm
  )
    return undefined;
  const protocolo = l.request_protocol ?? l.entity_id;
  // O escritor do registro é o serviço de auditoria; user_id é o ator da ação.
  const escritor = "audit_history";
  const statusAnterior = parseAuditedStatusName(l.previous_value) ?? undefined;
  const statusNovo = parseAuditedStatusName(l.new_value) ?? undefined;
  return {
    auditoria: String(l.audit_id),
    protocolo,
    acao,
    ocorridoEm,
    disponivelEm: observadoEm,
    referencia: {
      origem: "audit_history",
      revisao: String(l.audit_id),
      asOf: observadoEm,
      precisao: "ms",
      fusoDeclarado: "UTC",
    },
    ...(escritor === undefined ? {} : { escritor }),
    ...(statusAnterior === undefined ? {} : { statusAnterior }),
    ...(statusNovo === undefined ? {} : { statusNovo }),
  };
}

/** Consulta única, delimitada por solicitação e corte; sem N+1 e sem varredura global. */
export function construirConsultaDeAuditoria(db: Knex, entrada: EntradaAuditoria) {
  return db("audit_history as a")
    .select(
      "a.audit_id",
      "a.user_id",
      "a.entity_type",
      "a.entity_id",
      "a.action_type",
      "a.request_protocol",
      "a.previous_value",
      "a.new_value",
      "a.occurred_at",
    )
    .where("a.entity_type", "request")
    .where("a.occurred_at", "<=", new Date(entrada.corte.asOf))
    .andWhere((b) => {
      b.where("a.request_protocol", entrada.solicitacao).orWhere(
        "a.entity_id",
        entrada.solicitacao,
      );
    })
    .orderBy([
      { column: "a.occurred_at", order: "asc" },
      { column: "a.entity_id", order: "asc" },
    ]);
}

/** Lê a fonte existente e a entrega ao adaptador certificado. Sem banco em testes. */
export async function adquirirFatosDeAuditoria(
  db: Knex,
  entrada: EntradaAuditoria,
): Promise<Operacao<ResultadoAdaptacao>> {
  let linhas: LinhaDeAuditoria[];
  try {
    linhas = (await construirConsultaDeAuditoria(db, entrada)) as unknown as LinhaDeAuditoria[];
  } catch {
    return { ok: false, motivo: "falha de leitura da fonte" };
  }
  const registros: RegistroDeStatus[] = [];
  const ignoradas: string[] = [];
  for (const l of linhas) {
    const r = mapearLinhaDeAuditoria(l, entrada.instanteDaAquisicao);
    if (r) registros.push(r);
    else ignoradas.push("linha-nao-mapeavel:" + l.entity_id + ":" + String(l.occurred_at));
  }
  // Uma linha ilegível pode ocultar acontecimento. Em avaliação histórica
  // (corte anterior à leitura), a visibilidade no corte não está demonstrada:
  // occurred_at não prova disponibilidade naquele instante.
  const seguro = entrada.corte.asOf === entrada.instanteDaAquisicao;
  const cobertura =
    entrada.cobertura === undefined
      ? undefined
      : ignoradas.length || !seguro
        ? { ...entrada.cobertura, completa: [] }
        : entrada.cobertura;
  // Preserva também observações posteriores para diagnóstico. Na normalização
  // o corte original exclui-as e a cobertura histórica permanece incompleta.
  const observado = { ...entrada.corte, asOf: entrada.instanteDaAquisicao };
  const adaptado = adaptarRegistrosDeStatus({
    solicitacao: entrada.solicitacao,
    corte: observado,
    janela: entrada.janela,
    registros,
    ...(cobertura === undefined ? {} : { cobertura }),
  });
  if (!adaptado.ok) return adaptado;
  const extra = [
    ...(!seguro
      ? [
          entrada.corte.asOf < entrada.instanteDaAquisicao
            ? "disponibilidade-historica-nao-demonstrada:occurred_at"
            : "corte-posterior-a-aquisicao",
        ]
      : []),
    ...(ignoradas.length && entrada.cobertura
      ? ["completude-nao-atestada:linhas-nao-mapeaveis"]
      : []),
  ];
  return {
    ok: true,
    valor: {
      ...adaptado.valor,
      lote: { ...adaptado.valor.lote, corte: entrada.corte },
      limitacoes: [...adaptado.valor.limitacoes, ...ignoradas, ...extra].sort(),
    },
  };
}
