# Contrato de API — Dashboard Gerencial

`GET /reports/dashboard` evolui o endpoint existente para entregar os
indicadores de RF03. Não existe visão pública do dashboard: a rota exige sessão
válida e perfil `Gestor` ou `Administrador`.

O documento de referência `dashboard-indicators-contract-v2.md` está fora deste
repositório. O DLR 4.1 não foi encontrado no workspace nem nas referências
disponíveis do repositório; as regras abaixo seguem o contrato v2 validado pelo
Produto. A validação do DLR fica pendente da disponibilização do documento.

## Filtros e período

Os parâmetros existentes continuam: `from`, `to`, `situation`, `statusId`,
`categoryId` e `priorityId`. Datas são interpretadas em UTC. `from` é
inclusivo à meia-noite UTC; `to` é inclusivo até o fim do dia UTC. Sem `from`,
o período começa na solicitação mais antiga. Sem `to`, ou com `to` igual à data
UTC atual, `endAt` é o instante da consulta. Data inválida, intervalo
invertido ou `from` no futuro retorna `400`.

`summary` ignora todos os filtros e representa a operação no instante da
consulta. Nos demais blocos, filtros seguem a matriz de
`dashboard-indicators-contract-v2.md`: categoria e prioridade atuais aplicam
à visão geral, desempenho e distribuições; situação e status atuais aplicam
somente à distribuição por prioridade e ao Pareto, sem filtrar a dimensão
correspondente.

## Resposta

A resposta preserva `filters`, `filterOptions`, `summary`, `byStatus`,
`byPriority`, `byCategory` e `openedOverTime` durante a migração do frontend.
Os quatro gráficos antigos continuam com seus formatos anteriores.

Novos campos:

- `period`: `startAt`, `endAt` em ISO 8601 UTC e `granularity` (`day` até 31
  dias, `week` até 180, senão `month`);
- `settings`: `slaAlertWindowMs` (sempre `null` enquanto SLA não existir) e
  `inactivityThresholdMs`;
- `overview`: `created`, `completed` e `overdue`;
- `sla`: `null` enquanto o serviço de SLA não estiver disponível;
- `serviceTimes`: médias corridas em milissegundos para atendimento, primeira
  resposta/triagem e resolução; sem denominador, o valor é `null`;
- `operational`: `backlog`, `backlogAtStart`, `resolutionRate`, `unassigned`
  e `stale`;
- `strategic`: `inflowVsCompletion`, `statusAtPeriodEnd`, `priorityCreated` e
  `categoryPareto`.

Cancelamentos usam o status de núcleo `status_id = 17` (`Cancelado`): são
terminais, mas não são conclusões nem entram nos indicadores de SLA. Enquanto
não há SLA, `summary.overdue` e `overview.overdue` são `null`; o filtro
`situation=overdue` não encontra solicitações nos indicadores novos, pois
nenhuma solicitação possui `dueAt`.

## Configuração de inatividade

`system_settings.inactivity_threshold_ms` persiste o limite. O valor inicial é
432.000.000 ms (5 dias), coerente com o exemplo do contrato v2. Apenas
`Administrador` pode alterá-lo por `PATCH /portal-config/inactivity-threshold`
com `{ "inactivityThresholdMs": <inteiro positivo> }`. A alteração é auditada
como `settings.update`; o limite é retornado em `settings` no dashboard
gerencial e não é incluído no `GET /portal-config` público.

## Histórico e timestamps

O dashboard reconstrói status em `endAt` e no início do período a partir de
`audit_history` e usa seus eventos para primeira atribuição, triagem e última
atualização. Eventos `mapping.*` e `pending_item.*` vinculados à solicitação
também contam como atualizações. O histórico é confiável a partir da
instrumentação de auditoria existente; solicitações/eventos anteriores ou
alterações sem evento não podem ser reconstruídos. Eventos de status guardam
nomes (não IDs); renomes de status não-core tornam a reconstrução histórica
ambígua.

`audit_history.occurred_at` passa a ser `timestamptz`. A migration interpreta
os valores `timestamp without time zone` existentes como UTC−3 fixo antes da
conversão. Assim, os leitores de histórico de auditoria, timeline de notas,
triagem/mapeamento e exportação CSV continuam ordenando o mesmo instante,
enquanto os ISO strings passam a refletir corretamente UTC.

## Acesso e erros

| Status | Situação |
| ------ | -------- |
| 400 | Filtro inválido, data inicial futura ou intervalo invertido |
| 401 | Sessão ausente ou inválida |
| 403 | Perfil diferente de Gestor ou Administrador |

Todas as respostas do dashboard são privadas e não armazenáveis (`Cache-Control:
private, no-store`).
