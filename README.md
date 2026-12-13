# Neo Kaizen — Backend

[![CI](https://github.com/NEO-Kaizen/backend/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/NEO-Kaizen/backend/actions/workflows/ci.yml)

Esqueleto inicial do backend do projeto Neo Kaizen.

## Requisitos

- Node.js 24+ (recomendado: LTS mais recente)
- npm 9+
- Docker com o plugin Docker Compose (opcional: ambiente completo em containers)

## Instalação

```bash
npm install
```

## Configuração de ambiente

Copie o arquivo de exemplo e ajuste as variáveis conforme necessário:

```bash
cp .env.example .env
```

| Variável                         | Descrição                                                                                  | Exemplo / Padrão        |
| -------------------------------- | ------------------------------------------------------------------------------------------ | ----------------------- |
| `PORT`                           | Porta do servidor HTTP                                                                     | `3000`                  |
| `JWT_SECRET`                     | Chave secreta usada para assinar e validar os tokens JWT                                   | `sua-chave-secreta`     |
| `JWT_EXPIRES_IN`                 | Tempo de expiração dos tokens gerados                                                      | `1d`                    |
| `SESSION_IDLE_TIMEOUT_SECONDS`   | Janela de inatividade da sessão autenticada (RF23)                                         | `1800`                  |
| `SESSION_WARNING_BEFORE_SECONDS` | Antecedência do aviso de expiração exibido pelo frontend (deve ser menor que o timeout)    | `60`                    |
| `NODE_ENV`                       | Ambiente de execução (`development`, `production`)                                         | `development`           |
| `CORS_ORIGINS`                   | Origens permitidas para requisições cross-origin, separadas por `,`                        | `http://localhost:5173` |
| `COOKIE_NAME`                    | Nome do cookie de sessão de autenticação                                                   | `session_id`            |
| `PROTOCOL_FPE_KEY`               | Chave secreta do FPE/Feistel que gera o protocolo não enumerável (obrigatória em produção) | `sua-chave-fpe`         |
| `UPLOAD_DIR`                     | Diretório dos assets públicos (portal e avatares)                                          | `uploads`               |
| `ATTACHMENT_DIR`                 | Diretório privado dos anexos de solicitação, Pendência e Conversa                          | `uploads/private`       |
| `SWAGGER_ENABLED`                | Habilita a documentação Swagger/OpenAPI (somente em desenvolvimento)                       | `true`                  |

## Rodando com Docker

O ambiente completo (PostgreSQL + aplicação) sobe com um único comando, sem precisar instalar Node ou PostgreSQL na máquina:

```bash
cp .env.example .env
npm run docker:dev
```

O `docker compose up` inicia o PostgreSQL (aguardando o health check) e a aplicação com hot-reload via `--watch`. As variáveis do `.env` são usadas pelos containers; dentro da rede do compose o `DB_HOST` é sobrescrito para o serviço `postgres` e o `DB_PORT` para `5432`, enquanto o fluxo local usa o `localhost` e a `DB_PORT` do `.env`.

Para rodar as migrations no container (com o ambiente no ar):

```bash
npm run docker:migrate:latest
```

Para popular os dados de desenvolvimento:

```bash
npm run docker:seed:run
```

Para acrescentar cenários de demonstração/teste sem misturá-los às seeds-base:

```bash
npm run docker:seed:scenarios:run
```

As seeds de cenário ficam em `seeds/scenarios`, são executadas somente por esse
comando e pressupõem que as migrations e as seeds-base já tenham sido aplicadas.
Elas devem ser idempotentes para permitir novas execuções no mesmo banco. Para
executar apenas um cenário, informe seu arquivo com `--specific`:

```bash
npm run docker:seed:scenarios:run -- --specific=001_dashboard_demo.js
```

Para recriar o volume do banco e subir o ambiente do zero, aplicando migrations e seeds (recria o volume — **apaga os dados**; reconstrói a imagem, então use também após alterar `package.json`/`package-lock.json`):

```bash
npm run docker:db:setup
```

Para apenas remover os containers e o volume do banco:

```bash
npm run docker:db:reset
```

Para desfazer o último lote:

```bash
npm run docker:migrate:rollback
```

Para criar uma nova migration:

```bash
npm run docker:migrate:make -- nome-da-migration
```

Outros comandos úteis:

```bash
docker compose logs -f app
docker compose exec app npx tsc --noEmit
docker compose exec postgres sh -c 'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

Notas:

- O PostgreSQL é publicado apenas em loopback (`127.0.0.1`), na porta definida por `DB_PORT` (padrão `5432`). Se essa porta estiver ocupada no host, defina `DB_PORT` com outra porta: os comandos npm executados no host usam esse valor, enquanto dentro da rede do compose o `DB_HOST` é sobrescrito para `postgres` e `DB_PORT` para `5432`.
- Os dados do PostgreSQL persistem no volume `postgres_data` entre `docker compose down` e `up`; use `docker compose down -v` para apagá-los.
- O `node_modules` do container `app` fica em um volume anônimo (`/app/node_modules`) que sobrepõe o da imagem. Por isso, após alterar `package.json`/`package-lock.json`, rode `npm run docker:db:setup` (reconstrói a imagem e recria os volumes) para instalar as dependências novas — `npm run docker:dev` sozinho continua usando o `node_modules` antigo.
- As credenciais do banco (`POSTGRES_USER`, `POSTGRES_PASSWORD` e `POSTGRES_DB`, derivadas do `.env`) só inicializam o banco quando o volume está vazio. Alterá-las depois da primeira inicialização não muda o usuário e o banco existentes: recrie o ambiente com `docker compose down -v` (apaga os dados) ou ajuste as credenciais diretamente no banco.
- As imagens base estão fixadas por digest (`node:24-bookworm-slim` e `postgres:18-alpine`); atualize os digests periodicamente para receber correções de segurança.

## Banco de dados

O projeto utiliza PostgreSQL como banco de dados e Knex para gerenciamento das migrations.

As variáveis necessárias para conexão estão documentadas no arquivo `.env.example`.

A documentação da persistência (autenticação, pedidos e configuração global) está disponível em:

- [Persistência para autenticação](docs/database/authentication-persistence.md)
- [Persistência dos pedidos (solicitações)](docs/database/requests-persistence.md)
- [Persistência da configuração global](docs/database/system-settings-persistence.md)
- [Persistência da pausa de SLA](docs/database/sla-pause-persistence.md)

As regras de negócio ficam em [`docs/rules/`](docs/rules/README.md), as decisões
difíceis de reverter em [`docs/adr/`](docs/adr/), e o contrato HTTP na
especificação OpenAPI em [`src/docs/`](src/docs/) — não há contrato duplicado em
Markdown. O mapa dos documentos antigos está em
[`docs/superseded.md`](docs/superseded.md).

As migrations e os seeds podem ser executados após a configuração das credenciais do banco:

```bash
npm run migrate:latest   # aplica as migrations pendentes
npm run seed:run         # popula os dados de desenvolvimento
npm run seed:scenarios:run # acrescenta cenários opcionais de demonstração/teste
```

Para aplicar migrations e seeds em sequência:

```bash
npm run db:setup
```

> Se o histórico de migrations estiver inválido (por exemplo, após migrations renomeadas ou removidas), recrie o banco de desenvolvimento com `npm run docker:db:reset` (remove o volume) e depois `npm run docker:db:setup`.

Os perfis iniciais da aplicação são inseridos automaticamente pela migration `insert_initial_profiles`; a composição de Permissões, a marca de Admin Root e as flags de Atribuibilidade são aplicadas de forma idempotente pelo seed `014_base_profile_permissions.js`. A conta Admin Root nasce do seed `015_admin_root_account.js` a partir de `ADMIN_ROOT_EMAIL`/`ADMIN_ROOT_PASSWORD`/`ADMIN_ROOT_NAME` (sem essas variáveis, o seed apenas avisa e não cria a conta); ela nasce com troca de senha obrigatória no primeiro login. A Política de SLA de fábrica (versão 1 ativa) nasce da migration de dados `20261205120200_seed_default_sla_policy.js`, que garante as quatro prioridades da matriz de forma não destrutiva antes de inserir a versão.

Para desfazer o último lote de migrations:

```bash
npm run migrate:rollback
```

## Execução

```bash
npm start
```

Em modo desenvolvimento, com reload automático:

```bash
npm run dev
```

O servidor roda em `http://localhost:3000` (ou na porta definida em `PORT`).

## Documentação da API (Swagger/OpenAPI)

O contrato da API (endpoints, parâmetros, schemas, exemplos de request/response e códigos de erro) é definido exclusivamente na especificação OpenAPI 3.0.1 e exposto pelo Swagger. A especificação vive em [`src/docs/`](src/docs/) e é materializada em [`docs/openapi.json`](docs/openapi.json) para consumo sem subir o backend.

A documentação interativa fica disponível apenas em desenvolvimento:

- UI: `GET http://localhost:3000/api-docs`
- JSON: `GET http://localhost:3000/api-docs/swagger.json`

Para testar endpoints protegidos no Swagger UI, faça login primeiro em `POST /auth/login`; o servidor define o cookie HttpOnly `session_id`, que o navegador envia automaticamente nas requisições seguintes.

> O Swagger só é montado quando `NODE_ENV=development` e `SWAGGER_ENABLED=true` (definido em `.env`). Nunca é exposto em produção.

## Scripts de documentação

| Comando                      | Descrição                                                         |
| ---------------------------- | ----------------------------------------------------------------- |
| `npm run docs:types`         | Gera `docs/type-inference.md` a partir do código                  |
| `npm run docs:types:check`   | Falha se `docs/type-inference.md` estiver desatualizado           |
| `npm run docs:openapi`       | Gera `docs/openapi.json` a partir de `src/docs/`                  |
| `npm run docs:openapi:check` | Valida a spec, os `$ref`s, as rotas reais e o artefato versionado |
| `npm run docs:check`         | Inventário de tipos, OpenAPI e paridade de rotas                  |

## Testes

A suíte usa [Vitest](https://vitest.dev/) em quatro camadas (`unit`,
`integration`, `e2e` e `db`). As três primeiras não dependem de banco; a camada
`db` usa um PostgreSQL descartável para testar persistência, constraints,
transações e auditoria de verdade.

```bash
# Sobe o PostgreSQL descartável da camada db
npm run test:db:up

# Toda a suíte (unit + integration + e2e + db)
npm test

# Camadas isoladas (as três primeiras não precisam do banco)
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:db

# Gate completo: check + test
npm run verify

# Derruba e recria o banco de teste do zero
npm run test:db:down
```

O racional da escolha do Vitest (em vez do Jest), a organização das camadas, o
banco descartável e as convenções estão documentados em
[`docs/testing.md`](docs/testing.md).

## Scripts

| Comando                               | Descrição                                            |
| ------------------------------------- | ---------------------------------------------------- |
| `npm start`                           | Executa o servidor                                   |
| `npm run dev`                         | Executa o servidor com reload automático             |
| `npm run docker:dev`                  | Sobe o ambiente Docker (PostgreSQL + app)            |
| `npm run docker:migrate:latest`       | Executa as migrations pendentes no container         |
| `npm run docker:migrate:rollback`     | Desfaz o último lote de migrations no container      |
| `npm run docker:migrate:make -- nome` | Cria uma nova migration no container                 |
| `npm run docker:seed:run`             | Popula os dados de desenvolvimento no container      |
| `npm run docker:seed:scenarios:run`   | Acrescenta cenários opcionais no container           |
| `npm run docker:db:setup`             | Recria o volume e aplica migrations e seeds          |
| `npm run docker:db:reset`             | Remove containers e o volume do banco                |
| `npm run build`                       | Compila o TypeScript para `dist/`                    |
| `npm run start:prod`                  | Executa o build gerado                               |
| `npm run typecheck`                   | Checa os tipos com `tsc --noEmit`                    |
| `npm run lint`                        | Roda o ESLint                                        |
| `npm run lint:fix`                    | Corrige automaticamente os problemas do ESLint       |
| `npm run format`                      | Formata o código com Prettier                        |
| `npm run format:check`                | Verifica a formatação com Prettier                   |
| `npm run migrate:make -- nome`        | Cria uma nova migration                              |
| `npm run migrate:latest`              | Executa as migrations pendentes                      |
| `npm run migrate:rollback`            | Desfaz o último lote de migrations                   |
| `npm run seed:run`                    | Popula os dados de desenvolvimento                   |
| `npm run seed:scenarios:run`          | Acrescenta cenários opcionais de teste/demo          |
| `npm run db:setup`                    | Aplica migrations e seeds em sequência               |
| `npm test`                            | Executa toda a suíte (unit + integration + e2e + db) |
| `npm run test:unit`                   | Executa apenas os testes unitários                   |
| `npm run test:integration`            | Executa apenas os testes de integração               |
| `npm run test:e2e`                    | Executa apenas os testes de ponta a ponta (E2E)      |
| `npm run test:db`                     | Executa apenas os testes com PostgreSQL real         |
| `npm run test:watch`                  | Executa os testes em modo watch                      |
| `npm run test:db:up`                  | Sobe o PostgreSQL descartável da camada db           |
| `npm run test:db:down`                | Remove o PostgreSQL descartável da camada db         |
| `npm run verify`                      | Roda `check` e toda a suíte de testes                |
| `npm run typecheck:tests`             | Checa os tipos dos testes                            |

## Estrutura do Projeto

```text
src/
├── app.ts                  # Configuração da aplicação Express e middlewares globais
├── server.ts               # Ponto de entrada e inicialização do servidor HTTP
├── modules/                # Módulos de domínio da aplicação
└── shared/                 # Código e recursos compartilhados
    ├── errors/
    │   └── AppError.ts     # Classe padronizada para erros operacionais de negócio
    ├── middleware/
    │   ├── auth.ts         # Middleware de validação do token JWT (rotas protegidas)
    │   └── errorHandler.ts # Middleware de captura e resposta global de erros
    ├── types/
    │   ├── express.d.ts    # Extensão da tipagem nativa do Express (ex: req.user)
    │   ├── profile.ts      # Tipos do Perfil e da composição de Permissões
    │   └── user.ts         # Tipos de usuário, autenticação e sessão
    └── utils/
        └── jwtUtil.ts      # Geração e validação de tokens JWT assinados
```
