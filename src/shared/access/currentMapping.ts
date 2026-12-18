/**
 * Joins que resolvem o designado do mapeamento vigente de uma solicitação.
 *
 * Regra (RBAC § 5): a atribuição vigente vem da linha aberta mais recente de
 * `mappings`; sem linha aberta, vale a designação da solicitação em
 * `requests.mapping_professional_id` — inclusive depois da conclusão, quando a
 * linha concluída vira histórico e não autoriza pelo snapshot do executor.
 * Agendar mantém essa designação, então o responsável segue operando o
 * agendamento (RF06).
 *
 * O fragmento espera que a tabela de solicitações seja referenciada como
 * `requests` (sem alias) e usa os aliases `current_mapping`, `mapping_dp` e
 * `mapping_user`; não combine com outros joins que usem esses nomes.
 */
export const CURRENT_MAPPING_ASSIGNEE_JOIN = `
  LEFT JOIN LATERAL (
    SELECT COALESCE(
      (
        SELECT active_mapping.professional_id
        FROM mappings AS active_mapping
        WHERE active_mapping.request_id = requests.request_id
          AND (requests.last_reopened_at IS NULL OR active_mapping.created_at >= requests.last_reopened_at)
          AND active_mapping.is_concluded = FALSE
        ORDER BY active_mapping.created_at DESC, active_mapping.updated_at DESC
        LIMIT 1
      ),
      requests.mapping_professional_id
    ) AS professional_id
  ) AS current_mapping ON TRUE
  LEFT JOIN details_professional AS mapping_dp
    ON mapping_dp.professional_id = current_mapping.professional_id
  LEFT JOIN users AS mapping_user
    ON mapping_user.user_id = mapping_dp.user_id
`;
