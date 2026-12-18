# Exportação XLSX (Fila Centralizada e Histórico de Logs)

## Objetivo

Permitir que perfis autorizados exportem a **Fila Centralizada** e o **Histórico de Logs** para Excel (`.xlsx`) com:

- filtros da tela (inclusive departamento, período e ordenação na fila);
- seleção de campos;
- filtro por usuário (responsável na fila, ator nos logs);
- presets salvos por usuário + recurso;
- ocultação de campos sensíveis conforme a capacidade administrativa;
- auditoria da ação de exportação.

## Endpoints

### 1) Fila Centralizada (XLSX)

`GET /reports/requests.xlsx`

- **Auth:** `authMiddleware` + `requirePermission("queue:export")` + Custódia da chave (`assigned` só exporta as solicitações em que o ator é Responsável da triagem ou do Mapeamento corrente; `all` exporta todas).
- **Resposta:** `200` com arquivo `.xlsx`
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="solicitacoes-AAAA-MM-DD.xlsx"` (data em `America/Sao_Paulo`)
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`

#### Query params

Aceita os mesmos filtros da fila (`queueFilterQuerySchema`) + parâmetros de exportação:

| Param         | Tipo                                                | Descrição                                         |
| ------------- | --------------------------------------------------- | ------------------------------------------------- |
| `search`      | string (máx. 254)                                   | busca textual (fila)                              |
| `status`      | string                                              | filtro por status                                 |
| `priority`    | string                                              | filtro por prioridade (`nenhum` incluído)         |
| `assigneeId`  | string \| `"unassigned"`                            | filtro por usuário (responsável)                  |
| `unassigned`  | boolean (`true`/`1`/`false`/`0`)                    | somente não atribuídas                            |
| `createdFrom` | `YYYY-MM-DD`                                        | abertura a partir da data (UTC, inclusiva)        |
| `createdTo`   | `YYYY-MM-DD`                                        | abertura até a data (UTC, inclusiva)              |
| `department`  | string (máx. 200)                                   | departamento do solicitante (case-insensitive)    |
| `sortBy`      | `createdAt` \| `priority` \| `status` \| `protocol` | ordenação (mesma da fila)                         |
| `sortOrder`   | `asc` \| `desc`                                     | direção da ordenação                              |
| `fields`      | CSV ou `string[]`                                   | campos a exportar (whitelist do recurso)          |
| `presetId`    | number                                              | preset salvo do próprio usuário (recurso `queue`) |

- **Precedência:** preset como base; parâmetros explícitos da query sobrescrevem o preset.
- `fields` desconhecido retorna `400` (`Campos inválidos: ...`).
- Campo solicitado mas não permitido ao perfil é omitido silenciosamente.

#### Campos permitidos (fila)

`protocol, createdAt, area, processName, category, status, priority, assignee, mappingScheduledFor, updatedAt, triageResult, completedAt`

> `triageResult` é derivado de `internalNotes.__triage.result` (mesma regra do CSV).

#### Compatibilidade

O endpoint CSV existente permanece: `GET /reports/requests.csv`.

---

### 2) Histórico de Logs (XLSX)

`GET /audit-history/export.xlsx`

