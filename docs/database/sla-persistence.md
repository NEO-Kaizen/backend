# Persistência da política de SLA (RF10)

Modelo implementado pela fundação da RF10 (issue #293). O documento registra o
desenho acordado no [plano](../rf10-sla-policy.md) e nas [regras](../rules/sla.md),
com as decisões tomadas na implementação.

Convenções: tabelas e colunas em `snake_case`, DTOs em `camelCase`, tempos em
`timestamptz`, datas puras em `date`, IDs de catálogo como inteiro e IDs de
usuário como texto. Toda escrita é transacional e auditable na mesma transação,
como em `system_settings`.

## Metadados de etapa para o relatório RF15 (Fase A)

A migration `20261209150000_add_sla_stage_metadata.js` cria o catálogo fixo
`sla_stages` com IDs 1–5 (`assignment`, `triage`, `mapping`, `development` e
`homologation`) e adiciona `stage_id`, `next_stage_id` e `sla_mode` em
`statuses`. As FKs usam IDs; `stage_key` é apenas o rótulo legível.

Os 17 status normativos são classificados conforme `politicas-sla.md` §3.3.
Os status legados 18–22 ficam explicitamente fora das etapas:
`stage_id=NULL`, `next_stage_id=NULL` e `sla_mode='none'`. O valor de
`is_terminal` continua sendo o cadastro atual do Status; a migração não altera
essa propriedade. Status customizáveis criados posteriormente recebem os mesmos
defaults. Esta classificação suporta métricas de tempo corrido; não implementa
política, metas, ciclos ou cálculo de conformidade de SLA.

## Visão geral

Uma política global, versionada. A versão contém metas, habilitação de etapa,
parâmetros de desenvolvimento e gatilhos; calendário e feriados são filhos da
versão. Solicitações não são alteradas por este modelo: o vínculo entre
solicitação e versão será introduzido quando o motor existir.

| Tabela                   | Papel                                                           |
| ------------------------ | --------------------------------------------------------------- |
| `sla_policy_versions`    | Cabeçalho da versão, estado, ativação, vigência e data de corte |
| `sla_stage_policies`     | `slaEnabled` por etapa da versão                                |
| `sla_targets`            | Matriz de metas por etapa, contexto e prioridade                |
| `sla_development_params` | Default, mínimo e máximo do prazo manual                        |
| `sla_calendars`          | Fuso e dados gerais do calendário da versão                     |
| `sla_calendar_intervals` | Intervalos de expediente por dia da semana                      |
| `sla_holidays`           | Feriados com data concreta, nome e escopo                       |
| `sla_alert_rules`        | Limiares de _Gatilho de consumo_ por etapa                      |

## Decisões de implementação

- A versão de fábrica é a **versão 1, ativa**, criada de forma idempotente pela
  migration de dados `20261205120200_seed_default_sla_policy.js`. A migration
  usa o sentinela `seed` em `created_by`/`activated_by`, registra
  `effective_from` como a data corrente em `America/Sao_Paulo` e
  `cutover_at`/`activated_at` com o instante da execução.
- A migration é auto-contida: os defaults são o snapshot de fábrica daquele
  ponto do tempo e não importam `src/` (o artefato de produção não inclui
  `src/`). Como `sla_targets.priority_id` referencia `priorities` e o seed 003
  roda depois das migrations, a migration garante as quatro prioridades
  canônicas com `onConflict(...).ignore()` antes de inserir as metas. Em banco
  já existente, as prioridades não são alteradas.
- `GET /sla-policy` responde `404 sla_policy_no_active_version` enquanto não
  houver versão ativa; o contrato não inventa uma versão implícita.
- Os filhos da versão usam `ON DELETE CASCADE` no banco; apagar a versão remove
  etapas, metas, parâmetros, calendário, intervalos, feriados e gatilhos.
- A migration audita a criação e a ativação de bootstrap como ações de sistema:
  `sla_policy.create` e `sla_policy.activate`, com autor nulo e origem
  `system`. O `down` remove a versão e esses dois eventos com o bypass
  controlado do trigger append-only, para que o rollback do CHECK de
  `entity_type` funcione. A primeira escrita administrativa auditada é a criação
  de versão da #294.
- A leitura da versão vigente é uma **única operação lógica**: uma transação de
  leitura com consultas sequenciais na mesma connection. Não é uma única query
  SQL consolidada nem um snapshot repetível — a transação usa `READ COMMITTED`,
  o padrão do Postgres. O cache em processo evita repetir a composição a cada
  requisição; a ausência de versão ativa não entra no cache.
- Criação e ativação acontecem em uma transação com lock advisory
  (`pg_advisory_xact_lock`) para serializar a numeração e a troca da versão
  vigente. `sla_policy.create` registra o payload completo como `new_value`;
  `sla_policy.activate` registra o snapshot completo da versão anterior e o da
  vigente; o `note` é a justificativa informada na ativação ou, sem ela, a
  justificativa da versão. Na criação, os
  blocos de calendário, feriados e gatilhos que divergem da versão vigente
  geram eventos próprios com `previous_value` e `new_value`. A criação de um
  rascunho não altera a vigente e não invalida cache; a ativação invalida
  `sla:active-policy` depois do commit.

## `sla_policy_versions`

```sql
policy_version_id  serial          primary key
version_number     integer         not null unique
state              text            not null check (state in ('draft','active','superseded'))
justification      text            not null
created_by         text            not null
created_at         timestamptz     not null default now()
activated_by       text
activated_at       timestamptz
effective_from     date
cutover_at         timestamptz
```

- `state = 'active'` exige `activated_by`, `activated_at`, `effective_from` e
  `cutover_at` preenchidos.
- Índice parcial `unique (state) where state = 'active'` garante uma única
  versão vigente.
- O conteúdo da versão é imutável; as transições `draft → active`,
  `active → superseded` e `superseded → active` (reativação) alteram apenas
  `state` e os campos de ativação (ADR 0014 e adendo). Uma segunda ativação
  sobrescreve `activated_*`/`effective_from`/`cutover_at` na linha; o
  histórico de ativações fica nos eventos `sla_policy.activate` da auditoria.

## `sla_stage_policies`

```sql
policy_version_id  integer  not null references sla_policy_versions(policy_version_id)
stage_key          text     not null check (stage_key in
                             ('assignment','triage','mapping','development','homologation'))
sla_enabled        boolean  not null default true
primary key (policy_version_id, stage_key)
```

- Uma linha por etapa em cada versão; o catálogo de etapas é fixo, não seed
  administrável.

## `sla_targets`

```sql
target_id          serial   primary key
policy_version_id  integer  not null references sla_policy_versions(policy_version_id)
stage_key          text     not null check (stage_key in
                             ('assignment','triage','mapping','homologation'))
context            text     null check (context in ('assignment_triage','assignment_mapping'))
priority_id        integer  not null references priorities(priority_id)
target_minutes     integer  not null check (target_minutes > 0)
```

- `context` é preenchido somente em `assignment` e distingue os dois destinos da
  distribuição; nas demais etapas é `null`.
- `unique` por `(policy_version_id, stage_key, coalesce(context, ''), priority_id)`.
- `development` não tem linha: o prazo é manual, com limites em
  `sla_development_params`.
- A matriz completa exige uma linha para cada prioridade cadastrada; a validação
  acontece na criação da versão.

## `sla_development_params`

```sql
policy_version_id  integer  primary key references sla_policy_versions(policy_version_id)
default_hours      integer  not null check (default_hours between 1 and 160)
min_hours          integer  not null check (min_hours between 1 and 160)
max_hours          integer  not null check (max_hours between 1 and 160)
check (min_hours <= default_hours and default_hours <= max_hours)
```

Valores de fábrica: 40/4/160.

## `sla_calendars` e `sla_calendar_intervals`

```sql
-- sla_calendars
policy_version_id  integer  primary key references sla_policy_versions(policy_version_id)
timezone           text     not null default 'America/Sao_Paulo'

-- sla_calendar_intervals
interval_id        serial   primary key
calendar_version_id integer not null references sla_calendars(policy_version_id)
weekday            smallint not null check (weekday between 1 and 7)
start_time         time     not null
end_time           time     not null
check (start_time < end_time)
unique (calendar_version_id, weekday, start_time)
```

- O `timezone` gravado é sempre um nome IANA na forma canônica: a criação da
  versão valida e canonicaliza via Intl/ICU e rejeita fuso desconhecido, em
  vez de deixar a ativação falhar no `AT TIME ZONE` do Postgres.
- O intervalo de almoço é a ausência de intervalo entre 12h e 13h: não há coluna
  de pausa, porque o consumo é a soma dos intervalos, não um bloco corrido.
- Grade de fábrica: segunda a sexta (`1` a `5`), `09:00–12:00` e `13:00–18:00`,
  totalizando oito horas úteis por dia.

## `sla_holidays`

```sql
holiday_id          serial   primary key
calendar_version_id integer  not null references sla_calendars(policy_version_id)
holiday_date        date     not null
name                text     not null
scope               text     not null check (scope in ('national','state','municipal'))
scope_value         text     null
description         text     null
created_by          text     not null
created_at          timestamptz not null default now()
unique (calendar_version_id, holiday_date, scope, coalesce(scope_value, ''))
check ck_sla_holidays_scope_value (
  (scope = 'national'  and scope_value is null)
  or (scope = 'state'     and scope_value in ('RO','AC','AM', /* ... 27 UFs ... */ 'DF'))
  or (scope = 'municipal' and scope_value ~ '^[0-9]{7}$'
      and substring(scope_value, 1, 2) in ('11','12', /* ... prefixos IBGE ... */ '53'))
)
```

- Data concreta e nome, sem recorrência automática (ADR 0015); `description`
  é opcional. `scope_value` é a UF no estadual e o código IBGE de 7 dígitos
  no municipal (formato, UF e prefixo validados na aplicação e no CHECK
  acima; a existência do município não é conferida em nenhuma das duas
  camadas — vem do seletor da UI sobre a tabela do IBGE); é `null` para
  feriado nacional. O escopo é classificatório: o feriado vale para toda a
  política, sem filtro por localidade (consideração futura do motor).
- A migration de ajuste normaliza UF em caixa/espaços divergentes e código
  municipal com espaços antes do CHECK; linha legada com `scope_value` em
  texto livre (ex.: nome do município) não tem conversão automática e
  precisa ser mapeada para o código IBGE antes da aplicação.
- Configuração de fábrica: nenhum feriado cadastrado.

## `sla_alert_rules`

```sql
alert_rule_id      serial   primary key
policy_version_id  integer  not null references sla_policy_versions(policy_version_id)
stage_key          text     not null check (stage_key in
                           ('assignment','triage','mapping','development','homologation'))
threshold_percent  integer  not null check (threshold_percent between 1 and 100)
unique (policy_version_id, stage_key, threshold_percent)
```

- Defaults de fábrica: 70, 90 e 100 para cada etapa.
- A tabela guarda a configuração do gatilho, não o disparo (ADR 0016). 70% é
  indicador visual; 90% e 100% originam Notificação interna quando o motor
  existir. Não há recorrência automática nem escalonamento.

## Auditoria

O CHECK `chk_audit_history_entity_type` foi ampliado com `sla_policy`,
`sla_calendar`, `sla_holiday` e `sla_alert_rule`, e registra as ações no
catálogo tipado de auditoria (`sla_policy.create`, `sla_policy.activate`,
`sla_calendar.update`, `sla_holiday.create`, `sla_holiday.remove`,
`sla_alert_rule.update`). Cada registro guarda `previous_value` e `new_value` em
JSON canônico, autor e momento da transação.

Na criação de uma versão, a implementação compara os blocos com a versão vigente
e grava os eventos que mudaram, usando o identificador da versão criada como
`entity_id`:

- `sla_calendar.update`: `timezone` e intervalos, com o valor vigente e o novo.
- `sla_holiday.create`/`remove`: um evento por feriado incluído ou removido; a
  troca de nome ou de descrição no mesmo feriado gera `remove` + `create`.
- `sla_alert_rule.update`: a lista ordenada de limiares por etapa.

Blocos iguais à versão vigente não geram evento, e todas as entradas são
gravadas na mesma transação de `sla_policy.create`.

## Fora do modelo nesta entrega

- `sla_cycles`, `sla_clocks`, `sla_pauses`, `sla_waits`, `sla_alerts_sent` e
  `status_transitions`: pertencem ao motor.
- Coluna de versão em `requests`: o vínculo solicitação ↔ versão será definido
  com o motor; o planejamento registra apenas a regra de grandfathering.
- O vínculo de etapa/status da RF15 existe separadamente para o relatório de
  Fase A. `isTerminal` e `isCore` continuam pertencendo ao catálogo de Status.
- Múltiplas políticas ou coluna `is_default`: decisão rejeitada no ADR 0014.

## Implementação (issue #293)

1. `migrations/20261205120000_create_sla_policy_schema.js` — tabelas acima,
   constraints, índice parcial de versão ativa e FKs em cascata; `up` e `down`
   reversíveis.
2. `migrations/20261205120100_extend_audit_history_sla_entities.js` — amplia o
   CHECK de `entity_type` com as quatro entidades de SLA.
3. `migrations/20261205120200_seed_default_sla_policy.js` — versão 1 ativa com
   os defaults de metas, etapas, desenvolvimento, calendário e gatilhos;
   idempotente, sem feriados, com bootstrap auditado e prioridades garantidas
   de forma não destrutiva.
4. `migrations/20261205120300_adjust_sla_holidays_name_and_scope.js` — adiciona
   `name` (backfill a partir de `description`), torna `description` anulável e
   fecha o formato de `scope_value` por escopo (UF ou código IBGE); o `down`
   restaura `description` a partir de `name` onde ela estiver nula.
