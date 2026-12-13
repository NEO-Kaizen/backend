# Contrato HTTP — Política de SLA (RF10)

**Implementado.** `GET /sla-policy` veio da issue #293; as rotas de criação,
listagem, detalhe e ativação de versões vieram da #294; a configuração de
calendário, feriados e gatilhos veio da #295. Todas estão em
`src/docs/paths/slaPolicy.ts`, em `src/docs/schemas/slaPolicy.ts` e no artefato
`docs/openapi.json`. A regra de negócio vive em [`sla.md`](../rules/sla.md).

Convenções herdadas do contrato atual: envelopes de erro
`{ status, statusCode, message, code?, fields? }`, `code` em `snake_case`,
`message` em português, datas ISO-8601, IDs de catálogo como inteiro e IDs de
usuário como texto. Todas as rotas exigem sessão.

## Rotas

| Método | Rota                                        | Permissão           | Resultado                 |
| ------ | ------------------------------------------- | ------------------- | ------------------------- |
| `GET`  | `/sla-policy`                               | `sla_policy:read`   | Versão vigente            |
| `GET`  | `/sla-policy/timezones`                     | `sla_policy:read`   | Fusos IANA aceitos        |
| `GET`  | `/sla-policy/versions`                      | `sla_policy:read`   | Lista paginada de versões |
| `GET`  | `/sla-policy/versions/{versionId}`          | `sla_policy:read`   | Detalhe de uma versão     |
| `POST` | `/sla-policy/versions`                      | `sla_policy:manage` | Cria versão em `draft`    |
| `POST` | `/sla-policy/versions/{versionId}/activate` | `sla_policy:manage` | Ativa ou reativa a versão |

Não há `PATCH` nem `DELETE` de versão: versão é imutável (ADR 0014).

## `GET /sla-policy`

Resposta `200` com `SlaPolicyActiveResponse`: a versão vigente, incluindo
`effectiveFrom` e `cutoverAt`. Se nenhuma versão estiver ativa, responder `404`
com `code: "sla_policy_no_active_version"`. Erros `401` e `403` seguem o envelope
padrão.

## `GET /sla-policy/timezones`

Resposta `200` com `SlaTimezoneListResponse` (`{ "data": ["America/Sao_Paulo", ...] }`):
as formas canônicas de fuso IANA aceitas em `calendar.timezone`, derivadas do
runtime. Um alias IANA que canonicaliza para uma forma da lista também é
aceito na criação e gravado na forma canônica. Serve para a UI montar o
seletor sem manter catálogo próprio. Erros `401` e `403` seguem o envelope padrão.

## `GET /sla-policy/versions`

Query: `page` (padrão 1), `pageSize` (padrão 20, máximo 100), opcional `state`
(`draft`, `active`, `superseded`).

Resposta `200`:

```json
{
  "data": [
    {
      "versionId": 3,
      "versionNumber": 3,
      "state": "active",
      "justification": "Ajuste da meta de triagem",
      "createdBy": "usr_123",
      "createdAt": "2026-12-05T10:00:00Z",
      "activatedBy": "usr_123",
      "activatedAt": "2026-12-05T12:00:00Z",
      "effectiveFrom": "2026-12-06",
      "cutoverAt": "2026-12-05T12:00:00Z"
    }
  ],
  "page": 1,
  "pageSize": 20,
  "total": 3,
  "totalPages": 1
}
```

## `GET /sla-policy/versions/{versionId}`

`versionId` é inteiro. Resposta `200` com `SlaPolicyVersion`. `404` com
`sla_policy_version_not_found` quando o ID não existe.

## `POST /sla-policy/versions`

Cria uma versão em `draft` com o payload atômico completo. Todos os blocos são
obrigatórios; uma versão parcial não é aceita.

```json
{
  "justification": "Revisão trimestral das metas",
  "stages": [
    { "stageKey": "assignment", "slaEnabled": true },
    { "stageKey": "triage", "slaEnabled": true },
    { "stageKey": "mapping", "slaEnabled": true },
    { "stageKey": "development", "slaEnabled": true },
    { "stageKey": "homologation", "slaEnabled": true }
  ],
  "targets": [
    {
      "stageKey": "assignment",
      "context": "assignment_triage",
      "priorityId": 4,
      "targetMinutes": 240
    },
    {
      "stageKey": "assignment",
      "context": "assignment_mapping",
      "priorityId": 4,
      "targetMinutes": 240
    },
    { "stageKey": "triage", "context": null, "priorityId": 4, "targetMinutes": 480 }
  ],
  "development": { "defaultHours": 40, "minHours": 4, "maxHours": 160 },
  "calendar": {
    "timezone": "America/Sao_Paulo",
    "intervals": [
      { "weekday": 1, "startTime": "09:00", "endTime": "12:00" },
      { "weekday": 1, "startTime": "13:00", "endTime": "18:00" }
    ],
    "holidays": []
  },
  "consumptionTriggers": [
    { "stageKey": "triage", "thresholdPercent": 70 },
    { "stageKey": "triage", "thresholdPercent": 90 },
    { "stageKey": "triage", "thresholdPercent": 100 }
  ]
}
```

Resposta `201` com `SlaPolicyVersion` (`state: "draft"`).

O bloco `calendar` é persistido com **grade livre**: `timezone` explícito
(nome IANA, validado e canonicalizado na criação; inválido responde `400`),
`weekday` de 1 a 7 e horários `HH:mm`, desde que `startTime < endTime` e sem
intervalos duplicados. Os valores de fábrica — `America/Sao_Paulo`, segunda a
sexta, 09h–12h e 13h–18h, totalizando oito horas úteis por dia, sem feriados —
são default, não uma restrição de configuração. Feriados são datas concretas com
nome, descrição opcional e escopo `national` (`scopeValue` nulo), `state`
(`scopeValue` = UF) ou `municipal` (`scopeValue` = código IBGE de 7 dígitos do
município); não há recorrência automática. O calendário é global: feriado
cadastrado vale para todas as solicitações da versão, sem filtro por
localidade. Ponto facultativo conta como dia útil salvo se cadastrado como feriado.

