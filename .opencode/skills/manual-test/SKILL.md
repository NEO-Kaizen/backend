---
name: manual-test
description: "Teste manual de uma mudança do backend NEO Kaizen contra um stack descartável: PostgreSQL temporário, migrations/seeds, build, servidor local e exercício real das rotas com evidências. Use depois do review aprovado, antes de abrir/mergear a PR."
disable-model-invocation: true
---

Output language: relatório e comentário em português; comandos e nomes técnicos em inglês.

# Teste manual do backend

## Objetivo

Provar que a implementação funciona de acordo com a issue, não apenas que os testes automatizados passam. O teste roda contra um PostgreSQL descartável e um servidor real, sem tocar no banco de desenvolvimento, em produção ou em dados reais.

## Pré-condições

- Review final `APROVADO`.
- Branch e SHA congelados; anote `git rev-parse HEAD`.
- Checkout compartilhado: `~/OpenBot/Shared/neo-kaizen/backend`.
- Node 24:

```bash
source ~/.nvm/nvm.sh
nvm use 24 >/dev/null
```

- Docker disponível.
- O checkout **não pode ter `.env`**. O `knexfile.js` carrega `.env` com `override: true`, então um `.env` sobrescreveria as variáveis do banco de teste. Se existir, pare.

## 1. Subir o banco descartável

```bash
cd ~/OpenBot/Shared/neo-kaizen/backend
npm run test:db:up
```

O compose sobe `postgres-test` em `127.0.0.1:55432`, banco `neo_test`, usuário `neo_test`, senha `neo_test`, com `tmpfs`.

## 2. Aplicar migrations e seeds

```bash
export DB_HOST=127.0.0.1
export DB_PORT=55432
export DB_NAME=neo_test
export DB_USER=neo_test
export DB_PASSWORD=neo_test

npm run migrate:latest
ADMIN_ROOT_EMAIL=admin.root@example.com \
ADMIN_ROOT_PASSWORD=change-this-admin-root-password \
ADMIN_ROOT_NAME="Admin Root" \
npm run seed:run
```

Se a issue mudou schema, teste também o rollback no banco descartável:

```bash
npm run migrate:rollback
npm run migrate:latest
```

## 3. Build e servidor

```bash
export PORT=3100
export NODE_ENV=development
export JWT_SECRET=manual-test-secret
export JWT_EXPIRES_IN=1d
export PROTOCOL_FPE_KEY=manual-test-fpe-key
export SWAGGER_ENABLED=true
export CACHE_ENABLED=false

npm run build
npm run start:prod > /tmp/neo-manual-<issue>.log 2>&1 &
echo $! > /tmp/neo-manual-<issue>.pid
```

Aguarde o servidor:

```bash
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3100/auth/me
```

Esperado: `401` (sem cookie). Se não subir, leia o log e pare.

## 4. Checklist

Derive os cenários da issue:

1. **Histórias de usuário e critérios de aceite**: cada critério verificável vira uma linha do checklist.
2. **Contrato**: rotas alteradas em `src/docs/`; confira métodos, payload, resposta e códigos de erro.
3. **Caminho feliz**: o fluxo principal, com o perfil correto.
4. **Autenticação**: sem cookie → `401`.
5. **Autorização**: perfil sem permissão → `403`; escopo `own`/`all`.
6. **Validação**: payload inválido, campo ausente, limite, enum inválido → `400`.
7. **Não encontrado / conflito**: `404`, `409`, quando aplicável.
8. **Persistência**: leia de volta pela API ou pelo banco descartável.
9. **Migration/rollback**: schema novo sobe e volta.
10. **Swagger**: `GET /api-docs/swagger.json` contém a rota/schema quando o contrato mudou.

Se a issue for só documentação/processo, o checklist é: leitura completa, links, renderização Markdown, coerência com `AGENTS.md`/`CODING_STANDARDS.md`.

## 5. Autenticação nos testes

Use os usuários semeados:

| Perfil        | E-mail                          | Senha       |
| ------------- | ------------------------------- | ----------- |
| Analista      | `analista_teste@email.com`      | `steste123` |
| Administrador | `administrador_teste@email.com` | `steste123` |
| Solicitante   | `solicitante_teste@email.com`   | `steste123` |
| Visualizador  | `gestor_teste@email.com`        | `steste123` |

```bash
curl -sS -i -c /tmp/neo-cookies-<issue>.txt \
  -H 'Content-Type: application/json' \
  -d '{"email":"analista_teste@email.com","password":"steste123"}' \
  http://127.0.0.1:3100/auth/login
```

Depois use `-b /tmp/neo-cookies-<issue>.txt` nas requisições autenticadas. Nunca cole cookies, tokens ou senhas no comentário.

## 6. Evidências

Para cada cenário, registre:

- comando executado;
- status HTTP;
- trecho relevante da resposta (sem dados sensíveis);
- resultado esperado × obtido;
- quando aplicável, consulta de persistência no banco descartável.

```bash
curl -sS -i -b /tmp/neo-cookies-<issue>.txt \
  -H 'Content-Type: application/json' \
  -d '<payload>' \
  http://127.0.0.1:3100/<rota>
```

Para consultar o banco:

```bash
docker compose exec -T postgres-test \
  psql -U neo_test -d neo_test -c "<select>"
```

## 7. Limpeza

Sempre limpe, mesmo em falha:

```bash
kill "$(cat /tmp/neo-manual-<issue>.pid)" 2>/dev/null || true
npm run test:db:down
rm -f /tmp/neo-manual-<issue>.pid /tmp/neo-manual-<issue>.log /tmp/neo-cookies-<issue>.txt
```

## 8. Veredito

- **PASS**: todos os cenários do checklist passaram e as evidências estão registradas.
- **FAIL**: pelo menos um cenário falhou; descreva passos numerados, esperado e obtido.
- **BLOCKED**: não foi possível testar por falta de ambiente, permissão, decisão ou dado; diga exatamente o que faltou.

Poste o comentário na issue com o template da skill `coworking`, incluindo o SHA testado e o marcador `<!-- neo-issue-loop:manual-test:<issue>:<sha> -->`.

Não edite código, não commite, não faça merge e não feche a issue. Se falhar, devolva o relatório ao Orquestrador para o Implementador corrigir.
