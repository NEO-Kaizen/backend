# Persistência do SLA

## Issues relacionadas

- Fatia A do RF10 — Política de SLA parametrizável (ver `docs/rules/sla.md`).

## Objetivo

Documentar o schema do domínio de SLA: políticas, calendário, matriz de prazos, mapeamento de Status, relógios, pausas e alertas. As regras de negócio estão em [`docs/rules/sla.md`](../rules/sla.md); o contrato HTTP está em [`src/docs/`](../../src/docs/). A fonte de verdade do schema é o diretório `migrations/`.

## Convenções

Domínio novo `sla`, dono de suas tabelas e migrations (ADR-0004). Chaves UUID v4 para as entidades novas, nomes em `snake_case`, constraints nomeadas (`uk_`, `ck_`, `idx_`), tempos em UTC e portabilidade entre dialetos via Knex (ADR-0003/ADR-0009). As referências a Status e Prioridades usam as chaves inteiras existentes (`statuses.status_id`, `priorities.priority_id`), lidas por porta — não por consulta direta a outro domínio.

## Visão geral

| Tabela                    | Finalidade                                   |
| ------------------------- | -------------------------------------------- |
| `sla_policies`            | A política                                   |
| `sla_calendars`           | Calendário reutilizável, com fuso            |
| `sla_calendar_hours`      | Jornada semanal                              |
| `sla_calendar_exceptions` | Feriados e exceções                          |
| `sla_stages`              | Trechos da política                          |
| `sla_stage_statuses`      | Status que pertencem ao Trecho               |
| `sla_targets`             | Matriz de prazos (Trecho × Prioridade)       |
| `sla_alert_rules`         | Limiares e destinatários                     |
| `sla_policy_categories`   | Associação opcional por Categoria            |
| `sla_clocks`              | Relógio por solicitação e Trecho             |
| `sla_pauses`              | Pausas do relógio                            |
| `sla_alerts_sent`         | Alertas emitidos (idempotência)              |
| `status_transitions`      | Histórico de transições de Status (ADR-0010) |

## Tabela `sla_policies`

| Campo            | Tipo        | Restrição / Default              |
| ---------------- | ----------- | -------------------------------- |
| `policy_id`      | UUID        | PK, `gen_random_uuid()`          |
| `name`           | VARCHAR     | NOT NULL, `uk_sla_policies_name` |
| `description`    | TEXT        | NULL permitido                   |
| `calendar_id`    | UUID        | FK `sla_calendars` (RESTRICT)    |
| `is_active`      | BOOLEAN     | NOT NULL, DEFAULT TRUE           |
| `is_default`     | BOOLEAN     | NOT NULL, DEFAULT FALSE          |
| `policy_version` | INTEGER     | NOT NULL, DEFAULT 1              |
| `created_at`     | TIMESTAMPTZ | DEFAULT `CURRENT_TIMESTAMP`      |
| `updated_at`     | TIMESTAMPTZ | NULL permitido                   |

- `policy_version` é incrementada a cada edição e é congelada no relógio no início do Trecho (ADR-0012).
- índice único parcial para garantir no máximo uma política padrão ativa.
- Política em uso por relógio ou histórico é desativada, não excluída (RN-SLA-14).

## Tabela `sla_calendars`

| Campo         | Tipo    | Restrição / Default                   |
| ------------- | ------- | ------------------------------------- |
| `calendar_id` | UUID    | PK                                    |
| `name`        | VARCHAR | NOT NULL, único                       |
| `timezone`    | VARCHAR | NOT NULL, DEFAULT `America/Sao_Paulo` |

O calendário é reutilizável: várias políticas podem apontar para o mesmo `calendar_id`.

## Tabelas `sla_calendar_hours` e `sla_calendar_exceptions`

- `sla_calendar_hours`: `calendar_id` (FK), `weekday` (0–6), `start_time`, `end_time`, `break_start`, `break_end`. CHECK de fim depois do início, intervalos dentro da jornada e sem sobreposição.
- `sla_calendar_exceptions`: `calendar_id` (FK), `date`, `name`, `kind` (`closed`/`reduced`) e horários opcionais para jornada reduzida. Data única por calendário.

## Tabela `sla_stages`

`stage_id` (UUID, PK), `policy_id` (FK), `key` (chave do Trecho, estável), `name`, `display_order`. A chave do Trecho não é a chave de Status: Status são referenciados por `status_id`.

## Tabela `sla_stage_statuses`

