# Persistência dos Conectores (RF31 / issues #356 e #357)

## Objetivo

Guardar a configuração global do Conector de e-mail e as **operações duráveis**
de entrega externa. A operação nasce na mesma transação do ato de domínio —
pela seam `emitNotification(trx, evento)` — e o envio acontece depois do commit
(ADR 0019). A credencial é cifrada com a chave-mestra do ambiente (ADR 0020).

```mermaid
erDiagram
  connector_configs }o..o{ external_operations : "connector_kind (textual, sem FK)"
  external_operations ||--o{ delivery_attempts : "registra"
  users ||--o{ connector_configs : "atualiza"
  users ||--o{ external_operations : "destinatario"
```

## `connector_configs`

Instância única por finalidade (`kind = email`), com `provider = smtp`.

| Campo                   | Tipo         | Obrigatório | Restrição / Default                             | Finalidade                                         |
| ----------------------- | ------------ | ----------- | ----------------------------------------------- | -------------------------------------------------- |
| `connector_id`          | uuid         | sim         | `gen_random_uuid()`                             | Identificador interno                              |
| `kind`                  | varchar(20)  | sim         | único; `ck_connector_configs_kind`              | Finalidade; hoje só `email`                        |
| `provider`              | varchar(40)  | sim         | default `smtp`; `ck_connector_configs_provider` | Transporte genérico                                |
| `host`                  | varchar(255) | não         | —                                               | Servidor SMTP (validado contra destinos públicos)  |
| `port`                  | integer      | não         | `ck_connector_configs_port` (1–65535)           | Porta SMTP (TLS implícito em 465)                  |
| `sender_email`          | varchar(320) | não         | —                                               | Remetente e usuário de autenticação                |
| `sender_name`           | varchar(120) | não         | —                                               | Nome de exibição                                   |
| `credential_ciphertext` | text         | não         | —                                               | Segredo cifrado (AES-256-GCM)                      |
| `credential_iv`         | text         | não         | —                                               | IV da cifragem                                     |
| `credential_tag`        | text         | não         | —                                               | Tag de autenticidade                               |
| `is_active`             | boolean      | sim         | `false`                                         | Liga/desliga o Conector                            |
| `last_sync_at`          | timestamptz  | não         | —                                               | Último sucesso de envio operacional                |
| `last_error`            | text         | não         | —                                               | Último erro operacional sanitizado                 |
| `last_error_kind`       | varchar(24)  | não         | `ck_connector_configs_last_error_kind`          | `auth`, `configuration`, `provider` ou `transient` |
| `has_tested`            | boolean      | sim         | default `false`                                 | Já houve teste real pela configuração vigente      |
| `last_test_at`          | timestamptz  | não         | —                                               | Instante do último teste real                      |
| `last_test_result`      | varchar(16)  | não         | `ck_connector_configs_last_test_result`         | `success` ou `failure`                             |
| `updated_by`            | integer      | não         | FK `users(user_id)` `ON DELETE SET NULL`        | Autor da última alteração                          |
| `created_at`            | timestamptz  | sim         | `now()`                                         | Criação                                            |
| `updated_at`            | timestamptz  | sim         | `now()`                                         | Atualização                                        |

Resultado de teste é separado de `last_error*` e `last_sync_at`: o teste não
contamina a saúde operacional do envio e só é registrado se a configuração
testada ainda for a vigente. Alterar credencial/host/porta/remetente/provider
limpa `last_error`, `last_error_kind`, `has_tested`, `last_test_at` e
`last_test_result` na mesma transação do `PATCH`.

## `external_operations`

