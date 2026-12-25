# Persistência para Autenticação

## Issue relacionada

Issue #10 — BANCO DE DADOS - Preparar persistência para autenticação

## Objetivo

Documentar a estrutura de banco de dados preparada para suportar a autenticação da aplicação, incluindo as tabelas `profiles` e `users`, seus relacionamentos, restrições, regras de integridade e decisões de modelagem.

Esta implementação prepara a camada de persistência necessária para que o Backend possa realizar posteriormente o fluxo de autenticação.

A responsabilidade desta implementação está limitada à persistência dos dados necessários para autenticação. A lógica de autenticação, geração de tokens, validação de credenciais e demais regras de aplicação permanecem sob responsabilidade do Backend.

## Visão geral do modelo

A persistência de autenticação é composta inicialmente por duas tabelas:

- `profiles`: armazena os perfis disponíveis para classificação dos usuários;
- `users`: armazena os usuários que poderão utilizar o mecanismo de autenticação.

O relacionamento entre as tabelas é do tipo **1:N (um para muitos)**:

- um registro em `profiles` pode estar associado a vários registros em `users`;
- cada registro em `users` deve estar associado a exatamente um registro em `profiles`.

A associação é realizada por meio da chave estrangeira `users.profile_id`, que referencia `profiles.profile_id`.

### Diagrama de relacionamento

```mermaid
erDiagram
    PROFILES ||--o{ USERS : has
    PROFILES ||--o{ PROFILE_PERMISSIONS : grants

    PROFILES {
        integer profile_id PK
        varchar name UK
        varchar description
        boolean is_active
        boolean is_root
        boolean is_assignable_triage
        boolean is_assignable_mapping
        timestamp created_at
        timestamp updated_at
    }

    PROFILE_PERMISSIONS {
        integer permission_id PK
        integer profile_id FK
        varchar permission_key
        varchar custody
        timestamp created_at
        timestamp updated_at
    }

    USERS {
        integer user_id PK
        varchar full_name
        varchar email UK
        varchar password_hash
        integer profile_id FK
        boolean is_active
        timestamp created_at
        timestamp updated_at
    }
```

Onde:

- `PK` = Primary Key;
- `FK` = Foreign Key;
- `UK` = Unique Key.

O relacionamento pode ser representado de forma simplificada como:

```text
profiles
   1
   │
   │
   N
 users
```

Ou seja, um perfil pode estar associado a vários usuários, enquanto cada usuário deve estar associado a um único perfil.

## Tabela `profiles`

A tabela `profiles` armazena os perfis que podem ser associados aos usuários da aplicação.

Cada usuário deve possuir um perfil, e um mesmo perfil pode ser utilizado por vários usuários.

### Estrutura

| Campo                   | Tipo         | Obrigatório | Restrição / Default                                    | Finalidade                                     |
| ----------------------- | ------------ | ----------- | ------------------------------------------------------ | ---------------------------------------------- |
| `profile_id`            | INTEGER      | Sim         | Primary Key, auto increment                            | Identificador único do perfil                  |
| `name`                  | VARCHAR(60)  | Sim         | UNIQUE parcial (case-insensitive, só ativos), NOT NULL | Nome do perfil                                 |
| `description`           | VARCHAR(255) | Não         | NULL permitido                                         | Descrição opcional do perfil                   |
| `is_active`             | BOOLEAN      | Sim         | DEFAULT TRUE                                           | Indica se o perfil está ativo                  |
| `is_root`               | BOOLEAN      | Sim         | DEFAULT FALSE                                          | Marca o Perfil Admin Root (escrita só do seed) |
| `is_assignable_triage`  | BOOLEAN      | Sim         | DEFAULT FALSE                                          | Flag de Atribuibilidade na triagem             |
| `is_assignable_mapping` | BOOLEAN      | Sim         | DEFAULT FALSE                                          | Flag de Atribuibilidade no mapeamento          |
| `created_at`            | TIMESTAMP    | Sim         | DEFAULT CURRENT_TIMESTAMP                              | Data e hora de criação do registro             |
| `updated_at`            | TIMESTAMP    | Sim         | DEFAULT CURRENT_TIMESTAMP                              | Data e hora da última atualização registrada   |