`stage_id` (FK) + `status_id` (FK `statuses.status_id`). UNIQUE por par. Só aceita Status ativos; ausência de linha significa "sem etapa".

## Tabela `sla_targets`

| Campo            | Tipo    | Restrição                                            |
| ---------------- | ------- | ---------------------------------------------------- |
| `stage_id`       | UUID    | FK `sla_stages`                                      |
| `priority_id`    | INTEGER | FK `priorities.priority_id`, NULL = "Sem prioridade" |
| `target_minutes` | INTEGER | CHECK > 0                                            |

- `ck_sla_targets_target_minutes_positive`.
- UNIQUE por `(stage_id, priority_id)` com tratamento explícito de NULL (`UNIQUE NULLS NOT DISTINCT` ou índice único parcial `WHERE priority_id IS NULL`), para permitir uma única linha "Sem prioridade" por Trecho.
- Célula ausente = sem SLA para aquela combinação; o fallback "Sem prioridade" é aplicado pelo domínio.

## Tabela `sla_alert_rules`

`policy_id` (FK), `threshold_percent` (CHECK 1–100, sem repetição por política), `notify_responsible`, `notify_visualizer` (o documento externo dizia "Gestor"; no glossário o perfil é Visualizador), `channels`.

## Tabela `sla_policy_categories`

`policy_id` (FK) + `category_id` (FK `categories.category_id`), UNIQUE por par. Associação opcional; sem associação vale a política padrão.

## Tabela `sla_clocks`

| Campo              | Tipo        | Finalidade                                |
| ------------------ | ----------- | ----------------------------------------- |
| `clock_id`         | UUID        | PK                                        |
| `request_id`       | BIGINT      | FK `requests.request_id`                  |
| `cycle`            | INTEGER     | Ciclo de SLA (reabertura incrementa)      |
| `stage_key`        | VARCHAR     | Trecho corrente                           |
| `policy_id`        | UUID        | Política resolvida no início do Ciclo     |
| `policy_version`   | INTEGER     | Versão congelada (snapshot)               |
| `target_minutes`   | INTEGER     | Prazo-alvo congelado (snapshot)           |
| `started_at`       | TIMESTAMPTZ | Início do Trecho                          |
| `ended_at`         | TIMESTAMPTZ | Fim do Trecho                             |
| `consumed_minutes` | INTEGER     | Consumo materializado                     |
| `state`            | ENUM        | `parado`/`correndo`/`pausado`/`encerrado` |

- UNIQUE por `(request_id, cycle, stage_key)`.
- `consumed_minutes` é recomputado do zero a partir de `status_transitions` + `sla_pauses` na mesma transação de escrita, com lock de linha no relógio; job de reconciliação não altera a leitura.

## Tabela `sla_pauses`

`pause_id` (UUID, PK), `clock_id` (FK), `reason` (`requester`/`third_party`), `started_at`, `ended_at`, `note`, `created_by_user_id`. Pausa de terceiro exige motivo e é auditada; sobreposições contam uma vez.

## Tabela `sla_alerts_sent`

`clock_id` (FK), `threshold_percent`, `sent_at`. UNIQUE por `(clock_id, threshold_percent)` garante que cada limiar dispare no máximo uma vez por Trecho e Ciclo.

## Tabela `status_transitions`

`transition_id` (UUID, PK), `request_id` (FK), `from_status_id` / `to_status_id` (FK `statuses`), `occurred_at` (TIMESTAMPTZ), `actor_user_id`. Alimentada pelo mesmo evento que grava a auditoria, na mesma transação (ADR-0010). Serve ao relógio, ao RF13, ao RF15 e ao RF32.

## Auditoria

A CHECK `chk_audit_history_entity_type` precisa ser estendida por migration para aceitar `sla_policy`, `sla_calendar` e `sla_pause`. Ações: criação, atualização, ativação, desativação, definição como padrão, pausa e retomada, com valor anterior e novo. `audit_history` permanece append-only.

## Migration e seed

- Criar as tabelas acima com constraints nomeadas e índices por `request_id`, `clock_id`, `policy_id` e `calendar_id`.
- Semear uma Política Padrão e um Calendário Fictício com os valores hipotéticos da matriz (Triagem 8 h; Mapeamento 80/40/24/16; Homologação 40/24/16/8), editáveis pelo Administrador (SLA-N09).
- A mudança de semântica de `overdue` (de Prazo desejado vencido para estouro de SLA) é contratual e exige `npm run docs:openapi` + `npm run docs:openapi:check` no PR de implementação.