- **Auth:** `authMiddleware` + `requirePermission("audit:read")` + Custódia da chave (`all` exporta todos; `assigned` recorta pelos mesmos vínculos da listagem administrativa).
- **Resposta:** `200` com arquivo `.xlsx`
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="audit-logs-AAAA-MM-DD.xlsx"`
  - `Cache-Control: private, no-store`
  - `X-Content-Type-Options: nosniff`

#### Query params

| Param        | Tipo                          | Descrição                                              |
| ------------ | ----------------------------- | ------------------------------------------------------ |
| `entityType` | enum do catálogo de auditoria | filtro por entidade                                    |
| `actorId`    | integer > 0                   | filtro por usuário (ator)                              |
| `fields`     | CSV ou `string[]`             | campos a exportar                                      |
| `presetId`   | number                        | preset salvo do próprio usuário (recurso `audit_logs`) |

- `actorId` também está disponível na listagem `GET /audit-history/` (mesmo schema).

#### Campos permitidos (logs)

`audit_id, occurred_at, entity_type, action_type, actor_name, entity_id, previous_value, new_value, note, last_technical_message, ip_address, change_origin`

#### Mascaramento por permissão (logs)

Campos sensíveis (visíveis apenas para perfis com a capacidade administrativa global `user:manage` — Administrador e Admin Root na matriz base; nunca por comparação de nome de Perfil):

- `previous_value`
- `new_value`
- `note`
- `last_technical_message`
- `ip_address`

Para os demais perfis, esses campos são omitidos (mesmo que solicitados em `fields` ou preset). A seleção efetiva é: `solicitados ∩ whitelist do recurso ∩ permitidos ao perfil`.

---

### 3) Presets de exportação

Presets são por usuário + recurso (`queue` | `audit_logs`) e exigem a chave do recurso (`queue:export` ou `audit:read`).

- `GET /export-presets?resource=queue|audit_logs` — lista presets do usuário logado (`{ items }`).
- `POST /export-presets` — cria preset.
- `DELETE /export-presets/:id` — remove preset do próprio usuário.

#### POST /export-presets (body)

```json
{
  "resource": "queue",
  "name": "Fila - triagem alta",
  "config": {
    "filters": { "status": "Em triagem", "priority": "Alta" },
    "fields": ["protocol", "processName", "status", "priority", "assignee", "updatedAt"]
  }
}
```

- `name`: 1..80 chars.
- `config.fields`: deve conter apenas campos válidos do recurso (senão `400`).
- Nome duplicado para o mesmo usuário/recurso retorna `409`.
- Preset de outro usuário ou recurso retorna `404`.

## Aparência do arquivo

O layout é gerado por `buildXlsx` (`src/shared/utils/xlsx.ts`) para as duas exportações:

- **Logo atual do portal** no topo, resolvida por `resolveExportLogo` (`src/shared/export/exportLogo.ts`):
  - usa `logo_light_url` (fallback `logo_dark_url`);
  - aceita PNG ou SVG (SVG rasterizado para PNG com `@resvg/resvg-js`);
  - URLs externas (`http/https`) ou arquivos ausentes caem para o PNG padrão `assets/export-logo.png`;
  - o cache é por caminho + `mtime`/tamanho, então novos uploads invalidam naturalmente.
- **Título** e **subtítulo** com data/hora e quantidade de registros.
- **Cabeçalho fixo** (congelado) com fundo azul, texto branco em negrito e autofiltro.
- **Zebra** nas linhas, bordas discretas e impressão em paisagem.
- **Colunas sem nenhum valor** são removidas automaticamente.
- **Sem registros:** sem cabeçalho/linhas vazias; apenas a mensagem centralizada “Nenhum registro encontrado para os filtros informados.”.

> A remoção de colunas vazias acontece depois da seleção de campos/perfil. A auditoria (`fields`) registra as colunas **efetivamente** exportadas.

## Auditoria

Cada exportação gera um registro em `audit_history` (dentro de transação):

- `report.export_queue` — export da fila (`entityId` = `queue` ou `preset:<id>`).
- `report.export_audit_logs` — export dos logs (`entityId` = `audit_logs` ou `preset:<id>`).

`new_value` (JSON) registra metadados da ação: `format`, `rowCount`, `fields` efetivos, `filters`, `presetId`. **Não** inclui conteúdo sensível/PII exportado. `change_origin` é `admin` para perfis com autoridade administrativa (`request:status_override` global) e `internal` nos demais casos.

## Banco / Migrations

- `migrations/20261218120000_create_export_presets.js`: tabela `export_presets` (`preset_id` PK, `user_id` FK → `users` cascade, `resource`, `name`, `config` jsonb, `created_at`, `updated_at`, unique (`user_id`, `resource`, `name`), índice (`user_id`, `resource`)).
- `migrations/20261218120100_add_report_audit_entity_type.js`: amplia `chk_audit_history_entity_type` com `report`; o `down` recusa remover a entidade quando já existem eventos.

## Arquivos criados/alterados

**Novos**

- `migrations/20261218120000_create_export_presets.js`
- `migrations/20261218120100_add_report_audit_entity_type.js`
- `assets/export-logo.png`
- `docs/database/export-presets-persistence.md`
- `src/shared/export/exportLogo.ts`
- `src/shared/export/exportPolicy.ts`
- `src/shared/utils/xlsx.ts`
- `src/modules/exportPresets/` (`router`, `controller`, `service`, `repository`, `schemas`)
- `src/docs/paths/exportPresets.ts`, `src/docs/schemas/export.ts`
- `tests/unit/exportPolicy/*`

**Alterados**

- `src/shared/audit/auditCatalog.ts` — entidade `report` (`export_queue`, `export_audit_logs`)
- `src/modules/reports/` — endpoint `requests.xlsx`
- `src/modules/auditHistory/` — filtro `actorId` + endpoint `export.xlsx`
- `src/router.ts` — monta `/export-presets`
- `src/docs/` + `docs/openapi.json` — contrato HTTP e artefato
- `package.json` / `package-lock.json` — dependências `exceljs` e `@resvg/resvg-js`

## Como testar (API)

1. Login (`POST /auth/login`) com `administrador_teste@email.com` / `steste123` (cookie `session_id`).
2. `GET /reports/requests.xlsx?fields=protocol,status,assignee&department=...&sortBy=priority&sortOrder=desc`
3. `GET /audit-history/export.xlsx?entityType=request&actorId=102`
4. `POST /export-presets` (body acima) → usar `presetId` na exportação.
5. Logar como `gestor_teste@email.com` (perfil Visualizador) e repetir (3) pedindo `ip_address`/`previous_value` → campos sensíveis omitidos.
6. Logar como `analista_teste@email.com` → `403` nas rotas de exportação/presets.

## Observações

- A exportação não grava arquivo em disco; devolve o buffer no HTTP.
- O CSV da fila (`/reports/requests.csv`) foi mantido para compatibilidade.
