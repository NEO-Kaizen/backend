# Exportação XLSX (Fila Centralizada e Histórico de Logs)

## Objetivo

Permitir exportação em Excel (`.xlsx`) da **Fila Centralizada** e do **Histórico de Logs**, com:

- filtros;
- seleção de campos;
- filtro por usuário;
- presets salvos (por usuário/recurso);
- ocultação de campos sensíveis conforme a permissão;
- auditoria da ação de exportação.

## Endpoints

### 1) Fila Centralizada (XLSX)

`GET /reports/requests.xlsx`

- **Auth:** `authMiddleware` + `requireRole("Gestor", "Administrador")`
- **Resposta:** `200` com arquivo `.xlsx`
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="solicitacoes-AAAA-MM-DD.xlsx"`
  - `Cache-Control: no-store`
  - `X-Content-Type-Options: nosniff`

#### Query params

Aceita os mesmos filtros da fila (`queueFilterQuerySchema`) + parâmetros de exportação:

| Param        | Tipo                     | Descrição                                         |
| ------------ | ------------------------ | ------------------------------------------------- |
| `search`     | string                   | filtro textual (fila)                             |
| `status`     | string                   | filtro por status                                 |
| `priority`   | string                   | filtro por prioridade                             |
| `assigneeId` | string \| `"unassigned"` | **filtro por usuário** (responsável)              |
| `unassigned` | boolean                  | somente não atribuídas                            |
| `fields`     | string (CSV) ou string[] | campos a exportar (whitelist do recurso)          |
| `presetId`   | number                   | preset salvo do próprio usuário (recurso `queue`) |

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

- **Auth:** `authMiddleware` + `requireRole("Administrador", "Gestor")`
- **Resposta:** `200` com arquivo `.xlsx`
  - `Content-Disposition: attachment; filename="audit-logs-AAAA-MM-DD.xlsx"`
  - `Cache-Control: private, no-store`

#### Query params

| Param        | Tipo                          | Descrição                                              |
| ------------ | ----------------------------- | ------------------------------------------------------ |
| `entityType` | enum do catálogo de auditoria | filtro por entidade                                    |
| `actorId`    | number (int > 0)              | **filtro por usuário** (ator)                          |
| `fields`     | string (CSV) ou string[]      | campos a exportar                                      |
| `presetId`   | number                        | preset salvo do próprio usuário (recurso `audit_logs`) |

- `actorId` também foi adicionado à listagem `GET /audit-history/` (mesmo schema).

#### Campos permitidos (logs)

`audit_id, occurred_at, entity_type, action_type, actor_name, entity_id, previous_value, new_value, note, last_technical_message, ip_address, change_origin`

#### Mascaramento por permissão (logs)

Campos sensíveis (visíveis apenas para **Administrador**):

- `previous_value`
- `new_value`
- `note`
- `last_technical_message`
- `ip_address`

Para **Gestor**, esses campos são omitidos (mesmo que solicitados em `fields` / preset). A seleção efetiva é: `solicitados ∩ whitelist do recurso ∩ permitidos ao perfil`.

---

### 3) Presets de exportação

Presets são por usuário + recurso (`queue` | `audit_logs`).

- `GET /export-presets?resource=queue|audit_logs` — lista presets do usuário logado.
- `POST /export-presets` — cria preset.
- `DELETE /export-presets/:id` — remove preset do próprio usuário.

**Auth:** `authMiddleware` + `requireRole("Gestor", "Administrador")`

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

## Aparência do arquivo

O layout é gerado por `buildXlsx` (`src/shared/utils/xlsx.ts`) para as duas exportações:

- **Logo atual do portal** no topo. A logo é resolvida em `src/shared/export/exportLogo.ts`:
  - usa `logo_light_url` de `system_settings` (fallback `logo_dark_url`);
  - aceita PNG ou SVG (SVG é rasterizado para PNG com `@resvg/resvg-js`);
  - se a URL for externa (`http/https`) ou o arquivo não existir, usa o PNG padrão `assets/export-logo.png`.
  - Assim, ao trocar a logo em `PATCH /portal-config/assets`, a próxima exportação já usa a nova logo.
  - A exportação embute a logo como enviada; o flag `logoUsePrimaryColor` (tint monocromático do frontend) não é aplicado no XLSX.
- **Título** da exportação e **subtítulo** com data/hora e quantidade de registros.
- **Cabeçalho fixo** (congelado) com fundo azul da marca e texto branco em negrito.
- **Zebra** nas linhas e bordas discretas para leitura.
- **Auto-filtro** no cabeçalho e ajuste de impressão em paisagem.
- **Colunas sem nenhum valor são removidas** automaticamente (evita colunas “brancas”).
- **Sem registros:** a planilha não exibe cabeçalho/linhas vazias; mostra apenas a mensagem centralizada “Nenhum registro encontrado para os filtros informados.”

> A remoção de colunas vazias acontece depois da seleção de campos/perfil. A auditoria (`fields`) registra as colunas **efetivamente** exportadas.

## Auditoria

Cada exportação gera um registro em `audit_history` (dentro de transação):

- `reports.export_queue` — export da fila (`entityId` = `queue` ou `preset:<id>`).
- `reports.export_audit_logs` — export dos logs (`entityId` = `audit_logs` ou `preset:<id>`).

`new_value` (JSON) registra metadados da ação: `format`, `rowCount`, `fields` efetivos, `filters`, `presetId`. **Não** inclui conteúdo sensível/PII exportado.

## Banco / Migration

Migration: `migrations/20261207120000_create_export_presets.js`

Tabela `export_presets`:

- `preset_id` (PK)
- `user_id` (FK → `users`, cascade)
- `resource` (`queue` | `audit_logs`)
- `name`
- `config` (jsonb: `{ filters, fields }`)
- `created_at`, `updated_at`
- unique (`user_id`, `resource`, `name`)

## Arquivos criados/alterados

**Novos**

- `migrations/20261207120000_create_export_presets.js`
- `assets/export-logo.png` — fallback da logo embutida no XLSX (gerada a partir de `assets/MAAT-logo.svg`)
- `src/shared/export/exportLogo.ts` — resolve a logo atual do portal (upload light/dark), rasteriza SVG e mantém cache por arquivo
- `src/shared/utils/xlsx.ts` — geração de workbook/buffer (`exceljs`), logo, estilos e remoção de colunas vazias
- `tests/unit/exportPolicy/exportLogo.test.ts` — resolução/rasterização da logo e fallbacks
- `src/shared/export/exportPolicy.ts` — whitelist + mascaramento por perfil
- `src/modules/exportPresets/` (`router`, `controller`, `service`, `repository`, `schema`)
- `tests/unit/exportPolicy/exportPolicy.test.ts`
- `tests/unit/exportPolicy/xlsx.test.ts`

**Alterados**

- `src/shared/audit/auditCatalog.ts` — entidade `reports` (`export_queue`, `export_audit_logs`)
- `src/modules/reports/` (`router`, `controller`, `service`, `schema`) — endpoint `requests.xlsx`
- `src/modules/auditHistory/` (`router`, `controller`, `service`, `repository`, `schema`, DTO) — `actorId` + `export.xlsx`
- `src/router.ts` — monta `/export-presets`
- `tsconfig.json` — `include: ["src"]` (evita puxar `tests/` no typecheck do build)
- `tsconfig.test.json` (recriado) — typecheck dos testes
- `package.json` — dependência `exceljs` + scripts/devDeps de teste restaurados

## Como testar (Postman)

1. Login (`POST /auth/login`) com `administrador_teste@email.com` / `steste123` (cookie `session_id`).
2. `GET /reports/requests.xlsx?fields=protocol,status,assignee&assigneeId=unassigned`
3. `GET /audit-history/export.xlsx?entityType=request&actorId=102`
4. `POST /export-presets` (body acima) → usar `presetId` na exportação.
5. Logar como Gestor e repetir (3) pedindo `ip_address`/`previous_value` → campos sensíveis omitidos.
6. Logar como Analista → `403` nas rotas de export/presets.

## Observações

- Dependências adicionadas: `exceljs` e `@resvg/resvg-js` (rasterização de logo SVG).
- A exportação não grava arquivo em disco; devolve o buffer no HTTP.
- A logo resolvida é cacheada pelo caminho + `mtime`/tamanho do arquivo; uploads novos (nome com UUID) invalidam o cache naturalmente.
- O CSV da fila (`/reports/requests.csv`) foi mantido para compatibilidade.
- Validação confirmada: `npm run typecheck`, `npm run typecheck:tests`, `npm run lint` e testes unitários de policy/xlsx passaram.
- Testes de `xlsx` cobrem logo embutida, título, cabeçalho, remoção de coluna vazia, planilha sem registros e ausência de logo.
- Testes de `exportLogo` cobrem SVG → PNG, PNG direto, URL externa, banco indisponível, fallback e proteção contra path traversal.
