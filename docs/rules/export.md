# Exportação XLSX da Fila e do Histórico de Logs

O contrato HTTP (rotas, parâmetros, headers e status) vive na especificação
OpenAPI em [`src/docs/`](../../src/docs/) e em `docs/openapi.json`. Este
documento registra apenas as decisões de domínio.

## Escopo e autorização

- A exportação XLSX da Fila exige `queue:export` e respeita a Custódia da
  chave: `assigned` exporta apenas as Solicitações em que o ator é Responsável
  da triagem ou do Mapeamento corrente; `all` exporta todas.
- A exportação XLSX do Histórico de Logs exige `audit:read` e o mesmo recorte
  de Custódia da listagem administrativa.
- Os filtros da exportação da Fila são os mesmos da Fila (`search`, `status`,
  `priority`, `assigneeId`, `unassigned`, `createdFrom`, `createdTo`,
  `department`, `sortBy`, `sortOrder`). Na exportação do Histórico de Logs
  valem os mesmos filtros da listagem administrativa: `entityType`, `actorId`,
  `from`, `to` (inclusivos, dia em `America/Sao_Paulo`), `user`, `actionType`,
  `search` e `order`. Os filtros explícitos da query prevalecem sobre os do preset.
- Presets são isolados por usuário + recurso (`queue` | `audit_logs`) e exigem
  a chave do recurso (`queue:export` ou `audit:read`). A listagem administrativa
  de auditoria devolve os atores distintos visíveis para o recorte atual, para
  alimentar o filtro por usuário sem depender da página exibida.

## Seleção de campos e campos sensíveis

- A seleção efetiva de colunas é a interseção entre os campos solicitados, a
  whitelist do recurso e os campos permitidos ao perfil.
- Campos sensíveis do Histórico de Logs (`previous_value`, `new_value`, `note`,
  `last_technical_message`, `ip_address`) são liberados apenas para perfis com
  a capacidade administrativa global `user:manage` (Administrador e Admin Root
  na matriz base), sem comparar nome de Perfil. Para os demais perfis são
  omitidos mesmo que solicitados por query ou preset.
- `fields` desconhecido na query responde erro de validação; campo válido mas
  não permitido ao perfil é omitido silenciosamente.

## Precedência de presets

- Na criação, `config.filters` é validado pelo mesmo schema de filtros do
  recurso e `config.fields` pela whitelist do recurso.
- Na exportação, o preset entra como base e parâmetros explícitos da query
  sobrescrevem os campos equivalentes. Ao sobrescrever um lado de um par
  mutuamente exclusivo (`assigneeId` × `unassigned`), o filtro conflitante do
  preset é descartado.
- Preset inexistente, de outro usuário ou de outro recurso responde `404`; nome
  duplicado no mesmo usuário/recurso responde `409`.

## Layout do arquivo

- A planilha recebe a logo vigente do portal (PNG direto ou SVG rasterizado de
  forma assíncrona; URLs externas/arquivos ausentes caem no PNG padrão), título,
  subtítulo com data/hora e contagem de registros, cabeçalho congelado com
  autofiltro, zebra e impressão em paisagem.
- Colunas sem nenhum valor em nenhuma linha são removidas após a seleção de
  campos e o recorte de perfil.
- Sem registros, a planilha não exibe cabeçalho/linhas vazias: mostra apenas a
  mensagem centralizada “Nenhum registro encontrado para os filtros informados.”.

## Auditoria

- Cada exportação registra um evento na mesma transação, com `entity_type = report`:
  `report.export_queue` e `report.export_audit_logs`; `entityId` é o recurso
  (`queue`/`audit_logs`) ou `preset:<id>`.
- `new_value` guarda somente metadados (`format`, `rowCount`, `fields` efetivos,
  `filters`, `presetId`), nunca o conteúdo exportado.
- `change_origin` é `admin` para perfis com autoridade administrativa
  (`request:status_override` global) e `internal` nos demais.
- A entidade `report` (ações de exportação) é distinta da entidade `reports`
  existente, que registra recusas de acesso das rotas de relatórios; os nomes
  são preservados por compatibilidade do histórico e do contrato já publicado.
