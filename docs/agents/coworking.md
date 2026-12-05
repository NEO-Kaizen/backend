# Fluxo co-working de issues no OpenBot

Este documento descreve o time de bots do OpenBot que opera o ciclo de uma
sub-issue do backend NEO Kaizen: selecionar, implementar, revisar, comentar,
corrigir, re-revisar, testar manualmente, mergear, fechar e chamar a próxima.

A skill executável é [`.opencode/skills/coworking/SKILL.md`](../../.opencode/skills/coworking/SKILL.md).
O teste manual está em [`.opencode/skills/manual-test/SKILL.md`](../../.opencode/skills/manual-test/SKILL.md).
O bootstrap do time está em [`openbot-bootstrap.md`](openbot-bootstrap.md).

## Time

| Bot           | Papel                                                                                                         | Modelo padrão                         |
| ------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Orquestrador  | Lead; seleciona a sub-issue, cria branch, delega, cobra gates, abre/mergeia PR, fecha issue e chama a próxima | DeepSeek V4.1 Flash 1017, effort high |
| Implementador | TDD, código, contrato/docs, testes, commit e correções de review                                              | DeepSeek V4.1 Flash 1017, effort high |
| Revisor       | `code-review` em dois eixos, comentários na issue, re-review e verificação de findings                        | DeepSeek V4.1 Flash 1017, effort high |
| QA Manual     | Stack descartável, checklist, evidências e veredito manual                                                    | DeepSeek V4.1 Flash 1017, effort high |

Canal: **Backend — Fluxo de Issues**, lead Orquestrador, memória isolada.

## Fila atual

Spec: issue **#244 (RF21)**, base `feat/244-rf21-chat`, PR final para `homolog`.

Sub-issues abertas, em ordem:

1. #247 — Gate de resposta
2. #248 — Ciclo da Mensagem
3. #249 — Anexos da Conversa
4. #250 — Referências #
5. #251 — Notificações e leitura
6. #252 — Tempo real com WebSocket
7. #253 — Acesso público e anônimo
8. #262 — Auditoria da Conversa

O Orquestrador sempre pega a próxima sub-issue desbloqueada na ordem acima. Se a
issue citar outra sub-issue aberta como pré-requisito sem que o GitHub registre a
dependência, ele para e pergunta. Exemplo: a #247 cita o catálogo de auditoria da
#262; se o catálogo ainda não existir no código, o fluxo pausa.

## Ambiente compartilhado

```text
~/OpenBot/Shared/neo-kaizen/backend     # clone do GitHub, base feat/244-rf21-chat
~/OpenBot/Shared/neo-kaizen-team/      # skills, COWORKING.md, BOOTSTRAP.md, team.json
```

O clone tem `.git` e `node_modules` próprios dentro de `~/OpenBot/Shared`, então
os agentes conseguem commitar, rodar testes e abrir PR sem tocar no checkout
pessoal em `Documentos/Desafios/...`.

### Preparar o clone

```bash
git clone git@github.com:NEO-Kaizen/backend.git ~/OpenBot/Shared/neo-kaizen/backend
cd ~/OpenBot/Shared/neo-kaizen/backend
git fetch origin --prune
git switch --detach origin/feat/244-rf21-chat
source ~/.nvm/nvm.sh
nvm use 24 >/dev/null
npm ci
```

Não crie `.env` nesse clone: o teste manual passa as variáveis explicitamente e
o `knexfile.js` carrega `.env` com `override: true`, o que apontaria para o banco
errado.

### Sincronizar as skills

As skills do time são uma cópia de `.opencode/skills/` do repositório. Sempre que
mudar uma skill no repo, sincronize:

```bash
rm -rf ~/OpenBot/Shared/neo-kaizen-team/skills
cp -R .opencode/skills ~/OpenBot/Shared/neo-kaizen-team/skills
```

Se quiser que os agentes também vejam as skills nativamente, copie para cada
workspace:

```bash
for id in <ids do team.json>; do
  mkdir -p ~/OpenBot/Agents/$id/.agents/skills
  cp -R .opencode/skills/* ~/OpenBot/Agents/$id/.agents/skills/
done
```

O fallback é sempre ler o `SKILL.md` pelo caminho absoluto no shared.

## Criar os bots

1. Copie as skills e o playbook para o shared.
2. Copie `docs/agents/openbot-bootstrap.md` para
   `~/OpenBot/Shared/neo-kaizen-team/BOOTSTRAP.md`.
3. Cole este prompt no chat de um bot existente com acesso full, por exemplo
   **Pesquisa Cupons**:

```text
Leia /home/renato/OpenBot/Shared/neo-kaizen-team/BOOTSTRAP.md e execute
exatamente os passos. Crie os quatro agentes e o canal, use o modelo DeepSeek
4.1 1017 (deepseek-v4.1-flash-1017), desligue Computer Use, peça aprovação para
desligar o co-author dos commits e grave o resultado em team.json. Não inicie
trabalho nas issues.
```

O bot criador:

- consulta `openbot.list_models` e usa o provider/id exatos;
- cria Orquestrador, Implementador, Revisor e QA Manual;
- cria o canal com os quatro membros e o Orquestrador como lead;
- marca o canal como isolado;
- desliga Computer Use;
- pede aprovação para desligar o co-author dos commits;
- grava `team.json`.

Se o prompt único falhar, use a versão em cinco passos do `BOOTSTRAP.md`. Não crie
agentes duplicados.

## Operar

1. Abra o canal **Backend — Fluxo de Issues**.
2. Poste `Issue #247`.
3. O Orquestrador valida a issue, cria a branch no clone compartilhado e delega.
4. Acompanhe os comentários na issue e a PR. O canal mostra os handoffs.
5. Intervenha quando o Orquestrador pedir: dependência semântica, decisão de
   produto, teste falhando, conflito, branch protection ou merge recusado.

O time não usa Local scripts. O acionamento é pela UI do OpenBot; a validação
técnica pode ser acompanhada pelo GitHub e pela leitura do `openbot.db`/`team.json`.

## Comentários na issue

- Revisão 1: `## Revisão de código — <sha>` com veredito, Padrões, Especificação
  e findings com tags.
- Revisão 2: `## Revisão de código — rodada 2 — <sha>` com a tabela finding →
  status → evidência.
- Teste manual: `## Teste manual — <sha>` com ambiente, checklist, falhas e
  veredito `PASS`/`FAIL`/`BLOCKED`.

Todos começam com o aviso de IA e usam marcadores ocultos para evitar duplicata.
Os templates completos estão na skill `coworking`.

## PR, auto-merge e fechamento

Cada sub-issue abre PR contra a base declarada na issue, normalmente
`feat/244-rf21-chat`. A PR só é mergeada quando:

- `npm run check` e `npm test` verdes;
- CI da PR verde;
- review final `APROVADO`;
- teste manual `PASS`.

**Exceção autorizada pelo mantenedor em 2026-12-05:** o Orquestrador pode fazer
squash merge sem aprovação de outra pessoa, desde que os quatro gates acima
estejam verdes. A autorização é registrada no corpo da PR. Fora do fluxo
co-working, continua valendo a regra da skill `pr` (aprovação por outra pessoa).

Depois do merge:

1. apague a branch;
2. feche a issue com o link da PR;
3. atualize o Project quando o item existir;
4. pegue a próxima sub-issue desbloqueada.

Quando todas as sub-issues estiverem fechadas, o Orquestrador abre a PR final de
`feat/244-rf21-chat` para `homolog`, lista as sub-issues e as PRs, e **para** para
revisão humana. A PR final da epic não usa auto-merge sem pedido explícito.

## Manutenção

- Mudou o fluxo? Atualize a skill `coworking` e sincronize o shared.
- Mudou o teste manual? Atualize a skill `manual-test` e sincronize.
- Mudou o modelo? Peça ao Orquestrador para rodar `openbot.update_agents` ou
  ajuste nos settings dos agentes.
- Mudou a spec/fila? Atualize a seção "Fila atual" e o `COWORKING.md` do shared.
- Quer recriar o time? Rode o bootstrap de novo; ele reutiliza agentes com o mesmo
  nome em vez de duplicar.

## Troubleshooting

| Sintoma                  | Ação                                                           |
| ------------------------ | -------------------------------------------------------------- |
| Modelo não encontrado    | O criador grava `MODEL-NOT-FOUND`; escolha o id e rode de novo |
| Bot não achou a skill    | Confira o caminho absoluto no shared e sincronize as skills    |
| Clone compartilhado sujo | Pare o fluxo e limpe/reset antes de continuar                  |
| `npm ci` falhou          | Use Node 24 e verifique rede/disco                             |
| Teste manual não sobe    | Confira Docker, porta 55432, ausência de `.env` e logs         |
| CI falhou na PR          | Volte ao Implementador; não mergeie                            |
| Merge recusado           | Branch protection/conflito: pare e peça decisão humana         |
| Comentário duplicado     | Use o marcador oculto e edite em vez de postar outro           |

## Segurança

- Sem dados reais, credenciais, tokens ou produção.
- Teste só no Postgres descartável e em portas locais.
- O time tem acesso full; o protocolo restringe cada papel, mas revise o que os
  bots fazem no canal e nos comentários.
- Não feche a issue nem mergeie fora dos gates.