O bloco `consumptionTriggers` corresponde ao "alerta de consumo" da política de
produto. Cada limiar é inteiro de 1 a 100 e não pode repetir o mesmo valor na
mesma etapa; uma etapa pode ter vários limiares. Conforme a política v2.2 §7.1:
70% é indicador visual de atenção; 90% notifica o responsável pelo ciclo; 100%
notifica o responsável e os Administradores, marcando o vencimento. Cada gatilho
dispara no máximo uma vez por ciclo e não há escalonamento automático. Nesta
fatia o gatilho apenas é configurado e auditado; a emissão depende do motor.

Na criação da versão, os blocos que divergem da versão vigente geram eventos de
auditoria próprios: `sla_calendar.update`, `sla_holiday.create`/`remove` e
`sla_alert_rule.update`, com autor, momento e valores anterior e novo. A troca de
nome ou de descrição no mesmo feriado gera `remove` + `create`, porque o catálogo
de auditoria não possui `sla_holiday.update`. Versão é imutável; alterar
calendário, feriado ou limiar sempre cria outra versão.

Validações e códigos estáveis:

| Situação                                                    | Status | `code`                                         |
| ----------------------------------------------------------- | ------ | ---------------------------------------------- |
| Body inválido ou justificativa vazia                        | 400    | `validation_error`                             |
| Matriz incompleta para alguma prioridade/contexto           | 400    | `sla_target_incomplete`                        |
| Número de versão já existente (concorrência)                | 409    | `sla_policy_version_conflict`                  |
| Contexto informado em etapa que não é `assignment`          | 400    | `sla_target_context_invalid`                   |
| Linha de meta em `development`                              | 400    | `sla_target_stage_invalid`                     |
| `slaEnabled=false` com meta ativa                           | 409    | `sla_enabled_target_conflict`                  |
| Limites de desenvolvimento fora de 4–160h ou inconsistentes | 400    | `sla_development_bounds_invalid`               |
| Limiar fora de 1–100 ou duplicado                           | 400    | `sla_threshold_invalid`                        |
| Etapa desconhecida                                          | 400    | `sla_stage_unknown`                            |
| Etapa duplicada ou ausente no catálogo fixo                 | 400    | `sla_stage_duplicate` / `sla_stage_incomplete` |
| Intervalo de expediente duplicado                           | 400    | `sla_calendar_interval_duplicate`              |
| Feriado duplicado na mesma data/escopo                      | 400    | `sla_holiday_duplicate`                        |
| Fuso IANA desconhecido ou abrangência fora do formato       | 400    | `validation_error`                             |
| Sem permissão                                               | 403    | envelope padrão                                |

## `POST /sla-policy/versions/{versionId}/activate`

Corpo opcional: `{ "justification": "..." }` registra o motivo desta ativação
na auditoria; sem ele, vale a justificativa da criação da versão. Ativa a
versão — rascunho na primeira vez ou substituída, em **reativação** —, registra
autor, momento, vigência e data de corte, e marca a anterior como `superseded`.
O conteúdo da versão nunca muda; `activatedAt`/`effectiveFrom`/`cutoverAt`
passam a refletir esta ativação.

Resposta `200` com `SlaPolicyActiveResponse`. Erros:

| Situação           | Status | `code`                              |
| ------------------ | ------ | ----------------------------------- |
| Versão inexistente | 404    | `sla_policy_version_not_found`      |
| Versão já ativa    | 409    | `sla_policy_version_already_active` |
| Sem permissão      | 403    | envelope padrão                     |

## Schemas

**`SlaPolicyVersion`**: `versionId`, `versionNumber`, `state`, `justification`,
`createdBy`, `createdAt`, `activatedBy?`, `activatedAt?`, `effectiveFrom?`,
`cutoverAt?`, `stages`, `targets`, `development`, `calendar`, `consumptionTriggers`.

**`SlaStagePolicy`**: `stageKey` (enum das cinco etapas), `slaEnabled`.

**`SlaTarget`**: `stageKey` (sem `development`), `context`
(`assignment_triage` | `assignment_mapping` | `null`), `priorityId` (inteiro),
`targetMinutes` (inteiro positivo).

**`SlaDevelopmentParams`**: `defaultHours`, `minHours`, `maxHours`.

**`SlaCalendar`**: `timezone`, `intervals` (`weekday` 1–7, `startTime`,
`endTime`), `holidays` (`date`, `name`, `scope`, `scopeValue`, `description?`).
Grade livre; fábrica em `America/Sao_Paulo`, segunda a sexta, 09h–12h e 13h–18h, sem
feriados.

**`SlaTimezoneListResponse`**: `data` — lista de nomes IANA aceitos em
`calendar.timezone`.

**`SlaConsumptionTrigger`**: `stageKey`, `thresholdPercent` (1–100). 70% é
indicador visual; 90% notifica o responsável; 100% notifica responsável e
Administradores e marca o vencimento. Um disparo por limiar por ciclo; sem
escalonamento automático.

**`SlaPolicyActiveResponse`**: `SlaPolicyVersion` com `state = "active"` e
`effectiveFrom`, `cutoverAt` obrigatórios.

## Fora do contrato

Leitura por Solicitante, override de meta, pausa/retomada, escalonamento,
consulta de ciclos e notificações de consumo: dependem do motor e não entram
nesta proposta.
