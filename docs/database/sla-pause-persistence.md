# Persistência da pausa de SLA

> Assunto distinto do modelo de persistência da política de SLA (RF10), em
> [`sla-persistence.md`](sla-persistence.md).

## Issue relacionada

Issue #264 — BACKEND (RF14) Implementar pausa e retomada do SLA com motivo e
períodos.

## Objetivo

Documentar o ledger `sla_pauses`, que registra intervalos de pausa do SLA por
solicitação. O cálculo oficial de consumo, calendário e ciclos de etapa não é
desta camada.

## Visão geral

A pausa é um intervalo:

```text
[ started_at, ended_at ?? now ]
```

O ledger é indexado por `request_id`. Não existe `cycle_id` nesta entrega: o
motor de SLA recorta os intervalos pela janela do ciclo ativo:

```text
pausa efetiva no ciclo = união(pausas) ∩ [cycle.startedAt, cycle.endedAt ?? now]
```

O índice único parcial `uk_sla_pauses_open` garante **no máximo uma pausa aberta
por solicitação** (`ended_at IS NULL`).

### Diagrama de relacionamento

```mermaid
erDiagram
    REQUESTS ||--o{ SLA_PAUSES : has
    STATUSES ||--o{ SLA_PAUSES : snapshots
    USERS ||--o{ SLA_PAUSES : created_by
    USERS ||--o{ SLA_PAUSES : ended_by

    SLA_PAUSES {
        uuid pause_id PK
        bigint request_id FK
        sla_pause_reason reason
        text justification
        text dependency_description
        varchar supplier_name
        varchar external_protocol
        integer status_id_at_pause FK
        varchar status_name_at_pause
        timestamptz started_at
        timestamptz ended_at
        integer created_by_user_id FK
        integer ended_by_user_id FK
        text resume_note
        timestamptz created_at
    }
```

## Tabela `sla_pauses`

| Campo                    | Tipo         | Obrigatório | Restrição / Default                             | Finalidade                                      |
| ------------------------ | ------------ | ----------- | ----------------------------------------------- | ----------------------------------------------- |
| `pause_id`               | UUID         | Sim         | PK, `gen_random_uuid()`                         | Identificador da pausa                          |
| `request_id`             | BIGINT       | Sim         | FK `requests.request_id` (CASCADE)              | Solicitação pausada                             |
| `reason`                 | ENUM         | Sim         | `sla_pause_reason` (`requester`, `third_party`) | Motivo da pausa                                 |
| `justification`          | TEXT         | Sim         | 3–1.000 caracteres após `trim` (aplicação)      | Por que o SLA foi pausado                       |
| `dependency_description` | TEXT         | Sim         | 3–1.000 caracteres após `trim` (aplicação)      | Dependência externa aguardada                   |
| `supplier_name`          | VARCHAR(150) | Não         | Obrigatório quando `reason = 'third_party'`     | Fornecedor ou terceiro                          |
| `external_protocol`      | VARCHAR(100) | Não         | —                                               | Protocolo externo do fornecedor                 |
| `status_id_at_pause`     | INTEGER      | Não         | FK `statuses.status_id` (SET NULL)              | Snapshot do Status na abertura                  |
| `status_name_at_pause`   | VARCHAR(100) | Não         | Exigido quando há `status_id_at_pause`          | Snapshot do nome do Status                      |
| `started_at`             | TIMESTAMPTZ  | Sim         | Default `CURRENT_TIMESTAMP`                     | Início da pausa                                 |
| `ended_at`               | TIMESTAMPTZ  | Não         | `ended_at > started_at`                         | Fim da pausa                                    |
| `created_by_user_id`     | INTEGER      | Não         | FK `users.user_id` (SET NULL)                   | Quem pausou                                     |
| `ended_by_user_id`       | INTEGER      | Não         | FK `users.user_id` (SET NULL)                   | Quem retomou; `NULL` no encerramento do sistema |
| `resume_note`            | TEXT         | Não         | Só existe com `ended_at`                        | Como a dependência foi recebida                 |
| `created_at`             | TIMESTAMPTZ  | Sim         | Default `CURRENT_TIMESTAMP`                     | Criação do registro                             |

### Constraints e índices

- `ck_sla_pauses_period`: `ended_at IS NULL OR ended_at > started_at`.
- `ck_sla_pauses_third_party_supplier`: `third_party` exige fornecedor não vazio.
- `ck_sla_pauses_resume_note`: `resume_note` só existe com `ended_at`.
- `ck_sla_pauses_status_snapshot`: `status_id_at_pause` exige
  `status_name_at_pause`.
- `uk_sla_pauses_open`: único parcial em `(request_id) WHERE ended_at IS NULL`.
- `idx_sla_pauses_request_started`: `(request_id, started_at DESC)`.

O snapshot do Status é textual de propósito: renomear o Status não reescreve o
histórico. Se o Status for excluído, a FK vira `NULL` e o nome permanece.

## Encerramento automático

O módulo expõe `closeOpenPause(trx, requestId, endedAt)`, chamado na **mesma
transação** da transição para Status terminal. A função:

1. bloqueia a pausa aberta (`FOR UPDATE`);
2. grava `ended_at`, `ended_by_user_id = NULL` e a nota de sistema;
3. audita `sla_pause.resume` com `userId: null` e `changeOrigin: "system"`.

O motor de ciclos deve chamar a mesma função ao encerrar um ciclo de etapa.

## Permissões

A leitura do estado usa `request:read`; pausar e retomar usam
`request:sla_pause`, ambas com custódia `assigned`/`all`. A migration
`20261204120100_backfill_request_sla_pause_permission.js` concede a chave aos
perfis base já semeados (Analista `assigned`; Administrador e Admin Root
`all`).

## Migrations

- `migrations/20261204120000_create_sla_pauses.js`
- `migrations/20261204120100_backfill_request_sla_pause_permission.js`
- `migrations/20261204120200_add_sla_pause_audit_entity_type.js`