### Restrições

- `profile_id` é a chave primária da tabela;
- `name` é único sem considerar caixa entre Perfis **ativos**: o índice parcial `uk_profiles_active_name_lower` (`UNIQUE (lower(name)) WHERE is_active`) espelha a regra de negócio, e Perfis inativos preservam o nome que tinham;
- `name` não pode ser nulo;
- `is_active` não pode ser nulo e possui valor padrão `TRUE`;
- `is_root`, `is_assignable_triage` e `is_assignable_mapping` não podem ser nulos e possuem valor padrão `FALSE`;
- o índice parcial `uk_profiles_single_root` permite no máximo um registro com `is_root = TRUE`;
- `created_at` e `updated_at` são preenchidos inicialmente com a data e hora da criação do registro.

### Regra de atualização

O valor de `updated_at` recebe a data e hora atual na criação do registro.

A atualização posterior desse campo deverá ser realizada pela aplicação quando houver alteração nos dados do perfil.

## Tabela `profile_permissions`

A tabela `profile_permissions` guarda a composição de Permissões de cada Perfil: a chave `recurso:ação` e o vínculo em que ela vale (`global`, `own`, `assigned` ou `all`).

### Estrutura

| Campo            | Tipo        | Obrigatório | Restrição / Default         | Finalidade                                    |
| ---------------- | ----------- | ----------- | --------------------------- | --------------------------------------------- |
| `permission_id`  | INTEGER     | Sim         | Primary Key, auto increment | Identificador único da concessão              |
| `profile_id`     | INTEGER     | Sim         | Foreign Key, NOT NULL       | Perfil que recebe a Permissão                 |
| `permission_key` | VARCHAR(60) | Sim         | NOT NULL                    | Chave `recurso:ação`                          |
| `custody`        | VARCHAR(20) | Sim         | NOT NULL, CHECK             | Vínculo: `global`, `own`, `assigned` ou `all` |
| `created_at`     | TIMESTAMP   | Sim         | DEFAULT CURRENT_TIMESTAMP   | Data e hora de criação do registro            |
| `updated_at`     | TIMESTAMP   | Sim         | DEFAULT CURRENT_TIMESTAMP   | Data e hora da última atualização registrada  |

### Restrições

- `permission_id` é a chave primária da tabela;
- `profile_id` referencia `profiles.profile_id` com `ON DELETE RESTRICT`;
- a combinação `(profile_id, permission_key)` é única (`uk_profile_permissions_profile_key`): cada Perfil tem no máximo uma concessão por chave;
- `ck_profile_permissions_custody` restringe `custody` a `global`, `own`, `assigned` e `all`;
- a validade das chaves e a coerência entre chave e vínculo vivem no catálogo em código (`src/shared/catalog/permissionCatalog.ts`), não em constraint: uma chave nova exige código, e não configuração.

### Composição dos perfis base

A composição dos cinco perfis base é semeada por `014_base_profile_permissions.js`, que lê a matriz de referência de `src/shared/catalog/baseProfiles.ts` — nenhuma cópia das chaves ou dos vínculos na seed. A conta Admin Root é criada por `015_admin_root_account.js`, apenas se não existir Admin Root, a partir de `ADMIN_ROOT_EMAIL`/`ADMIN_ROOT_PASSWORD` (documentadas em `.env.example`).

Três migrations de dados acompanham a Rodada 01 do RBAC: `20261125120000_backfill_rbac_dependencies.js` inclui as dependências de chave em perfis existentes (`request:create` → `request:track`, `request:assign` → `assignee_directory:read`, `user:manage` → `profile:read`), de forma idempotente; `20261125120100_remove_form_permission_grants.js` remove as concessões das chaves descontinuadas `form:read` e `form:manage`; `20261127120000_remove_analyst_assign_grant.js` remove `request:assign` do Perfil base Analista (atribuir passa a ser exclusivo de Administrador/Admin Root). Todas têm `down` no-op deliberado: remover concessões aditivas ou reconstruir um estado anterior não distinguível quebraria perfis legítimos.

