import type { Knex } from "knex";
import type { OperationalImpact, RequestPriority } from "../../shared/types/requests.ts";

/**
 * Contexto da edição pelo titular (RF27, issue #261).
 *
 * Projeta somente o necessário para decidir a elegibilidade (vínculo direto,
 * Status e existência de avaliação em `triages`) e para comparar os blocos
 * editáveis com o payload recebido. As colunas de `requesters` são as mesmas
 * da edição interna; `full_name`/`corporate_email` não entram aqui porque são
 * imutáveis por contrato.
 */
export interface RequesterUpdateContext {
  request_id: string;
  protocol: string;
  requester_id: string;
  requester_user_id: number | null;
  status_id: number;
  has_triage: boolean;

  title: string;
  request_type: string;
  category: string;
  process_name: string;
  need_description: string;
  problem_opportunity: string;
  expected_result: string;
  justification: string;

  process_description: string;
  process_steps: string;
  systems_used: string;
  execution_frequency: string;
  approximate_volume: string;
  people_involved: number;
  average_duration: string;
  estimated_monthly_effort: string | number;
  has_manual_controls: boolean;
  manual_controls_detail: string | null;
  main_risks: string;
  client_impact: string;
  operational_impact: OperationalImpact;
  desired_deadline: Date | string;
  perceived_criticality: RequestPriority;

  has_process_documentation: boolean | null;
  process_documentation_detail: string | null;
  has_similar_solution: boolean | null;
  similar_solution_detail: string | null;
  depends_on_other_areas: boolean | null;
  other_areas_detail: string | null;
  handles_restricted_info: boolean | null;
  restricted_info_detail: string | null;
  additional_notes: string | null;

  requester_area: string | null;
  requester_department: string | null;
  requester_manager: string | null;
  requester_additional_contact: string | null;
}

function hasHistoricalTriage(source: Knex | Knex.Transaction): Knex.Raw<boolean> {
  const triages = source("triages")
    .select("triages.request_id")
    .where("triages.request_id", source.ref("requests.request_id"));
  return source.raw("EXISTS (?) AS has_triage", [triages]);
}

/**
 * Releitura da linha **dentro da transação que já adquiriu o lock** da
 * solicitação. Consultar `triages` em um comando novo, depois do lock, evita
 * decidir a elegibilidade com um snapshot anterior à espera — mesmo padrão do
 * RF07 (`findCancellationContext`).
 */
export async function findRequesterUpdateContext(
  requestId: string,
  source: Knex | Knex.Transaction,
): Promise<RequesterUpdateContext | undefined> {
  const row = await source("requests")
    .join("categories", "categories.category_id", "requests.category_id")
    .leftJoin("requesters", "requesters.requester_id", "requests.requester_id")
    .where({ "requests.request_id": requestId })
    .first(
      "requests.request_id as request_id",
      "requests.protocol as protocol",
      "requests.requester_id as requester_id",
      "requests.requester_user_id as requester_user_id",
      "requests.status_id as status_id",
      hasHistoricalTriage(source),
      "requests.title as title",
      "requests.request_type as request_type",
      "categories.name as category",
      "requests.process_name as process_name",
      "requests.need_description as need_description",
      "requests.problem_opportunity as problem_opportunity",
      "requests.expected_result as expected_result",
      "requests.justification as justification",
      "requests.process_description as process_description",
      "requests.process_steps as process_steps",
      "requests.systems_used as systems_used",
      "requests.execution_frequency as execution_frequency",
      "requests.approximate_volume as approximate_volume",
      "requests.people_involved as people_involved",
      "requests.average_duration as average_duration",
      "requests.estimated_monthly_effort as estimated_monthly_effort",
      "requests.has_manual_controls as has_manual_controls",
      "requests.manual_controls_detail as manual_controls_detail",
      "requests.main_risks as main_risks",
      "requests.client_impact as client_impact",
      "requests.operational_impact as operational_impact",
      "requests.desired_deadline as desired_deadline",
      "requests.perceived_criticality as perceived_criticality",
      "requests.has_process_documentation as has_process_documentation",
      "requests.process_documentation_detail as process_documentation_detail",
      "requests.has_similar_solution as has_similar_solution",
      "requests.similar_solution_detail as similar_solution_detail",
      "requests.depends_on_other_areas as depends_on_other_areas",
      "requests.other_areas_detail as other_areas_detail",
      "requests.handles_restricted_info as handles_restricted_info",
      "requests.restricted_info_detail as restricted_info_detail",
      "requests.additional_notes as additional_notes",
      "requesters.area as requester_area",
      "requesters.department as requester_department",
      "requesters.manager_name as requester_manager",
      "requesters.additional_contact as requester_additional_contact",
    );

  return row as RequesterUpdateContext | undefined;
}