| Campo                 | Tipo         | Obrigatório | Restrição / Default                                            | Finalidade                          |
| --------------------- | ------------ | ----------- | -------------------------------------------------------------- | ----------------------------------- |
| `operation_id`        | uuid         | sim         | `gen_random_uuid()`                                            | Identificador público da operação   |
| `connector_kind`      | varchar(20)  | sim         | `email`; `ck_external_operations_connector_kind`               | Finalidade                          |
| `event_type`          | varchar(60)  | sim         | —                                                              | Evento da Matriz                    |
| `event_key`           | varchar(120) | sim         | —                                                              | Chave do evento de negócio          |
| `dedup_key`           | varchar(500) | sim         | único; `ck_external_operations_email_dedup_prefix` (`email:%`) | Uma entrega por evento×destinatário |
| `recipient_email`     | varchar(320) | sim         | —                                                              | Destinatário (conta ou declarado)   |
| `recipient_user_id`   | integer      | não         | FK `users` `ON DELETE SET NULL`                                | Conta, quando autenticado           |
| `request_id`          | varchar(32)  | sim         | `not null` (migration de vínculo)                              | Solicitação de origem               |
| `protocol`            | varchar(25)  | não         | —                                                              | Protocolo exibido no acompanhamento |
| `payload`             | jsonb        | sim         | `{}`                                                           | Payload já filtrado pela allowlist  |
| `status`              | varchar(24)  | sim         | `ck_external_operations_status`                                | Ciclo da operação                   |
| `claim_token`         | uuid         | não         | —                                                              | Token do executor que reivindicou   |
| `leased_until`        | timestamptz  | não         | —                                                              | Expiração do lease                  |
| `attempts`            | integer      | sim         | `0`, `ck_external_operations_attempts_nonnegative`             | Tentativas do ciclo atual           |
| `next_attempt_at`     | timestamptz  | sim         | `now()`                                                        | Próxima tentativa                   |
| `last_error`          | text         | não         | —                                                              | Erro sanitizado do ciclo            |
| `last_error_kind`     | varchar(24)  | não         | `ck_external_operations_last_error_kind`                       | Classificação do último erro        |
| `alert_pending`       | boolean      | sim         | `false`                                                        | Alerta terminal ainda não entregue  |
| `alert_reason`        | varchar(150) | não         | —                                                              | Motivo fechado exibido no alerta    |
| `alert_attempts`      | integer      | sim         | `0`                                                            | Falhas de entrega do alerta         |
| `alert_quarantined`   | boolean      | sim         | `false`                                                        | Linha fora da fila após 3 falhas    |
| `provider_message_id` | varchar(255) | não         | —                                                              | UUID local gerado após aceite SMTP  |
| `created_at`          | timestamptz  | sim         | `now()`                                                        | Criação                             |
| `updated_at`          | timestamptz  | sim         | `now()`                                                        | Atualização                         |
| `completed_at`        | timestamptz  | não         | —                                                              | Conclusão da entrega                |

Estado: `pending` → `in_flight` → `sent`; falha transitória vira
`failed_transient` (reenvia) e, ao esgotar `attempts`, `exhausted`; falha
permanente vai direto a `failed_permanent`. `exhausted`, `failed_transient` e
`failed_permanent` são reprocessáveis (novo ciclo); `pending`, `in_flight` e
`sent` não são e o reprocesso responde `409`.

## `delivery_attempts`

Registro operacional sanitizado, separado da Auditoria e da trilha da
Solicitação. `status` ∈ `sent`, `transient_failure`, `permanent_failure`.
Chave única `(operation_id, attempt_number)` com `attempt_number > 0`
(`ck_delivery_attempts_attempt_number_positive`); `error_sanitized` nunca contém
segredo, URL, IP, hostname ou e-mail.

## Índices e constraints

- `uk_external_operations_dedup_key`, `idx_external_operations_due` (`status`,
  `next_attempt_at`), `idx_external_operations_connector_created`,
  `idx_external_operations_lease` (`status`, `leased_until`),
  `idx_external_operations_pending_alert` (`connector_kind`, `alert_pending`,
  `created_at`), `uk_delivery_attempts_operation_number`.
- `ck_external_operations_status`, `ck_external_operations_connector_kind`,
  `ck_external_operations_attempts_nonnegative`,
  `ck_external_operations_email_dedup_prefix`,
  `ck_external_operations_last_error_kind`, `ck_delivery_attempts_status`,
  `ck_delivery_attempts_attempt_number_positive`,
  `ck_connector_configs_kind`, `ck_connector_configs_provider`,
  `ck_connector_configs_port`, `ck_connector_configs_last_error_kind`,
  `ck_connector_configs_last_test_result`. O vínculo com o Conector é textual
  (`connector_kind = 'email'`) — não há FK `connector_id`.