Chaves adicionadas depois da Rodada 01 também têm backfill idempotente para bancos já semeados, porque o deploy não executa seeds: `20261204100001_backfill_conversation_permissions.js` (RF21), `20261204120100_backfill_request_sla_pause_permission.js` (RF14), `20261205120000_backfill_conversation_reply_permission.js` (RF21) e `20261216120000_backfill_sla_policy_permissions.js` (RF10). Este último concede `sla_policy:read` e `sla_policy:manage` a Administrador e Admin Root, e somente `sla_policy:read` a Visualizador, seguindo a matriz de `src/shared/catalog/baseProfiles.ts`. O RF31 acrescenta `20261219000200_backfill_connector_permission.js`: concede `connector:manage` ao perfil root (por `is_root`) e ao perfil base Administrador ativo (`is_root = false`, nome normalizado), sem tocar perfis customizados homônimos; o `down` remove apenas essas concessões.

Essas três migrations precisam rodar **antes** de o código novo receber tráfego. `buildEffectivePermissions` falha alto para dependência ausente e para chave fora do catálogo, então perfis ainda sem as dependências (ou ainda com `form:*`) quebrariam `/auth/me`, login e `GET /profiles` até a migration ser aplicada. O deploy deve rodar a migration e só então liberar a aplicação.

## Tabela `users`

A tabela `users` armazena os usuários que poderão utilizar o mecanismo de autenticação da aplicação.

Cada usuário possui um identificador único, um e-mail utilizado para identificação no login, uma senha armazenada exclusivamente em formato de hash e um perfil associado.

### Estrutura

