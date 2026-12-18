# Persistência dos presets de exportação

## Tabela `export_presets`

Criada por `migrations/20261218120000_create_export_presets.js` e usada pelo módulo
`src/modules/exportPresets/`.

| Coluna       | Tipo          | Regras                                                                  |
| ------------ | ------------- | ----------------------------------------------------------------------- |
| `preset_id`  | `serial`      | PK                                                                      |
| `user_id`    | `integer`     | NOT NULL, FK → `users.user_id` (`ON DELETE CASCADE`)                    |
| `resource`   | `varchar(40)` | NOT NULL (`queue` \| `audit_logs`, validado na aplicação)               |
| `name`       | `varchar(80)` | NOT NULL, 1..80 caracteres                                              |
| `config`     | `jsonb`       | NOT NULL, default `{}`; shape `{ filters?: object, fields?: string[] }` |
| `created_at` | `timestamptz` | NOT NULL, default `now()`                                               |
| `updated_at` | `timestamptz` | NOT NULL, default `now()`                                               |

Índices e restrições:

- `uk_export_presets_user_resource_name` — UNIQUE (`user_id`, `resource`, `name`);
  duplicidade gera `409` no serviço, mapeando o erro `23505`.
- `idx_export_presets_user_resource` — INDEX (`user_id`, `resource`) para a
  listagem por usuário/recurso.
- O `config` não guarda dados exportados: apenas filtros e campos da whitelist
  do recurso (validados na criação).

## Escopo e autorização

- Presets são isolados por usuário + recurso; leitura, criação e exclusão só
  alcançam linhas do próprio usuário (`findPresetById` + comparação de
  `user_id`; o `DELETE` filtra por `user_id`).
- A rota exige `queue:export` (recurso `queue`) ou `audit:read` (recurso
  `audit_logs`), verificado no serviço conforme o recurso.

## Rollback

O `down` remove a tabela `export_presets` e seus índices. Não há dados fora
desta tabela dependendo dela.

## Auditoria da exportação

A tabela `audit_history` recebe `report.export_queue` / `report.export_audit_logs`;
a migration `20261218120100_add_report_audit_entity_type.js` inclui `report` no
`chk_audit_history_entity_type`. O `down` recusa revogar a entidade se já
existirem eventos `report`.