## Regras

- A operação e o ato de domínio nascem juntos; rollback de um remove o outro.
  O script `verify:notifications:rollback` verifica na mesma transação as linhas
  de `notifications` e `external_operations`.
- `dedup_key` começa com `email:` para não colidir com a chave do canal in-app;
  o anônimo usa `email:<eventKey>:anonymous`. A allowlist do Payload é validada
  na porta de e-mail antes da gravação, inclusive no caminho anônimo.
- Alertas `connector_failed` usam `dedup_key` própria por operação/destinatário.
  Estado terminal e `alert_pending`/`alert_reason` são persistidos juntos; a
  criação das notificações do alerta acontece em transação separada e
  recuperável. Cada operação tem um savepoint próprio: uma linha problemática
  não desfaz as demais. `alert_attempts` conta falhas e, após 3, a linha entra
  em `alert_quarantined = true` e sai da fila sem bloquear os alertas seguintes;
  um novo ciclo de reprocesso zera contador e quarentena.
- Conector inativo/incompleto não cria operação; desativar pausa as pendências
  sem apagá-las.
- Reivindicação usa `FOR UPDATE SKIP LOCKED`, uma operação por vez, token de
  lease, renovação do lease antes do SMTP, deadline total de 30 s por envio e
  validação do lease antes de gravar o resultado. Resultado de envio não
  sobrescreve configuração trocada concorrentemente; falha de credencial só
  atualiza a saúde se a configuração usada ainda for a vigente.
- Timeout/abort depois do `DATA` é ambíguo: `isAmbiguous` marca a classificação,
  a operação vira `failed_permanent` com motivo próprio e não recebe fallback,
  retry automático nem devolução silenciosa ao estado `pending` no shutdown.
- `last_error` e `error_sanitized` são mensagens fechadas por classificação:
  nunca ecoam `message` de `AppError` nem texto livre do provedor, e nunca
  contêm segredo, URL, IP, hostname ou e-mail.
- Resultado de teste grava `has_tested`/`last_test_at`/`last_test_result` e
  auditoria com destinatário/resultado; não cria Operação nem altera
  `last_error*`/`last_sync_at`.
- Sem retenção/limpeza automática na v1.

## Auditoria e permissões

Atos de ator usam a entidade `connector` em `audit_history` (CHECK ampliado na
mesma fatia). Tentativas ficam apenas em `delivery_attempts`. Toda rota exige
`connector:manage`; `POST /connectors/email/test` tem limite de 5 envios a cada
10 minutos por conta autenticada, com validação do corpo antes de consumir a
cota (`429`).

## Migrations

- `migrations/20261219000000_create_email_connector_operations.js`
- `migrations/20261219000100_add_connector_audit_entity_type.js`
- `migrations/20261219000200_backfill_connector_permission.js`
- `migrations/20261219000300_add_connector_error_kind.js`
- `migrations/20261219000400_require_operation_request_id.js`
- `migrations/20261219000500_add_operation_lease.js`
- `migrations/20261220000000_add_operation_alert_delivery.js`
- `migrations/20261220000100_strengthen_connector_operation_constraints.js`
- `migrations/20261221000000_quarantine_failed_operation_alerts.js`

Observações de dados e rollback:

- A `002` registra em `connector_permission_backfill` somente os perfis que o
  backfill inseriu; o `down` remove apenas esses grants e preserva concessões
  preexistentes.
- A `003` backfillou `last_error_kind = 'provider'` nas linhas legadas com
  `last_error` preenchido (o texto histórico foi preservado); o `down` remove a
  coluna e sua constraint.
- A `004` **não apaga dados**: se houver Operação sem `request_id`, falha com
  diagnóstico listando os ids e instrução de backfill preservando tentativas e
  payloads; sem órfãos, só então aplica `NOT NULL`.
- A `000`/`001`/`005`/`20000000`/`20000100` removem tabelas/colunas/constraints
  conforme o caso; a `20000000` recusa `down` enquanto houver `alert_pending`.
- A migration `00100` recusa rollback quando já existem eventos `connector`,
  para não perder rastro.
- O backfill de `connector:manage` também está registrado em
  `docs/database/authentication-persistence.md`.