| Campo                  | Tipo         | Obrigatório | Restrição / Default                                       | Finalidade                                     |
| ---------------------- | ------------ | ----------- | --------------------------------------------------------- | ---------------------------------------------- |
| `user_id`              | INTEGER      | Sim         | Primary Key, auto increment                               | Identificador único do usuário                 |
| `full_name`            | VARCHAR(150) | Sim         | NOT NULL                                                  | Nome completo do usuário                       |
| `email`                | VARCHAR(254) | Sim         | UK `users_email_unique`, UK `uk_users_email_ci`, NOT NULL | E-mail utilizado para identificação do usuário |
| `password_hash`        | VARCHAR(255) | Sim         | NOT NULL                                                  | Armazena exclusivamente o hash da senha        |
| `profile_id`           | INTEGER      | Sim         | Foreign Key, NOT NULL                                     | Identifica o perfil associado ao usuário       |
| `is_active`            | BOOLEAN      | Sim         | DEFAULT TRUE                                              | Indica se o usuário está ativo                 |
| `must_change_password` | BOOLEAN      | Sim         | DEFAULT TRUE (revisão #130)                               | Exige troca de senha no primeiro acesso        |
| `created_at`           | TIMESTAMP    | Sim         | DEFAULT CURRENT_TIMESTAMP                                 | Data e hora de criação do registro             |
| `updated_at`           | TIMESTAMP    | Sim         | DEFAULT CURRENT_TIMESTAMP                                 | Data e hora da última atualização registrada   |

### Restrições

- `user_id` é a chave primária da tabela;
- `email` não pode ser nulo;
- `email` deve possuir valor único, inclusive ignorando caixa
  (`uk_users_email_ci`, sobre `lower(email)`);
- `users_email_unique` foi mantido de propósito: a unicidade simples já é
  implicada pelo índice `lower(email)`, mas é ele que atende `WHERE email = $1`
  no login (o índice de expressão não serve para busca exata pela coluna);
- `password_hash` não pode ser nulo;
- `profile_id` não pode ser nulo;
- `profile_id` referencia `profiles.profile_id`;
- no máximo uma conta pode usar o Perfil marcado com `is_root`: o trigger `trg_users_single_root` recusa a segunda conta, inclusive em `INSERT`/`UPDATE` diretos;
- `is_active` não pode ser nulo e possui valor padrão `TRUE`;
- `must_change_password` possui valor padrão `TRUE` desde a revisão #130,
  alinhado ao cadastro feito pela aplicação. Os seeds informam o valor
  explicitamente (`false` nos usuários de teste, `true` nos cenários de troca
  pendente), para não depender do default;
- `created_at` e `updated_at` são preenchidos inicialmente com a data e hora da criação do registro.

### Relacionamento com `profiles`

A coluna `profile_id` é uma chave estrangeira que referencia `profiles.profile_id`.

A restrição utiliza `ON DELETE RESTRICT`. Dessa forma, um perfil que ainda esteja associado a usuários não poderá ser removido do banco de dados.

Exemplo:

```text
profiles
profile_id | name
-----------|---------------
1          | Administrador

users
user_id | full_name    | profile_id
--------|--------------|-----------
1       | Example User | 1
```

Neste exemplo, o usuário está associado ao perfil `Administrador` por meio de `profile_id = 1`.

### Regra de senha

A coluna `password_hash` nunca deve armazenar a senha original do usuário em texto puro.

A geração e a validação do hash são responsabilidades do Backend. O banco de dados recebe e persiste somente o hash resultante.

### Regra de e-mail

O e-mail é utilizado como identificador para autenticação e possui restrição `UNIQUE`.

Para manter uma representação consistente dos endereços de e-mail, a aplicação normaliza o valor para letras minúsculas antes da persistência e da consulta. O banco reforça a mesma regra com `uk_users_email_ci` (`UNIQUE (lower(email))`), criado na revisão do banco (issue #130).

Essa regra deverá ser validada em conjunto com o Backend antes da conclusão da Issue.

### Regra de usuário ativo

A coluna `is_active` permite desativar o acesso de um usuário sem remover seu registro do banco de dados.

Um usuário recém-criado recebe `is_active = TRUE` por padrão.

A decisão sobre permitir ou negar autenticação quando `is_active = FALSE` pertence à lógica do Backend.

### Regra de atualização

O valor de `updated_at` recebe a data e hora atual na criação do registro.

Atualizações posteriores desse campo deverão ser realizadas pela aplicação quando os dados do usuário forem modificados.

## Decisões de modelagem

### Separação entre usuários e perfis

Os perfis foram armazenados em uma tabela própria (`profiles`) em vez de serem gravados diretamente como texto na tabela `users`.

Essa decisão evita repetição de informações e permite que vários usuários utilizem o mesmo perfil por meio do relacionamento `profiles` 1:N `users`.

### Identificação do usuário

A coluna `user_id` é utilizada como identificador interno e chave primária do usuário.

O e-mail é utilizado como identificador para o processo de autenticação, mas não substitui a chave primária da tabela.

### Unicidade do e-mail

A coluna `email` possui restrição `UNIQUE` para impedir que dois usuários sejam cadastrados com o mesmo endereço de e-mail. O índice `uk_users_email_ci` estende a regra para variações de caixa.

A normalização do e-mail para letras minúsculas é feita pela aplicação e garantida pelo banco desde a revisão do banco (issue #130).

### Armazenamento de senha

A tabela `users` não possui uma coluna destinada ao armazenamento da senha em texto puro.

Somente o resultado do processo de hash deve ser persistido em `password_hash`.

O algoritmo utilizado para geração e comparação do hash não é responsabilidade da camada de persistência.

### Exclusão de perfis

O relacionamento entre `users` e `profiles` utiliza `ON DELETE RESTRICT`.

Essa decisão protege a integridade referencial, impedindo a exclusão de um perfil enquanto existirem usuários associados a ele.

### Desativação de registros

As tabelas `users` e `profiles` possuem a coluna `is_active`.

Essa abordagem permite desativar registros sem removê-los fisicamente do banco de dados, preservando as referências existentes.

### Controle de atualização

As colunas `created_at` e `updated_at` recebem inicialmente a data e hora da criação do registro.

A atualização posterior de `updated_at` será responsabilidade da aplicação.

### Perfis como dados de referência

Os perfis base são `Solicitante`, `Analista`, `Visualizador`, `Administrador` e `Admin Root`; seus nomes em `profiles.name` são os rótulos de exibição retornados pela API.

As linhas de perfil continuam sendo dados de referência; a composição de Permissões (chave + vínculo), a marca `is_root` e as flags de Atribuibilidade são (re)aplicadas de forma idempotente pela seed `014_base_profile_permissions.js`, a partir da matriz de referência em código (`src/shared/catalog/baseProfiles.ts`). O seed procura os perfis base por `lower(name)` e o Admin Root pela marca `is_root` — nunca pelo nome — e nunca cria uma segunda linha: não reativa nem altera `is_active`/nome de perfil existente e não remove concessões fora da matriz. A migration `20261123140000_rename_base_profile_names_to_display_labels.js` atualiza os nomes canônicos antigos para os rótulos de exibição. A migration `20261126120000_rename_gestor_profile_to_visualizador.js` renomeia o Perfil de leitura de `Gestor` para `Visualizador`, sem alterar `profile_id`, concessões ou snapshots históricos.

A conta Admin Root é única e nasce apenas da seed `015_admin_root_account.js`, a partir das variáveis de ambiente `ADMIN_ROOT_EMAIL`/`ADMIN_ROOT_PASSWORD`/`ADMIN_ROOT_NAME`; nenhuma rota cria, promove, desativa, troca de perfil ou redefine a conta.

Essa decisão garante que qualquer ambiente que execute as migrations receba automaticamente os perfis necessários para o funcionamento inicial da aplicação.

## Fora do escopo

Esta implementação está limitada à preparação da persistência necessária para autenticação.

Não fazem parte desta Issue:

- implementação dos endpoints de autenticação;
- geração ou validação de tokens;
- implementação da lógica de login;
- comparação de senha com `password_hash`;
- definição do algoritmo de hash;
- implementação de autorização por perfil;
- modelagem detalhada de permissões;
- recuperação ou redefinição de senha;
- integração com diretório corporativo;
- dados organizacionais adicionais do usuário, como área, departamento ou contato adicional;
- implementação automática da atualização de `updated_at`;
- implementação de regras de negócio relacionadas ao status `is_active`.

Esses itens deverão ser tratados pelas respectivas Issues ou alinhados posteriormente com o Backend e Produto.

## Migrations

A estrutura e os dados de referência desta Issue são controlados por migrations gerenciadas pelo Knex.

As migrations devem ser executadas na seguinte ordem:

1. `20260812234318_create_profiles.js`
2. `20260812234600_insert_initial_profiles.js`
3. `20260812235002_create_users.js`
4. `20261119120000_add_rbac_flags_to_profiles.js`
5. `20261119120100_create_profile_permissions.js`
6. `20261119120200_drop_internal_notes_author_role_check.js`
7. `20261122120000_add_profile_audit_entity_type.js`
8. `20261122120100_profiles_active_name_unique_ci.js`

Essa ordem garante que a tabela `profiles` exista antes da inserção dos perfis iniciais e que os perfis estejam disponíveis antes da criação e utilização da relação com `users`.

A ordem também favorece o rollback, pois a tabela `users` é removida antes da tentativa de remoção dos perfis de referência.

### Migration `create_profiles`

Responsável pela criação da tabela `profiles` e de suas restrições.

### Migration `insert_initial_profiles`

Responsável pela inserção dos dados de referência necessários para os perfis da aplicação.

A migration cadastra os seguintes valores na tabela `profiles`:

| `name`          |
| --------------- |
| `solicitante`   |
| `analista`      |
| `administrador` |
| `gestor`        |

Os identificadores `profile_id` não são definidos manualmente e são gerados automaticamente pelo banco de dados.

Antes da inserção, a migration consulta quais perfis já existem e insere somente os registros ausentes.

Esses são os valores históricos da migration. A migration
`20261123140000_rename_base_profile_names_to_display_labels` renomeia os
registros existentes para `Solicitante`, `Analista`, `Administrador` e `Gestor`;
a migration `20261126120000_rename_gestor_profile_to_visualizador` leva o
Perfil de leitura ao rótulo vigente `Visualizador`. O seed cria os rótulos
vigentes em instalações novas. O Perfil Admin Root é criado pelo seed e
identificado por `is_root`.

Essa estratégia reduz o risco de duplicidades sem utilizar `ON CONFLICT`, mantendo compatibilidade com o PostgreSQL 18 utilizado atualmente no ambiente de desenvolvimento (`postgres:18-alpine`, conforme o `README.md`).

### Migration `create_users`

Responsável pela criação da tabela `users`, incluindo:

- chave primária `user_id`;
- unicidade de `email`;
- obrigatoriedade de `password_hash`;
- chave estrangeira `profile_id`;
- relacionamento com `profiles`;
- restrição `ON DELETE RESTRICT`.

### Migration `add_profile_audit_entity_type`

Amplia o `CHECK chk_audit_history_entity_type` para aceitar a entidade `profile` (eventos de criação, edição, ativação, desativação e duplicação de Perfil). A lista do banco acompanha `src/shared/audit/auditCatalog.ts` no mesmo PR.

### Migration `profiles_active_name_unique_ci`

Substitui o `UNIQUE` global de `profiles.name` pelo índice parcial `uk_profiles_active_name_lower` (`UNIQUE (lower(name)) WHERE is_active`). A unicidade passa a ser case-insensitive e restrita aos Perfis ativos, exatamente como o contrato de edição de Perfil exige. O `down` restaura o `UNIQUE` global; como o `up` permite homônimos entre Perfis inativos, o rollback falha antes do DDL, com mensagem instrutiva, quando existe nome repetido — renomear linhas automaticamente seria perda silenciosa de dado. Nesse caso, resolva os homônimos antes de repetir o rollback. A mesma regra vale para o ciclo de migrations no CI, que roda com banco vazio.

### Configuração do banco

As informações de conexão são obtidas por variáveis de ambiente:

```text
DB_HOST
DB_PORT
DB_NAME
DB_USER
DB_PASSWORD
```

O arquivo `.env.example` documenta as variáveis necessárias sem armazenar credenciais reais.

O arquivo `.env` com os valores reais não deve ser versionado.

### Execução

Após configurar as credenciais do ambiente PostgreSQL, as migrations poderão ser executadas com:

```bash
npm run migrate:latest
```

Para desfazer o último lote de migrations:

```bash
npm run migrate:rollback
```

Para criar uma nova migration:

```bash
npm run migrate:make -- migration-name
```

### Situação atual

A conectividade com o servidor PostgreSQL foi validada a partir do ambiente de desenvolvimento utilizando o driver `pg`.

A versão do servidor foi confirmada como PostgreSQL 18.

As migrations foram criadas e tiveram sua estrutura, formatação e importação validadas localmente.

A execução das migrations no banco permanece pendente.

A Issue não deve ser considerada completamente validada até que as migrations sejam executadas e a estrutura resultante seja conferida no PostgreSQL.

## Validações

### Validações realizadas

Até o momento foram realizadas as seguintes validações:

- carregamento do `knexfile.js` pelo Node.js;
- conexão com o servidor PostgreSQL utilizando o driver `pg`;
- confirmação da versão PostgreSQL 18;
- importação da migration `create_profiles`;
- importação da migration `insert_initial_profiles`;
- importação da migration `create_users`;
- presença das funções `up` e `down` nas três migrations;
- validação da migration `insert_initial_profiles` com Prettier;
- definição dos nomes históricos dos perfis iniciais e migração para os rótulos
  de exibição, com `Gestor` preservado apenas como nome histórico até a
  migration de renomeação para `Visualizador`;
- revisão da estratégia de inserção dos perfis sem utilização de `ON CONFLICT`;
- revisão da compatibilidade da estratégia de inserção com PostgreSQL 9.0;
- `npm run typecheck` executado sem erros;
- `npm run lint` executado sem erros;
- `npm run build` executado sem erros;
- arquivos relacionados à implementação validados com Prettier;
- `git diff --cached --check` executado sem erros;
- revisão dos nomes técnicos para conformidade com o padrão em inglês do projeto;
- revisão do relacionamento `profiles` 1:N `users`;
- documentação das constraints e decisões de modelagem.

### Validações pendentes

Ainda precisam ser realizadas as seguintes validações:

- configurar as credenciais reais no arquivo `.env`;
- executar `npm run migrate:latest`;
- confirmar a criação das tabelas `profiles` e `users`;
- confirmar a criação dos cinco perfis base na tabela `profiles`;
- confirmar que não foram criados perfis duplicados;
- conferir os tipos das colunas;
- validar as chaves primárias;
- validar a restrição `UNIQUE` de `email`;
- validar a chave estrangeira `users.profile_id`;
- validar o comportamento de `ON DELETE RESTRICT`;
- validar os valores padrão de `is_active`, `created_at` e `updated_at`;
- executar rollback das migrations em ambiente de desenvolvimento;
- validar a normalização do e-mail com o Backend;
- validar o contrato de persistência com o Backend;
- solicitar revisão da modelagem por outro integrante.

## Status da Issue

A estrutura de persistência, as migrations de schema, a migration de dados de referência e a documentação estão preparadas.

A conectividade com o PostgreSQL já foi validada.

A Issue permanece em validação enquanto as migrations não forem executadas e a estrutura resultante não for conferida no banco de dados.

## Referência pública de Perfil (issue #199)

`profiles.profile_id` é a identidade estável do Perfil e é exposta na API como
string (`ProfileReference.id`, `profileId` nas escritas) — a mesma identidade de
`GET /profiles/:id`. `profiles.name` é rótulo mutável: nunca identifica nem
autoriza. Ver `docs/adr/0007-referencia-de-perfil.md`.

O snapshot de Perfil não vive em `users`: ele é congelado no registro histórico
que o exibiu.

| Tabela                   | Coluna                            | Papel                                                                      |
| ------------------------ | --------------------------------- | -------------------------------------------------------------------------- |
| `request_internal_notes` | `author_profile_id_at_creation`   | ID do Perfil do autor na criação; `NULL` em notas históricas               |
| `request_internal_notes` | `author_profile_name_at_creation` | Nome do Perfil do autor na criação (congelado; `varchar(60)`)              |
| `audit_history`          | `actor_profile_id`                | ID do Perfil do ator no evento; `NULL` em eventos anteriores               |
| `audit_history`          | `actor_profile_name`              | Nome do Perfil do ator no evento (congelado; `varchar(60)`)                |
| `audit_history`          | `denied_permission_keys`          | Chaves de Permissão avaliadas na recusa `*.access_denied`; `{}` nas demais |

As duas FKs usam `ON DELETE RESTRICT`, coerentes com a trilha append-only:
Perfil não é excluído fisicamente e o histórico não perde a identidade
registrada. Renomear um Perfil não reescreve snapshots.

Migrations reversíveis:
`20261123160000_add_audit_actor_profile_snapshot.js` e
`20261123160100_add_internal_note_author_profile.js`. O `down` remove as colunas
novas e restaura `author_profile_name_at_creation` como
`author_role_at_creation`; o ID registrado nos registros novos é perdido, o nome
histórico permanece. O rollback da Nota interna falha explicitamente se existir
nome de Perfil acima de 30 caracteres, porque estreitar a coluna truncaria o
snapshot.
