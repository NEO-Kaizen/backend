---
name: coworking
description: "Fluxo co-working de issues do backend NEO Kaizen no OpenBot: o Orquestrador pega uma sub-issue pronta, o Implementador implementa, o Revisor roda code-review e comenta na issue, o Implementador corrige e o Revisor re-revisa, o QA faz teste manual com evidências, e o Orquestrador abre/mergeia a PR, fecha a issue e chama a próxima. Use quando a tarefa for operar o time co-working ou quando uma tarefa chegar pelo canal Backend — Fluxo de Issues."
disable-model-invocation: true
---

Output language: comentários, docs e mensagens de status em português; código, branches, commits e títulos de PR em inglês.

# Coworking issue loop

## Contexto

- Repositório canônico: `NEO-Kaizen/backend` no GitHub.
- Checkout de trabalho do time: `~/OpenBot/Shared/neo-kaizen/backend`.
- Playbook e skills compartilhadas: `~/OpenBot/Shared/neo-kaizen-team/`.
- Spec em andamento: issue #244 (RF21), base `feat/244-rf21-chat`.
- As sub-issues abertas da #244 são a fila: #247, #248, #249, #250, #251, #252, #253 e #262.
- O time trabalha em uma sub-issue por vez. Uma pessoa pode intervir no canal a qualquer momento; a mensagem dela vence o plano do bot.

O checkout do time é um clone do GitHub com `.git` e `node_modules` dentro de `~/OpenBot/Shared`. Não use o checkout pessoal em `Documentos/Desafios/...` para escrever, commitar ou rodar o fluxo.

## Papéis

| Papel         | Quem          | Faz                                                                                                                      | Não faz                                                                    |
| ------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Orquestrador  | lead do canal | Seleciona a sub-issue, valida gates, cria branch, delega, cobra handoffs, abre/mergeia PR, fecha issue e chama a próxima | Implementar código, revisar ou testar por conta própria                    |
| Implementador | membro        | Implementa com TDD, atualiza contrato/docs, roda testes, commita e corrige findings                                      | Postar comentário de review, mergear, fechar issue ou mexer em outra issue |
| Revisor       | membro        | Roda `code-review` nos dois eixos, posta comentários na issue, confere findings no re-review                             | Editar código, commitar, mergear ou fechar issue                           |
| QA Manual     | membro        | Sobe stack descartável, executa checklist, coleta evidências e posta o veredito                                          | Corrigir código, commitar, mergear ou fechar issue                         |

## Regras invioláveis

1. Um único escritor por vez. Implementador é o único que altera código; Revisor e QA são read-only.
2. Nunca trabalhe em paralelo em duas sub-issues. A próxima só começa depois do merge e do fechamento da anterior.
3. Use caminhos absolutos. O shell não mantém `cd` entre chamadas.
4. Toda tarefa de handoff leva `REPO`, `BASE`, `BRANCH`, `SHA`, `ISSUE`, `ESCOPO`, `CRITÉRIOS` e `PARE SE`.
5. Não faça merge, push, close ou delete fora do fluxo descrito aqui.
6. Não use dados reais, credenciais, produção ou migrations destrutivas. Teste com banco descartável e seeds.
7. Não adicione rodapé, corpo ou co-autor aos commits. Uma linha, no máximo 72 caracteres.
8. Comentários na issue começam com o aviso de IA e usam um marcador oculto para evitar duplicata.
9. Se o provedor não conseguir rodar subagentes, o Revisor roda os dois eixos em sequência e mantém os relatórios separados.
10. O auto-merge é uma exceção autorizada pelo mantenedor para este fluxo; fora dele, vale a skill `pr`.

## Fluxo

### 0. Seleção e claim

O Orquestrador:

1. Recebe a sub-issue (`Issue #N`) ou escolhe a próxima desbloqueada da #244.
2. Lê a issue inteira com `gh issue view <n> --repo NEO-Kaizen/backend --comments`.
3. Confere:
   - label `pronto-para-agente`;
   - categoria (`bug` ou `enhancement`);
   - assignees: se estiver atribuída a outra pessoa, pare;
   - dependências do GitHub: `gh api repos/NEO-Kaizen/backend/issues/<n> --jq .issue_dependencies_summary.blocked_by`;
   - dependência semântica: se o corpo citar outra sub-issue aberta como pré-requisito (por exemplo, #247 cita o catálogo do #262), pare e pergunte antes de continuar;
   - branch-base declarada no corpo (`Base branch: ...`); se não houver, use `main`;
   - a base existe em `origin`;
   - a issue é coerente com a spec pai e tem critérios de aceite.
4. Assume a issue com `gh issue edit <n> --repo NEO-Kaizen/backend --add-assignee @me`, somente se não houver assignee.
5. Cria a branch no checkout compartilhado:

```bash
cd ~/OpenBot/Shared/neo-kaizen/backend
git fetch origin --prune
git switch --detach "origin/<base>"
git switch -c "<type>/<n>-<slug>"
git status --short
```

- `type`: `feat` para `enhancement`, `fix` para `bug`, `docs` para mudança de processo/documentação.
- Se `git status --short` não estiver vazio (fora de artefatos ignorados), pare.
- Se a branch já existir, pare e pergunte.

6. Delega a implementação ao Implementador com o template de handoff.

### 1. Implementação

O Implementador:

1. Lê a issue, a spec pai quando necessário, `AGENTS.md`, `CODING_STANDARDS.md`, `GLOSSARY.md`, `docs/rules/`, `docs/adr/`, `docs/database/` e `docs/rbac.md` da área.
2. Usa a skill `tdd` nos seams acordados na issue. Se os seams não estiverem claros, pare e pergunte ao Orquestrador/humano antes de escrever teste.
3. Implementa em fatias verticais: teste falhando → código mínimo → refatoração no review.
4. Atualiza o contrato quando necessário:
   - `src/docs/` é a fonte única do HTTP;
   - rode `npm run docs:openapi` e `npm run docs:openapi:check`;
   - persistência/schema → `docs/database/`;
   - regra de negócio → `docs/rules/`;
   - decisão difícil de reverter → ADR.
5. Usa Node 24:

```bash
source ~/.nvm/nvm.sh
nvm use 24 >/dev/null
```

6. Roda as validações:

```bash
cd ~/OpenBot/Shared/neo-kaizen/backend
npm run check
npm run test:db:up
npm test
npm run test:db:down
```

- Se `package.json`/`package-lock.json` mudarem, rode `npm ci` no checkout compartilhado antes dos testes.
- Teste direcionado primeiro; suíte completa no fim.

7. Commita uma linha por mudança coerente, sem corpo/footer:

```bash
git add -A
git commit -m "feat(scope): imperative description in English"
```

8. Devolve o handoff com SHA, arquivos, comandos e resultados. Não posta comentário de review.

### 2. Revisão 1

O Revisor:

1. Usa a skill `code-review`.
2. Fixa a base declarada pela issue e roda `git -C ~/OpenBot/Shared/neo-kaizen/backend diff "origin/<base>...HEAD"`.
3. Roda os dois eixos:
   - **Padrões**: `AGENTS.md`, `CODING_STANDARDS.md`, docs de área e o baseline de smells da skill.
   - **Especificação**: a issue, a spec pai e os critérios de aceite.
4. Se o provedor suportar subagentes, roda os dois eixos em paralelo; se não, roda em sequência e mantém os relatórios separados.
5. Posta um único comentário na issue, com o marcador `<!-- neo-issue-loop:review:<n>:<sha> -->`. Antes de postar, confira se o marcador já existe em `gh issue view <n> --json comments`.
6. Devolve o link do comentário e a lista de findings.

Formato do comentário:

```markdown
> _Comentário gerado por IA em um fluxo de revisão automatizado._

## Revisão de código — <sha>

**Veredito:** APROVADO | APROVADO COM RESSALVAS | MUDANÇAS NECESSÁRIAS
**Faixa revisada:** `origin/<base>...<sha>`
**Commits:** <lista>

### Padrões

<relatório, findings com arquivo:linha e tag>

### Especificação

<relatório, requisito da spec e situação>

### Findings

- [BLOCKER] `arquivo:linha` — o que está errado, por que importa e o que fazer.
- [QUESTION] ...
- [SUGGESTION] ...
- [NIT] ...

### O que não foi revisado

- ...
```

Tags: `[BLOCKER]`, `[SUGGESTION]`, `[QUESTION]`, `[NIT]`, `[PRAISE]`.

### 3. Correções

O Implementador:

1. Lê o comentário de review.
2. Trata todos os `[BLOCKER]` e `[QUESTION]`.
3. Trata `[SUGGESTION]` e `[NIT]` quando fizer sentido; se recusar, registra o motivo no handoff.
4. Adiciona ou ajusta testes para cada correção de comportamento.
5. Commita uma linha por correção coerente.
6. Devolve o novo SHA e o mapa finding → commit.

### 4. Revisão 2

O Revisor:

1. Revisa o diff incremental: `git diff "<last-reviewed-sha>...HEAD"`.
2. Confere finding por finding o que foi feito.
3. Procura regressões no diff novo.
4. Posta um comentário de resolução com o marcador `<!-- neo-issue-loop:rereview:<n>:<sha> -->`.

Formato:

```markdown
> _Comentário gerado por IA em um fluxo de revisão automatizado._

## Revisão de código — rodada 2 — <sha>

**Veredito:** APROVADO | MUDANÇAS NECESSÁRIAS
**Faixa revisada:** `<last-reviewed-sha>...<sha>`

| Finding anterior          | Status    | Evidência                  |
| ------------------------- | --------- | -------------------------- |
| [BLOCKER] `arquivo:linha` | RESOLVIDO | commit <sha>, teste <nome> |
| [QUESTION] ...            | PENDENTE  | ...                        |

### Novos findings

- ...

### O que não foi revisado

- ...
```

Se ainda houver `[BLOCKER]` ou `[QUESTION]` após esta segunda rodada, pare e peça decisão humana. Não abra uma terceira rodada sozinho.

### 5. Correções finais

O Implementador trata o que restou, roda o gate completo e devolve o SHA final. O Orquestrador só avança quando o Revisor declarar `APROVADO`.

### 6. Teste manual

O QA Manual:

1. Usa a skill `manual-test`.
2. Congela o SHA: `git rev-parse HEAD`. Se o Implementador commitar depois, o teste não vale.
3. Sobe um stack descartável, sem `.env` no checkout:
   - Postgres `postgres-test` em `127.0.0.1:55432`;
   - banco `neo_test`, usuário/senha `neo_test`;
   - porta HTTP livre, por exemplo `3100`;
   - `NODE_ENV=development`, `SWAGGER_ENABLED=true`, `PROTOCOL_FPE_KEY` e `JWT_SECRET` de teste.
4. Deriva o checklist da issue:
   - histórias de usuário e critérios de aceite;
   - rotas alteradas em `src/docs/`;
   - autenticação, autorização, validação, não encontrado, conflito;
   - migration/rollback quando houver schema;
   - Swagger quando o contrato mudar.
5. Executa como usuário real, com os seeds (`analista_teste@email.com` / `steste123`, `administrador_teste@email.com` / `steste123`).
6. Registra comando, status, trecho de resposta e resultado esperado/obtido.
7. Posta o comentário com o marcador `<!-- neo-issue-loop:manual-test:<n>:<sha> -->`.
8. Derruba o stack e limpa o banco.

Formato:

```markdown
> _Comentário gerado por IA em um fluxo de teste manual automatizado._

## Teste manual — <sha>

**Ambiente:** branch, base, banco descartável, porta, build
**Veredito:** PASS | FAIL | BLOCKED

| Cenário | Esperado | Obtido | Evidência                 |
| ------- | -------- | ------ | ------------------------- |
| ...     | ...      | ...    | comando + status + trecho |

### Falhas

1. Passos numerados, esperado, obtido e estado da página/API.

### Não testado

- ...

### Limpeza

- Postgres descartável derrubado; servidor parado; banco descartado.
```

Se `FAIL`, o Implementador corrige e o QA repete apenas as falhas + regressão. Depois de um ciclo de correção, se ainda falhar, pare e peça decisão humana.

### 7. PR, merge e fechamento

O Orquestrador só chega aqui com:

- `npm run check` e `npm test` verdes;
- review final `APROVADO`;
- teste manual `PASS`;
- branch limpa e commit final.

1. Atualiza a base e faz push:

```bash
cd ~/OpenBot/Shared/neo-kaizen/backend
git fetch origin --prune
git status --short
git push -u origin "<branch>"
```

2. Abre a PR usando a skill `pr`, apontando para a base declarada na issue:

```bash
gh pr create \
  --repo NEO-Kaizen/backend \
  --base "<base>" \
  --head "<branch>" \
  --title "<type>(<scope>): <english description>" \
  --body-file "<arquivo>"
```

A descrição em português deve incluir:

- resumo da mudança;
- `Issue principal: #<n>`;
- como validar;
- links para os comentários de review, re-review e teste manual;
- evidências;
- riscos e impacto;
- autorização de auto-merge abaixo.

3. Espera o CI:

```bash
gh pr checks <pr> --repo NEO-Kaizen/backend --watch --fail-fast
```

Se falhar, volte ao Implementador; não mergeie.

4. Auto-merge autorizado para as sub-issues: registre no corpo da PR

```text
Auto-merge autorizado pelo mantenedor em 2026-12-05 para o fluxo co-working:
npm run verify verde, CI verde e teste manual PASS.
```

E faça squash merge:

```bash
gh pr merge <pr> --repo NEO-Kaizen/backend --squash --delete-branch
```

5. Feche a issue com o link da PR:

```bash
gh issue close <n> --repo NEO-Kaizen/backend \
  --comment "Fechado após o merge da PR #<pr> em \`<base>\`."
```

6. Atualize o Project quando o item existir; se não existir, registre no comentário.

7. Escolha a próxima sub-issue:

```bash
gh issue list --repo NEO-Kaizen/backend --state open --label pronto-para-agente \
  --json number,title,assignees,labels
```

Filtre as sub-issues abertas da #244, descarte as bloqueadas (`blocked_by > 0`) e as já atribuídas a outra pessoa; pegue a primeira na ordem das sub-issues. Se não houver, abra a PR final da epic.

### 8. PR final da epic

Depois de fechar todas as sub-issues:

- confirme que `feat/244-rf21-chat` está atualizada;
- abra a PR de `feat/244-rf21-chat` para `homolog` usando a skill `pr`;
- a descrição lista as sub-issues e as PRs mergeadas;
- **não faça auto-merge da PR final**; ela fica para revisão humana, salvo pedido explícito.

## Template de handoff

```text
STATUS: DONE | BLOCKED | NEEDS_DECISION
ISSUE: #<n> — <título>
BASE: <base>
REPO: ~/OpenBot/Shared/neo-kaizen/backend
BRANCH: <branch>
SHA: <sha>
ESCOPO: <o que foi feito>
ARQUIVOS: <lista>
TESTES: <comandos + resultado>
EVIDÊNCIA: <links/trechos>
PENDÊNCIAS: <o que ficou>
PARE SE: <condição de parada>
```

O Orquestrador inclui no handoff o link do comentário de review/teste quando existir. O membro não começa um trabalho novo até o Orquestrador confirmar o gate.

## Condições de parada

Pare e peça decisão humana quando:

- a issue não tem `pronto-para-agente`;
- a issue está atribuída a outra pessoa;
- há bloqueio aberto no GitHub ou dependência semântica citada no corpo;
- a branch-base não existe ou a branch já existe;
- o checkout compartilhado está sujo;
- a issue não tem critérios de aceite ou seams de teste claros;
- é preciso usar dados reais, credenciais, produção, migration destrutiva ou ação financeira;
- o review ainda tem `[BLOCKER]`/`[QUESTION]` depois de duas rodadas;
- o teste manual falha depois de um ciclo de correção;
- o CI falha por motivo que não é do escopo;
- o merge é recusado por branch protection/conflito;
- uma decisão de produto ou arquitetura não está na spec.

## Comandos úteis

```bash
# Node 24
source ~/.nvm/nvm.sh && nvm use 24 >/dev/null

# Issue
gh issue view <n> --repo NEO-Kaizen/backend --comments
gh issue edit <n> --repo NEO-Kaizen/backend --add-assignee @me
gh issue comment <n> --repo NEO-Kaizen/backend --body-file <arquivo>
gh issue close <n> --repo NEO-Kaizen/backend --comment "..."

# Git
cd ~/OpenBot/Shared/neo-kaizen/backend
git fetch origin --prune
git switch --detach "origin/<base>"
git switch -c "<branch>"
git diff "origin/<base>...HEAD"
git commit -m "type(scope): description"
git push -u origin "<branch>"

# Validação
npm run check
npm run test:db:up
npm test
npm run test:db:down
npm run verify
```

## Comunicação no canal

- Use `channel_assign`, `channel_transfer` e `channel_result` para trabalho no canal; não use `send_message` para trabalho de canal.
- Ao delegar, escreva o brief completo: o membro não vê a conversa do Orquestrador.
- Ao terminar, devolva o handoff e encerre o turno.
- Atualizações curtas, em português, sem repetir o histórico.
- O estado durável está na issue, na branch e nos comentários; não dependa do histórico do canal para decisões.
