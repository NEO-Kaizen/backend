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

Instância única por finalidade (`kind = email`).

| Campo                   | Tipo         | Obrigatório | Restrição / Default                      | Finalidade                                         |
| ----------------------- | ------------ | ----------- | ---------------------------------------- | -------------------------------------------------- |
| `connector_id`          | uuid         | sim         | `gen_random_uuid()`                      | Identificador interno                              |
| `kind`                  | varchar(20)  | sim         | único; `ck_connector_configs_kind`       | Finalidade; hoje só `email`                        |
| `provider`              | varchar(40)  | sim         | `smtp`                                   | Transporte genérico                                |
| `host`                  | varchar(255) | não         | —                                        | Servidor SMTP                                      |
| `port`                  | integer      | não         | `ck_connector_configs_port` (1–65535)    | Porta SMTP                                         |
| `sender_email`          | varchar(320) | não         | —                                        | Remetente e usuário de autenticação                |
| `sender_name`           | varchar(120) | não         | —                                        | Nome de exibição                                   |
| `credential_ciphertext` | text         | não         | —                                        | Segredo cifrado (AES-256-GCM)                      |
| `credential_iv`         | text         | não         | —                                        | IV da cifragem                                     |
| `credential_tag`        | text         | não         | —                                        | Tag de autenticidade                               |
| `is_active`             | boolean      | sim         | `false`                                  | Liga/desliga o Conector                            |
| `last_sync_at`          | timestamptz  | não         | —                                        | Último sucesso/falha de envio                      |
| `last_error`            | text         | não         | —                                        | Último erro sanitizado                             |
| `last_error_kind`       | varchar(24)  | não         | `ck_connector_configs_last_error_kind`   | `auth`, `configuration`, `provider` ou `transient` |
| `updated_by`            | integer      | não         | FK `users(user_id)` `ON DELETE SET NULL` | Autor da última alteração                          |
| `created_at`            | timestamptz  | sim         | `now()`                                  | Criação                                            |
| `updated_at`            | timestamptz  | sim         | `now()`                                  | Atualização                                        |

## `external_operations`

| Campo                 | Tipo         | Obrigatório | Restrição / Default                | Finalidade                          |
| --------------------- | ------------ | ----------- | ---------------------------------- | ----------------------------------- |
| `operation_id`        | uuid         | sim         | `gen_random_uuid()`                | Identificador público da operação   |
| `connector_kind`      | varchar(20)  | sim         | `email`                            | Finalidade                          |
| `event_type`          | varchar(60)  | sim         | —                                  | Evento da Matriz                    |
| `event_key`           | varchar(120) | sim         | —                                  | Chave do evento de negócio          |
| `dedup_key`           | varchar(500) | sim         | `uk_external_operations_dedup_key` | Uma entrega por evento×destinatário |
| `recipient_email`     | varchar(320) | sim         | —                                  | Destinatário (conta ou declarado)   |
| `recipient_user_id`   | integer      | não         | FK `users` `ON DELETE SET NULL`    | Conta, quando autenticado           |
| `request_id`          | varchar(32)  | sim         | `not null` (migration de vínculo)  | Solicitação de origem               |
| `protocol`            | varchar(25)  | não         | —                                  | Protocolo exibido no acompanhamento |
| `payload`             | jsonb        | sim         | `{}`                               | Payload já filtrado pela allowlist  |
| `status`              | varchar(24)  | sim         | `ck_external_operations_status`    | Ciclo da operação                   |
| `claim_token`         | uuid         | não         | —                                  | Token do executor que reivindicou   |
| `leased_until`        | timestamptz  | não         | —                                  | Expiração do lease                  |
| `attempts`            | integer      | sim         | `0`, `attempts >= 0`               | Tentativas do ciclo atual           |
| `next_attempt_at`     | timestamptz  | sim         | `now()`                            | Próxima tentativa                   |
| `last_error`          | text         | não         | —                                  | Erro sanitizado                     |
| `provider_message_id` | varchar(255) | não         | —                                  | Identificador devolvido pelo SMTP   |
| `created_at`          | timestamptz  | sim         | `now()`                            | Criação                             |
| `updated_at`          | timestamptz  | sim         | `now()`                            | Atualização                         |
| `completed_at`        | timestamptz  | não         | —                                  | Conclusão da entrega                |

Estado: `pending` → `in_flight` → `sent`, ou `failed_transient` (reenvia) →
`exhausted`; falha permanente vai direto a `failed_permanent`. `exhausted`,
`failed_transient` e `failed_permanent` são reprocessáveis (novo ciclo).

## `delivery_attempts`

Registro operacional sanitizado, separado da Auditoria e da trilha da
Solicitação. `status` ∈ `sent`, `transient_failure`, `permanent_failure`.
Chave única `(operation_id, attempt_number)`; `error_sanitized` nunca contém
segredo, URL, IP ou e-mail.

## Índices e constraints

- `uk_external_operations_dedup_key`, `idx_external_operations_due` (`status`,
  `next_attempt_at`), `idx_external_operations_connector_created`,
  `idx_external_operations_lease` (`status`, `leased_until`),
  `uk_delivery_attempts_operation_number`.
- `ck_external_operations_status`, `ck_delivery_attempts_status`,
  `ck_connector_configs_kind`, `ck_connector_configs_port`,
  `ck_connector_configs_last_error_kind`. O vínculo com o Conector é textual
  (`connector_kind = 'email'`) — não há FK `connector_id`.

## Regras

- A operação e o ato de domínio nascem juntos; rollback de um remove o outro
  (incluído no script `verify:notifications:rollback`).
- `dedup_key` começa com `email:` para não colidir com a chave do canal in-app;
  o anônimo usa `email:<eventKey>:anonymous`.
- Alertas `connector_failed` usam `dedup_key` própria por operação/destinatário.
- Conector inativo/incompleto não cria operação; desativar pausa as pendências
  sem apagá-las.
- Reivindicação usa `FOR UPDATE SKIP LOCKED`, token de lease, deadline total por
  envio e validação do lease antes de gravar o resultado. A 00400 removeu
  órfãos antes de tornar `request_id` obrigatório; a 003 não backfillou
  `last_error_kind` em linhas antigas (valor `null` é válido).
- `error_sanitized`, `last_error` e mensagens de log são fechadas por
  classificação: nunca contêm segredo, URL, IP, hostname ou e-mail.
- Sem retenção/limpeza automática na v1.

## Auditoria e permissões

Atos de ator usam a entidade `connector` em `audit_history` (CHECK ampliado na
mesma fatia). Tentativas ficam apenas em `delivery_attempts`. Toda rota exige
`connector:manage`.

## Migrations

- `migrations/20261219000000_create_email_connector_operations.js`
- `migrations/20261219000100_add_connector_audit_entity_type.js`
- `migrations/20261219000200_backfill_connector_permission.js`
- `migrations/20261219000300_add_connector_error_kind.js`
- `migrations/20261219000400_require_operation_request_id.js`
- `migrations/20261219000500_add_operation_lease.js`

Rollback das migrations de tabela/config/lease é reversível; a de auditoria
(00100) recusa rollback quando já existem eventos `connector`, para não perder
rastro. O backfill de `connector:manage` também está registrado em
`docs/database/authentication-persistence.md`.
