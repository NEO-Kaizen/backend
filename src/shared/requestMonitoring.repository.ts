import db from "../database/conection.ts";

/**
 * Persistência compartilhada do monitoramento de solicitações.
 *
 * A identificação da última movimentação reconhecida reutiliza a mesma trilha
 * da reconstrução do Dashboard; o limite de inatividade vem da configuração
 * única `system_settings`. As regras de classificação ficam em
 * `requestMonitoring.ts`, puro.
 */

interface InactivityThresholdRow {
  inactivity_threshold_ms: number | string;
}

/** Limite configurável de inatividade, em milissegundos. */
export async function fetchInactivityThresholdMs(connection = db): Promise<number> {
  const row = await connection("system_settings")
    .where({ settings_id: 1 })
    .first<InactivityThresholdRow>("inactivity_threshold_ms");

  if (!row) {
    throw new Error("system_settings singleton não encontrado (settings_id=1).");
  }

  const threshold = Number(row.inactivity_threshold_ms);
  if (!Number.isSafeInteger(threshold) || threshold <= 0) {
    throw new Error(
      "system_settings.inactivity_threshold_ms não contém um inteiro positivo seguro.",
    );
  }

  return threshold;
}

/**
 * `LATERAL` que encontra a última movimentação reconhecida da solicitação até
 * `untilExpression`. `requestAlias` e `untilExpression` são internos (nunca
 * valores de usuário); limites de tempo entram como bindings quando
 * `untilExpression` é `?`.
 *
 * Fontes reconhecidas, idênticas ao Dashboard: eventos da solicitação (menos
 * `request.access_denied`), Mapeamento, Pendências, Notas internas e Conversa
 * (Mensagem, liberação e bloqueio; eventos `conversation*` ligados por
 * `request_protocol`). Sem evento próprio,
 * `COALESCE(last_activity.occurred_at, created_at)` cai na abertura.
 */
export function buildLastActivityLateralSql(requestAlias: string, untilExpression: string): string {
  const protocolRef = `${requestAlias}.protocol`;
  const requestIdRef = `${requestAlias}.request_id`;

  return `
      LATERAL (
        SELECT MAX(activity.occurred_at) AS occurred_at
        FROM (
          SELECT a.occurred_at
          FROM audit_history AS a
          WHERE a.entity_type = 'request'
            AND a.entity_id = ${protocolRef}
            AND a.action_type <> 'request.access_denied'
          UNION ALL
          SELECT a.occurred_at
          FROM audit_history AS a
          JOIN mappings AS m ON a.entity_id = m.mapping_id::text
          WHERE a.entity_type = 'mapping'
            AND m.request_id = ${requestIdRef}
          UNION ALL
          SELECT a.occurred_at
          FROM audit_history AS a
          JOIN pending_items AS pi ON a.entity_id = pi.pending_item_id::text
          WHERE a.entity_type = 'pending_item'
            AND pi.request_id = ${requestIdRef}
          UNION ALL
          SELECT n.created_at AS occurred_at
          FROM request_internal_notes AS n
          WHERE n.request_id = ${requestIdRef}
          UNION ALL
          SELECT a.occurred_at
          FROM audit_history AS a
          WHERE a.entity_type IN ('conversation', 'conversation_message')
            AND a.request_protocol = ${protocolRef}
        ) AS activity
        WHERE activity.occurred_at <= ${untilExpression}
      ) AS last_activity ON TRUE`;
}

/** `LEFT JOIN LATERAL` completo para embutir em SQL bruto. */
export function buildLastActivityLeftJoinSql(
  requestAlias: string,
  untilExpression: string,
): string {
  return `LEFT JOIN ${buildLastActivityLateralSql(requestAlias, untilExpression)}`;
}

/** Expressão `lastActivityAt`: abertura original ou última movimentação posterior. */
export function buildLastActivityAtSql(requestAlias: string): string {
  const createdAtRef = `${requestAlias}.created_at`;
  return `GREATEST(${createdAtRef}, COALESCE(last_activity.occurred_at, ${createdAtRef}))`;
}
