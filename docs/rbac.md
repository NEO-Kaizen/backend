# RBAC — permissões, custódia e atribuição

Este documento é o contrato do controle de acesso do backend. Ele define as permissões (`recurso:ação`), o que cada uma permite, como a custódia limita a linha, quem pode ser designado _Responsável_ e a matriz dos cinco perfis base. A criação e a edição de perfis — inclusive perfis customizados — estão em [`custom-roles.md`](./custom-roles.md).

**Regra de mudança:** toda alteração de chave, custódia, atribuibilidade ou matriz de perfil atualiza este documento, `custom-roles.md` quando aplicável e o `GLOSSARY.md` na mesma mudança.

## 1. O modelo

Quatro conceitos explicam toda decisão de acesso. Eles não se derivam uns dos outros.

| Conceito            | Pergunta que responde                       | Onde é resolvido                    |
| ------------------- | ------------------------------------------- | ----------------------------------- |
| **Permissão**       | O que o ator pode fazer?                    | Chave `recurso:ação`, no perfil     |
| **Custódia**        | Sobre qual linha a chave vale?              | Linha, a cada operação              |
| **Atribuibilidade** | O ator pode ser escolhido como Responsável? | Flag do perfil + chaves de trabalho |
| **Posse**           | O ator é o Solicitante desta solicitação?   | E-mail da conta ou e-mail declarado |

### 1.1 Permissão

A permissão é a chave `recurso:ação`, como `triage:write` ou `theme:manage`. O recurso é o nome do domínio em inglês, com `_` como separador interno; a ação é um dos verbos da § 2. A chave é contrato: o backend decide com ela, o frontend monta a interface com ela e o RBAC configurável semeia exatamente o mesmo catálogo. Uma chave nova exige código — um ponto de verificação no serviço e uma affordance no frontend. Nenhum perfil inventa uma capability.

### 1.2 Custódia

Toda chave é `global` ou `custodial`.

- **`global`** — a chave não depende da linha: abrir uma solicitação, relatório consolidado, lista de usuários, configuração do portal, perfil.
- **`custodial`** — a chave só vale sobre linhas alcançadas pelo ator. A linha é resolvida a cada operação, nunca no login.

A custódia não vai no token e não envelhece com ele. As fontes do vínculo com a linha são:

| Fonte                                                                 | Vale para                                                                                                                                 |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `requests.professional_id` via `details_professional.user_id`         | escrita da triagem: `triage:write`, `pending_item:*`, `prioritization:write`, as ações comuns abaixo e a Conversa durante a triagem       |
| `mappings.professional_id` do Mapeamento aberto mais recente          | escrita do mapeamento: `mapping:write`, as ações comuns abaixo e a Conversa durante o mapeamento                                          |
| `requests.mapping_professional_id`                                    | Responsável do mapeamento antes de existir qualquer linha de Mapeamento, inclusive para a Conversa                                        |
| `requests.requester_user_id`; sem vínculo, `requests.requester_email` | posse: `request:track`, `pending_item:respond` e `conversation:reply`, comparando com a conta (id; e-mail só nas linhas legadas/anônimas) |

A Conversa usa o Responsável da fase ativa: triagem durante a triagem; mapeamento durante o mapeamento. O Responsável do mapeamento corrente conta durante o mapeamento.

**Ações comuns** (`request:read`, `request:write`, `request:status_change`, `request:sla_pause`, `internal_note:*`, `audit:read`, `queue:*`) e a **leitura de cada etapa** (`triage:read`, `mapping:read`) valem para o Responsável da triagem **ou** do mapeamento corrente. A etapa do Status não depende de quem age: o alvo precisa ser ativo e ter `triageMode` ou `mappingMode` `free`; restrito ou fora do modo exige `request:status_override` global.

`triage:write` é exclusivo da triagem e `mapping:write` é exclusivo do mapeamento: a triagem não edita nem designa o mapeamento, e o mapeamento não registra triagem. A leitura de ambas as etapas é simétrica.

Snapshots de triagem e de mapeamento são histórico: eles registram o que aconteceu, não concedem acesso ao que acontece agora.

### 1.3 Os três vínculos

Uma chave `custodial` é concedida em um de três vínculos. O valor é o mesmo no documento, no banco e no `GET /auth/me`.

| Vínculo      | Valor no código | Vale sobre                                  | Quem usa nos perfis base                                                          |
| ------------ | --------------- | ------------------------------------------- | --------------------------------------------------------------------------------- |
| **Posse**    | `own`           | a solicitação em que o ator é o Solicitante | todos os perfis em `request:track`, `pending_item:respond` e `conversation:reply` |
| **Custódia** | `assigned`      | linhas em que o ator é o Responsável        | Analista nas chaves internas                                                      |
| **Todas**    | `all`           | qualquer linha, sem filtro                  | Visualizador nas internas de leitura; Administrador e Admin Root em todas         |

`own` não significa “dono da fila” nem “dono do sistema”: significa a solicitação em que o ator é o Solicitante. `assigned` é a custódia — o vínculo que o Responsável corrente tem com a linha. `all` dispensa o filtro de linha.

Abrir uma solicitação estabelece a posse: o autor passa a ser o Solicitante daquela linha. As chaves `request:track`, `pending_item:respond` e `conversation:reply` operam sobre esse vínculo em `own`. A posse autenticada vem de `requests.requester_user_id`; só nas linhas legadas ou anônimas sem vínculo a comparação cai para `requests.requester_email` normalizado. Autoria **não** concede `request:read`, `queue:read`, `triage:read` nem custódia interna: para ver a solicitação na visão interna, o autor precisa da chave interna e do vínculo `assigned`/`all`.

Só `request:track`, `pending_item:respond` e `conversation:reply` aceitam `own` — nenhuma outra chave custodial usa esse vínculo. As três têm **custódia fixa em `own`**: posse é o único vínculo que elas modelam. Não existe `request:track` em `assigned`/`all` — acompanhar a solicitação de outra pessoa é papel da visão interna (`request:read`), responder à pendência de outra pessoa é papel de `pending_item:review` e responder na Conversa de outra pessoa é papel de `conversation:write`.

`assigned` só é coerente em um perfil que possa receber atribuições: toda composição com pelo menos uma chave em `assigned` exige `is_assignable_triage` ou `is_assignable_mapping`. Sem a flag, a escrita é recusada com `400 profile_assigned_scope_without_assignability` — a guarda vale em criação, edição e duplicação, sem exceção de legado.

Chave `global` não tem vínculo de linha: no código e na API, o valor é `global`.

### 1.4 Atribuibilidade

A atribuibilidade é a propriedade do perfil cujos usuários podem ser escolhidos como _Responsável_. Ela exige duas coisas: a flag explícita do perfil (`is_assignable_triage` ou `is_assignable_mapping`) e o predicado de chaves de trabalho.

| Flag                    | Predicado                                         |
| ----------------------- | ------------------------------------------------- |
| `is_assignable_triage`  | `request:read` + `triage:read` + `triage:write`   |
| `is_assignable_mapping` | `request:read` + `mapping:read` + `mapping:write` |

Ter as chaves não basta: a flag é uma decisão de produto. O Administrador e o Admin Root têm todas as chaves, mas as flags ficam desligadas — eles não entram no pool por acidente.

Atribuibilidade não é `request:assign`: atribuir é escolher o Responsável; ser atribuível é poder ser escolhido.

### 1.5 O que não se confunde

| Termo                | Pergunta que responde                   | Exemplo                                                            |
| -------------------- | --------------------------------------- | ------------------------------------------------------------------ |
| **`request:assign`** | quem pode escolher o Responsável        | Administrador e Admin Root escolhem qualquer Responsável           |
| **Atribuibilidade**  | quem pode ser escolhido                 | perfil com `is_assignable_triage` e as chaves de triagem           |
| **Custódia**         | sobre qual linha a chave custodial vale | `details_professional.user_id` ligado a `requests.professional_id` |
| **Posse**            | quem abriu a solicitação                | o autor acompanha a própria solicitação em `own`                   |

### 1.6 Solicitante público × Solicitante autenticado

O termo _Solicitante_ cobre dois casos que não são o mesmo ator:

|                | Público                                                                    | Autenticado                                                                                                 |
| -------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Quem é         | pessoa sem conta                                                           | conta com sessão; qualquer perfil                                                                           |
| Perfil         | não existe                                                                 | perfil vigente; o perfil `Solicitante` tem as quatro chaves de autoatendimento                              |
| Identidade     | e-mail declarado (`X-Requester-Identity` ou query) + protocolo             | e-mail da conta, vindo da sessão, + protocolo                                                               |
| Autorização    | porta pública, sem chave                                                   | `request:create`, `request:track` em `own`, `pending_item:respond` em `own` e `conversation:reply` em `own` |
| Abertura       | `POST /requests` sem chave                                                 | `POST /requests` com `request:create`                                                                       |
| Acompanhamento | `GET /requests?email=`, `/:protocol`, `/tracking`, `/duplicates` sem chave | as mesmas rotas com `request:track` em `own`                                                                |
| Pendências     | leitura e resposta sem chave                                               | `pending_item:respond` em `own`                                                                             |
| Conversa       | leitura e resposta sem chave, quando a resposta está liberada              | `request:track` em `own` para ler; `conversation:reply` em `own` para enviar                                |
| Visão interna  | nenhuma                                                                    | só com a chave interna e a custódia                                                                         |

A porta pública existe apenas porque não há ator: sem sessão, não há perfil nem chave para avaliar, e ela só opera no modo `PUBLIC`. Com sessão, qualquer perfil é um Solicitante **por chaves** — o Administrador que abre uma solicitação vê a própria solicitação exatamente como o perfil Solicitante, não como a porta pública. A sessão decide qual porta o ator usa; o modo de acesso decide se a porta pública é permitida.

O perfil `Solicitante` não é um caso fora do RBAC: ele é a composição de `request:create`, `request:track`, `pending_item:respond` e `conversation:reply`, sem nenhuma chave interna.

### 1.7 Dependências de chave

As dependências abaixo são validadas no servidor. Uma composição que viole qualquer uma delas é recusada, e o editor de perfis bloqueia o grant correspondente.

| Chave que exige           | Dependência               | Por quê                                                                                |
| ------------------------- | ------------------------- | -------------------------------------------------------------------------------------- |
| `*:manage`                | `*:read` da mesma família | quem altera precisa ler o que altera                                                   |
| `request:create`          | `request:track`           | abrir sem poder acompanhar o que abriu não é uma capability completa                   |
| `request:assign`          | `assignee_directory:read` | quem escolhe o Responsável precisa ler o diretório de quem pode ser escolhido          |
| `request:write`           | `request:read`            | editar o conteúdo interno sem poder ler a solicitação não é uma capability válida      |
| `request:status_override` | `request:status_change`   | o override libera o alvo protegido; a decisão sobre qual solicitação continua na outra |
| `request:sla_pause`       | `request:read`            | pausar o SLA de uma linha exige lê-la antes                                            |
| `pending_item:respond`    | `request:track`           | a pendência vive dentro de uma solicitação; responder sem acompanhar é agir às cegas   |
| `conversation:reply`      | `request:track`           | a Conversa vive dentro de uma solicitação; responder sem acompanhar é agir às cegas    |
| `user:manage`             | `profile:read`            | gerir contas exige ler os perfis que podem ser atribuídos                              |

`request:track` sozinho é um Solicitante somente-leitura, que vê a própria solicitação mas não responde pendências nem Conversa. A chave `request:write` também precisa de `request:read`; suas Custódias podem ter alcances diferentes, e a resposta da mutação não revela conteúdo fora da Custódia de leitura.

## 2. Os treze verbos

Toda chave termina em um destes verbos. O verbo é parte do contrato: `export` não é `read`, `track` não é `read`, e `status_override` não é `status_change`.

| Verbo             | Significado                                                     | Exemplos                                   |
| ----------------- | --------------------------------------------------------------- | ------------------------------------------ |
| `read`            | ler a linha ou a visão administrativa                           | `request:read`, `queue:read`, `theme:read` |
| `write`           | criar ou editar o conteúdo                                      | `request:write`, `triage:write`            |
| `create`          | abrir uma solicitação                                           | `request:create`                           |
| `track`           | acompanhar as próprias solicitações                             | `request:track`                            |
| `assign`          | escolher ou trocar o Responsável                                | `request:assign`                           |
| `status_change`   | mudar o status dentro do fluxo permitido                        | `request:status_change`                    |
| `status_override` | mudar para alvo restrito ou fora do modo da etapa               | `request:status_override`                  |
| `export`          | extrair a fila em arquivo                                       | `queue:export`                             |
| `review`          | validar um lote de pendências                                   | `pending_item:review`                      |
| `respond`         | responder às pendências da própria solicitação                  | `pending_item:respond`                     |
| `sla_pause`       | pausar e retomar o SLA da solicitação                           | `request:sla_pause`                        |
| `reply`           | responder na Conversa da própria solicitação                    | `conversation:reply`                       |
| `manage`          | criar, editar, ativar ou desativar uma entidade ou configuração | `user:manage`, `profile:manage`            |

## 3. Catálogo das 44 chaves

A coluna **Custódia** diz se a chave depende da linha. A coluna **O que permite** descreve a capability, não o perfil: quem recebe a chave é decisão da matriz da § 4.

### 3.1 Solicitação

| Chave                     | Recurso | Ação            | Custódia    | O que permite                                                                                                                                                                     |
| ------------------------- | ------- | --------------- | ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `request:create`          | request | create          | `global`    | Abrir uma solicitação; o autor passa a ser o Solicitante dela e a posse nasce com a linha                                                                                         |
| `request:track`           | request | track           | `custodial` | Acompanhar as próprias solicitações na projeção do Solicitante — nunca a visão interna; custódia fixa em `own`                                                                    |
| `request:read`            | request | read            | `custodial` | Ler a solicitação na visão interna                                                                                                                                                |
| `request:write`           | request | write           | `custodial` | Editar o conteúdo interno da solicitação; exige também `request:read`                                                                                                             |
| `request:assign`          | request | assign          | `custodial` | Atribuir e reatribuir o Responsável                                                                                                                                               |
| `request:status_change`   | request | status_change   | `custodial` | Mudar o status para um alvo permitido pelo fluxo                                                                                                                                  |
| `request:status_override` | request | status_override | `global`    | Mudar o status para alvo restrito ou fora do modo da etapa; também libera a Triagem em Status restrito quando há `triage:write` + Custódia, sem tornar o alvo da Triagem elegível |
| `request:sla_pause`       | request | sla_pause       | `custodial` | Pausar e retomar o SLA da solicitação; exige também `request:read`                                                                                                                |

### 3.2 Fila e relatórios

| Chave          | Recurso | Ação   | Custódia    | O que permite                              |
| -------------- | ------- | ------ | ----------- | ------------------------------------------ |
| `queue:read`   | queue   | read   | `custodial` | Ler a fila e as métricas dela              |
| `queue:export` | queue   | export | `custodial` | Exportar a fila em CSV                     |
| `reports:read` | reports | read   | `global`    | Ler o dashboard e as métricas consolidadas |

### 3.3 Triagem, mapeamento e priorização

| Chave                  | Recurso        | Ação  | Custódia    | O que permite                                                   |
| ---------------------- | -------------- | ----- | ----------- | --------------------------------------------------------------- |
| `triage:read`          | triage         | read  | `custodial` | Ler a triagem                                                   |
| `triage:write`         | triage         | write | `custodial` | Registrar a triagem                                             |
| `mapping:read`         | mapping        | read  | `custodial` | Ler o mapeamento                                                |
| `mapping:write`        | mapping        | write | `custodial` | Registrar e concluir o mapeamento                               |
| `prioritization:write` | prioritization | write | `custodial` | Registrar a avaliação e ler os critérios necessários ao cálculo |

### 3.4 Colaboração

| Chave                  | Recurso       | Ação    | Custódia    | O que permite                                                                                                                |
| ---------------------- | ------------- | ------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pending_item:read`    | pending_item  | read    | `custodial` | Ler as pendências da solicitação                                                                                             |
| `pending_item:write`   | pending_item  | write   | `custodial` | Abrir um lote de pendências                                                                                                  |
| `pending_item:review`  | pending_item  | review  | `custodial` | Revisar e validar os itens de um lote                                                                                        |
| `pending_item:respond` | pending_item  | respond | `custodial` | Ler e responder às pendências da própria solicitação; inclui anexar arquivos; custódia fixa em `own` e exige `request:track` |
| `internal_note:read`   | internal_note | read    | `custodial` | Ler as notas internas e a linha do tempo                                                                                     |
| `internal_note:write`  | internal_note | write   | `custodial` | Escrever notas internas                                                                                                      |

### 3.5 Auditoria

| Chave        | Recurso | Ação | Custódia    | O que permite                                                                      |
| ------------ | ------- | ---- | ----------- | ---------------------------------------------------------------------------------- |
| `audit:read` | audit   | read | `custodial` | Ler a trilha de auditoria, inclusive o Conteúdo original da Conversa e seus anexos |

### 3.6 Diretório, contas e perfis

| Chave                     | Recurso            | Ação   | Custódia | O que permite                                                                           |
| ------------------------- | ------------------ | ------ | -------- | --------------------------------------------------------------------------------------- |
| `assignee_directory:read` | assignee_directory | read   | `global` | Ler a lista de usuários ativos que podem receber solicitações                           |
| `user:read`               | user               | read   | `global` | Ler as contas de usuário                                                                |
| `user:manage`             | user               | manage | `global` | Criar, editar, ativar e redefinir a senha de contas, dentro da matriz de contas (§ 4.2) |
| `profile:read`            | profile            | read   | `global` | Ler os perfis e as chaves de cada um                                                    |
| `profile:manage`          | profile            | manage | `global` | Criar, editar, duplicar e desativar perfis e atribuir chaves                            |

### 3.7 Portal

| Chave                          | Recurso               | Ação   | Custódia | O que permite                                                                 |
| ------------------------------ | --------------------- | ------ | -------- | ----------------------------------------------------------------------------- |
| `theme:read`                   | theme                 | read   | `global` | Ler o tema e os assets (logo, avatar, login, favicon) na visão administrativa |
| `theme:manage`                 | theme                 | manage | `global` | Alterar o tema e os assets                                                    |
| `category:read`                | category              | read   | `global` | Ler as categorias na visão administrativa                                     |
| `category:manage`              | category              | manage | `global` | Criar, editar, ordenar e ativar categorias                                    |
| `status:read`                  | status                | read   | `global` | Ler os status do ciclo na visão administrativa                                |
| `status:manage`                | status                | manage | `global` | Criar, editar, ordenar e ativar status                                        |
| `portal_setting:read`          | portal_setting        | read   | `global` | Ler o modo de acesso, a identidade e a máscara do protocolo                   |
| `portal_setting:manage`        | portal_setting        | manage | `global` | Alterar o modo de acesso, a identidade e a máscara                            |
| `prioritization_config:read`   | prioritization_config | read   | `global` | Ler os critérios e os pesos da priorização                                    |
| `prioritization_config:manage` | prioritization_config | manage | `global` | Alterar os critérios e os pesos                                               |

### 3.8 Conversa

| Chave                | Recurso      | Ação  | Custódia    | O que permite                                                                                                 |
| -------------------- | ------------ | ----- | ----------- | ------------------------------------------------------------------------------------------------------------- |
| `conversation:read`  | conversation | read  | `custodial` | Ler a Conversa e baixar anexos; custódia do Responsável da fase ativa                                         |
| `conversation:write` | conversation | write | `custodial` | Enviar, liberar/bloquear a resposta e moderar Mensagens; custódia do Responsável da fase ativa                |
| `conversation:reply` | conversation | reply | `custodial` | Responder na própria Conversa quando a resposta está liberada; custódia fixa em `own` e exige `request:track` |

### 3.9 Política de SLA

| Chave               | Recurso    | Ação   | Custódia | O que permite                                                                            |
| ------------------- | ---------- | ------ | -------- | ---------------------------------------------------------------------------------------- |
| `sla_policy:read`   | sla_policy | read   | `global` | Ler a versão vigente e o histórico de versões da Política de SLA                         |
| `sla_policy:manage` | sla_policy | manage | `global` | Criar versão, ativar, alterar o Calendário oficial e os feriados e gerenciar os Gatilhos |

### 3.10 Conectores (RF31)

| Chave              | Recurso   | Ação   | Custódia | O que permite                                                                           |
| ------------------ | --------- | ------ | -------- | --------------------------------------------------------------------------------------- |
| `connector:manage` | connector | manage | `global` | Configurar, testar, ativar/desativar, ver pendências e reprocessar o Conector de e-mail |

**Totais:** 44 chaves em treze verbos. **23 `custodial`** e **21 `global`**. As chaves `form:read` e `form:manage` existiram até a Rodada 01 e foram removidas por não terem rota nem consumidor.

> O catálogo em código (`src/shared/catalog/permissionCatalog.ts`) tem as mesmas 44 chaves deste contrato, incluindo `request:sla_pause` (RF14), as três `conversation:*` (RF21), as duas `sla_policy:*` (RF10) e `connector:manage` (RF31), já integradas no `homolog`.

Detalhes que costumam gerar bug:

- `request:create` é `global` porque a linha ainda não existe; a posse nasce com ela.
- `request:track` é a projeção do Solicitante; `request:read` é a visão interna. Uma não substitui a outra. `request:track` devolve status, reunião e pendências, nunca triagem, prioridade ou notas internas.
- `request:status_override` é `global` porque libera o **alvo protegido** de `PATCH /status`; não substitui `request:status_change` nem sua Custódia. Na Triagem, também libera o Status atual restrito, mas não substitui `triage:write` + Custódia nem permite um Status de saída restrito.
- `prioritization:write` é `custodial` para a avaliação, mas inclui a leitura global dos critérios necessários ao cálculo. Quem só lê a configuração usa `prioritization_config:read`; não reutilize `prioritization:write` para isso.
- `request:track`, `pending_item:respond` e `conversation:reply` têm custódia fixa em `own` (dependências na § 1.7). Responder à pendência de outra pessoa é `pending_item:review`; responder na Conversa de outra pessoa é `conversation:write`; acompanhar a solicitação de outra pessoa é `request:read`. `pending_item:respond` inclui a leitura das próprias pendências, como `prioritization:write` inclui os critérios; não crie uma chave separada de leitura para o Solicitante.
- `assignee_directory:read` não é `user:read`: é o diretório de quem pode receber solicitações — extensão de profissional, flag, predicado e conta ativa —, não a lista de usuários.
- `queue:read` e `queue:export` são a própria Fila do ator: `assigned` inclui o Responsável da solicitação ou do Mapeamento corrente; `all` dispensa o filtro.
- RF01 reutiliza a custódia de `queue:read` (`all` ou `assigned`) para indicadores e filtros de monitoramento, sem gate por nome textual de Perfil. Analistas permanecem restritos pela custódia; gestores, administradores e visualizadores recebem conforme suas concessões efetivas. A publicação de SLA também exige a custódia reconhecida por PUB. Para vínculo apenas de mapeamento sem autorização em PUB, o atraso fica indeterminado.
- `audit:read` tem uma porta por domínio: `request:read` lê a solicitação; `triage:read`, `mapping:read`, `pending_item:read`, `internal_note:read` e `audit:read` leem as suas; `audit:read` também lê a Auditoria da Conversa, com o Conteúdo original e os anexos.
- A Auditoria da Conversa usa `audit:read`; não existe chave `conversation:audit`, e os totais continuam 44 chaves em treze verbos.
- `theme` cobre tema e assets. `portal_setting` cobre modo de acesso e identidade (nome da plataforma e máscara do protocolo).
- `conversation:read` lê e baixa anexos, mas não envia; `conversation:write` inclui envio, liberação/bloqueio e moderação. Edição/exclusão do autor é regra da Mensagem, não uma chave.
- `conversation:reply` é a porta do Solicitante; a liberação da resposta é um gate separado da chave. Ter a chave não permite enviar enquanto a resposta está bloqueada.
- A Conversa é auditada; `audit:read` lê o Conteúdo original de Mensagens editadas/removidas e seus anexos, com custódia. O Solicitante não lê a Auditoria; leitura e entrega não são auditadas.

## 4. Perfis base

Os cinco perfis base são semeados com a matriz de referência; exclusão física não existe para nenhum perfil; a desativação segue a regra comum (bloqueada quando há usuários vinculados). O perfil Admin Root é identificado pela marca `is_root`, nunca pelo nome; existe no máximo uma conta com ele, e é o único com proteções próprias. `profile:manage` pode alterar a composição dentro das guardas de [`custom-roles.md`](./custom-roles.md).

```text
Admin Root
   └── Administrador
         └── Visualizador
               └── Analista
Solicitante  (perfil autenticado; ator externo, fora da hierarquia)
```

A hierarquia define **o que cada perfil enxerga**, não herança de permissão: o Visualizador enxerga mais que o Analista e escreve menos. Permissão não se herda por posição.

O perfil de leitura chama-se **Visualizador** — antes, _Gestor_. A renomeação é uma migration no banco, os seeds fazem lookup pelo nome atual e as trilhas de auditoria antigas preservam o nome da época.

Todos os perfis base recebem as quatro chaves de autoatendimento (`request:create`, `request:track`, `pending_item:respond` e `conversation:reply`). A tabela abaixo destaca o que distingue cada perfil nas áreas internas.

| Perfil            | Pode                                                                                                                                                                                                | Não pode                                                                                                                                                                           |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Solicitante**   | Abrir solicitações, acompanhar as próprias, responder às próprias pendências e à própria Conversa (as quatro chaves de autoatendimento)                                                             | Acessar as áreas internas; possuir qualquer chave interna                                                                                                                          |
| **Analista**      | Triar, mapear, priorizar, colaborar, ler as solicitações sob sua custódia e responder na Conversa; receber designação                                                                               | Ler solicitações fora da custódia; exportar a fila; ler relatórios; gerenciar contas/perfis                                                                                        |
| **Visualizador**  | Ler as áreas internas de qualquer solicitação, inclusive a Conversa; escrever nota interna                                                                                                          | Alterar solicitação, status ou responsável; ler os critérios de priorização; configurar o portal                                                                                   |
| **Administrador** | Gerenciar contas de perfis estritamente abaixo do seu — Solicitante, Analista, Visualizador e customs, inclusive os que têm `user:manage`; conteúdo, configuração, perfis e intervenção na Conversa | Gerenciar contas de perfis de autoridade igual ou maior; criar ou promover Admin Root                                                                                              |
| **Admin Root**    | Todas as permissões; gerenciar qualquer conta, inclusive de autoridade igual; editar o perfil Admin Root                                                                                            | Gerenciar contas com o perfil Admin Root (fora de rota, e única); alterar a designação de perfil da própria conta, o próprio status ou a própria senha pelas rotas administrativas |

### 4.1 A matriz

Legenda: `—` = o perfil não tem a chave; `global` = chave global; `own` = posse; `assigned` = chave custodial sob custódia; `all` = chave custodial sobre qualquer linha. A coluna **Solicitante** é o perfil autenticado; no modo público não há perfil nem coluna.

| #   | Chave                          | Solicitante | Analista | Visualizador | Administrador | Admin Root |
| --- | ------------------------------ | ----------- | -------- | ------------ | ------------- | ---------- |
| 1   | `request:create`               | global      | global   | global       | global        | global     |
| 2   | `request:track`                | own         | own      | own          | own           | own        |
| 3   | `request:read`                 | —           | assigned | all          | all           | all        |
| 4   | `request:write`                | —           | assigned | —            | all           | all        |
| 5   | `request:assign`               | —           | —        | —            | all           | all        |
| 6   | `request:status_change`        | —           | assigned | —            | all           | all        |
| 7   | `request:status_override`      | —           | —        | —            | global        | global     |
| 8   | `queue:read`                   | —           | assigned | all          | all           | all        |
| 9   | `queue:export`                 | —           | —        | all          | all           | all        |
| 10  | `reports:read`                 | —           | —        | global       | global        | global     |
| 11  | `triage:read`                  | —           | assigned | all          | all           | all        |
| 12  | `triage:write`                 | —           | assigned | —            | all           | all        |
| 13  | `mapping:read`                 | —           | assigned | all          | all           | all        |
| 14  | `mapping:write`                | —           | assigned | —            | all           | all        |
| 15  | `prioritization:write`         | —           | assigned | —            | all           | all        |
| 16  | `pending_item:read`            | —           | assigned | all          | all           | all        |
| 17  | `pending_item:write`           | —           | assigned | —            | all           | all        |
| 18  | `pending_item:review`          | —           | assigned | —            | all           | all        |
| 19  | `pending_item:respond`         | own         | own      | own          | own           | own        |
| 20  | `internal_note:read`           | —           | assigned | all          | all           | all        |
| 21  | `internal_note:write`          | —           | assigned | all          | all           | all        |
| 22  | `audit:read`                   | —           | —        | all          | all           | all        |
| 23  | `assignee_directory:read`      | —           | global   | global       | global        | global     |
| 24  | `user:read`                    | —           | —        | —            | global        | global     |
| 25  | `user:manage`                  | —           | —        | —            | global        | global     |
| 26  | `profile:read`                 | —           | —        | —            | global        | global     |
| 27  | `profile:manage`               | —           | —        | —            | global        | global     |
| 28  | `theme:read`                   | —           | —        | —            | global        | global     |
| 29  | `theme:manage`                 | —           | —        | —            | global        | global     |
| 30  | `category:read`                | —           | —        | —            | global        | global     |
| 31  | `category:manage`              | —           | —        | —            | global        | global     |
| 32  | `status:read`                  | —           | —        | —            | global        | global     |
| 33  | `status:manage`                | —           | —        | —            | global        | global     |
| 34  | `portal_setting:read`          | —           | —        | —            | global        | global     |
| 35  | `portal_setting:manage`        | —           | —        | —            | global        | global     |
| 36  | `prioritization_config:read`   | —           | —        | —            | global        | global     |
| 37  | `prioritization_config:manage` | —           | —        | —            | global        | global     |
| 38  | `conversation:read`            | —           | assigned | all          | all           | all        |
| 39  | `conversation:write`           | —           | assigned | —            | all           | all        |
| 40  | `conversation:reply`           | own         | own      | own          | own           | own        |
| 41  | `request:sla_pause`            | —           | assigned | —            | all           | all        |
| 42  | `sla_policy:read`              | —           | —        | global       | global        | global     |
| 43  | `sla_policy:manage`            | —           | —        | —            | global        | global     |
| 44  | `connector:manage`             | —           | —        | —            | global        | global     |

**Contagem por perfil**

| Perfil        | Chaves | `custodial` | `global` |
| ------------- | ------ | ----------- | -------- |
| Solicitante   | 4      | 3           | 1        |
| Analista      | 22     | 20          | 2        |
| Visualizador  | 17     | 13          | 4        |
| Administrador | 44     | 23          | 21       |
| Admin Root    | 44     | 23          | 21       |

Todo perfil base recebe `request:track`, `pending_item:respond` e `conversation:reply` em `own`: qualquer usuário autenticado é também um Solicitante. `own` é posse; `assigned` é custódia; autoria nunca vira custódia interna.

### 4.2 Admin Root

O Admin Root é o teto da gestão de contas, identificado pela marca `is_root`, nunca pelo nome. Ele tem as mesmas chaves do Administrador; a diferença não está no conjunto de chaves, e sim nas guardas de conta e de perfil:

- a conta é única: o seed cria apenas se não existir Admin Root, nunca sobrescreve, e nenhuma rota cria, promove, desativa, troca de perfil ou redefine a conta;
- gerencia qualquer conta, inclusive de autoridade igual; contas com o perfil Admin Root ficam fora de rota — e não existe uma segunda;
- é o único que edita o perfil Admin Root, que não perde `profile:manage` nem é desativado;
- não é atribuível: as flags `is_assignable_*` ficam desligadas.

**Matriz de contas, por autoridade:** quem tem `user:manage` gerencia contas de perfis **estritamente abaixo** do seu — todo par chave+vínculo do alvo está contido no conjunto do ator, e os conjuntos são diferentes. A contenção respeita a custódia: `all` contém `assigned`; `assigned` não contém `all`; `own` só igual a `own`. As flags `is_assignable_*` não entram na comparação. Um Administrador não gerencia outro Administrador (igual), mas gerencia um custom com `user:manage` que esteja abaixo. O Admin Root é a exceção: gerencia qualquer conta, inclusive de autoridade igual, exceto contas com o perfil Admin Root. Ninguém gerencia a própria conta pelas rotas administrativas.

Conceder `profile:manage` não é exclusividade do Admin Root: segue a regra comum de escalação — quem a tem pode concedê-la, porque o ator já a possui. As chaves e os vínculos propagam para baixo e nunca excedem o conjunto do concedente. Um Administrador, que tem todas as chaves, pode compor um perfil com todas elas — decisão consciente do modelo, não acidente.

## 5. Como a custódia é resolvida

| Chave                                                            | Fonte do vínculo                                                                                                                                             |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `request:read`, `request:write`, `request:status_change`         | Responsável da triagem **ou** do mapeamento corrente                                                                                                         |
| `request:assign`                                                 | Responsável da triagem **ou** do mapeamento corrente (na matriz base, só Administrador/Admin Root têm a chave)                                               |
| `triage:read`                                                    | Responsável da triagem **ou** do mapeamento corrente                                                                                                         |
| `triage:write`                                                   | Responsável da triagem                                                                                                                                       |
| `mapping:read`                                                   | Responsável da triagem **ou** do mapeamento corrente                                                                                                         |
| `mapping:write`                                                  | Responsável do mapeamento corrente                                                                                                                           |
| `prioritization:write`                                           | Responsável da triagem — **comportamento anterior ao RBAC; confirmação pendente com Produto**                                                                |
| `pending_item:read`, `pending_item:write`, `pending_item:review` | Responsável da triagem — **comportamento anterior ao RBAC; confirmação pendente com Produto**                                                                |
| `conversation:read`, `conversation:write`                        | Responsável da fase ativa: triagem **ou** do mapeamento corrente                                                                                             |
| `internal_note:read`, `internal_note:write`                      | Responsável da triagem **ou** do mapeamento corrente                                                                                                         |
| `audit:read`                                                     | Responsável da triagem **ou** do mapeamento corrente, com uma porta por domínio; na listagem da Conversa em `assigned`, vale a fase ativa (ver regra abaixo) |
| `queue:read`, `queue:export`                                     | Responsável da solicitação **ou** do Mapeamento aberto mais recente; antes da primeira linha, `requests.mapping_professional_id`; `all` dispensa filtro      |
| `request:track`, `pending_item:respond`, `conversation:reply`    | posse: `requests.requester_user_id`; sem vínculo, `requests.requester_email` = e-mail da conta do ator (custódia fixa em `own`)                              |
| chaves `global`                                                  | nenhuma verificação de linha                                                                                                                                 |

Regras de aplicação:

- A custódia é lida na operação, não no login. O estado de autenticação vem do banco com cache em processo de 15s, invalidado por toda escrita de conta/Perfil; desativação, troca de perfil e troca de Responsável valem imediatamente na mesma instância. A custódia da linha continua sendo relida a cada operação.
- A rota tem o gate grosso: sessão válida e a chave. O serviço do domínio aplica a custódia, em um lugar só por domínio.
- `all` dispensa o filtro de linha. `assigned` compara o Responsável corrente com o ator. `own` compara a conta do Solicitante (`requests.requester_user_id`; sem vínculo, `requests.requester_email` normalizado) com a conta do ator.
- A Conversa usa o Responsável da fase ativa. O Responsável do mapeamento corrente amplia `conversation:read`/`conversation:write` durante o mapeamento, mas não amplia a custódia de notas.
- Para os eventos da Conversa, a **listagem** administrativa em `assigned` usa a fase ativa (`mapping_assignee_user_id ?? responsible_user_id`): o designado do mapeamento corrente ou, sem ele, o Responsável da triagem. O **detalhe** (`GET /audit-history/:id`) e o **download do anexo** mantêm a regra de `audit:read` acima — triagem **ou** mapeamento corrente. A diferença é intencional: a listagem acompanha quem controla a Conversa agora; a prova do evento continua acessível aos dois vínculos.
- A escrita alinha com o vínculo: `triage:write`, `pending_item:*` e `prioritization:write` são exclusivos da triagem; `mapping:write` é exclusivo do mapeamento corrente. A leitura de cada etapa (`triage:read` e `mapping:read`) vale para o Responsável da triagem **ou** do mapeamento corrente; as ações comuns valem para os dois.
- Designar o mapeamento zera `requests.professional_id` por exclusividade. Por isso as ações comuns — `request:read`, `request:write`, `request:status_change`, `internal_note:*`, `audit:read` e `queue:*` — somam os dois vínculos. A designação de qualquer etapa exige `request:assign` com custódia da linha (na matriz base, só Administrador/Admin Root); `mapping:write` não designa.
- `pending_item:*` e `prioritization:write` seguem o comportamento anterior ao RBAC (só triagem). **Não são decisão fechada:** precisam de confirmação do Produto antes de qualquer ampliação.
- Quem lê a visão interna sem `internal_note:read` recebe `internalObservations: null`; sem `pending_item:read`, os blocos de Pendência saem zerados.
- A etapa do Status não depende do vínculo: o alvo precisa ser ativo e ter `triageMode` ou `mappingMode` `free`; restrito ou fora do modo exige `request:status_override` global.
- Sem sessão, não há ator: a porta pública do modo `PUBLIC` é a única que não avalia chaves. Ela usa o e-mail declarado e o protocolo.
- Snapshots de triagem e de mapeamento não concedem acesso. A linha aberta mais recente do Mapeamento é a fonte vigente; sem linha aberta — inclusive depois da conclusão — vale a designação vigente em `requests.mapping_professional_id`. O snapshot do executor (`mappings.professional_id`) não autoriza sozinho.
- A busca agregada por notas (`GET /queue?search`) usa a custódia de `internal_note:read`: casa nota de solicitação cujo Responsável da triagem **ou** do mapeamento corrente é o ator. Quem não tem a chave não casa nota alguma.
- Solicitação órfã não é visível ao Analista custodial; ela é atribuída por quem tem `request:assign` em `all`.

## 6. Atribuir e ser atribuível

`request:assign` é a permissão de escolher ou trocar o Responsável — de triagem ou de mapeamento. Ela é `custodial`: no perfil base, só Administrador e Admin Root a têm (`all`). O Analista não atribui — a matriz não concede `request:assign` a ele; perfis customizados podem recebê-la explicitamente.

A atribuibilidade é independente:

- **Quem pode atribuir** — `request:assign`.
- **Quem pode ser escolhido** — a flag `is_assignable_triage` ou `is_assignable_mapping` **e** o predicado de chaves de trabalho da § 1.4.
- **Sobre qual solicitação** — a custódia da linha.

Regras de validação do alvo:

- perfil sem a chave de escrita da etapa não pode ser escolhido: a resposta é `400`, não `403` — o ator tem `request:assign`; o alvo é que é inválido;
- usuário inativo ou perfil inativo não é alvo;
- a flag sozinha não basta: o predicado de chaves é revalidado no servidor;
- reatribuir usa a mesma chave e as mesmas validações;
- o criador da solicitação não pode ser o Responsável dela: a recusa é `400 assignee_is_requester` na triagem, no mapeamento (inclusive a designação pelo `PUT /queue/requests/:protocol/mapping`) e na rota legada. O diretório com `?protocol=` já omite o criador; remover o Responsável (`null`) continua permitido, e solicitações anônimas ou legadas sem `requester_user_id` não são afetadas;
- o Administrador e o Admin Root têm as chaves, mas não são atribuíveis.

Nos perfis base, só o Analista tem as duas flags ligadas.

### 6.1 Extensão de profissional

A extensão de profissional (`details_professional`, 1:1 com a conta) é a âncora persistida da designação de _Responsável_. Sua provisão depende do Perfil ativo ter uma flag de Atribuibilidade, não do predicado de chaves de trabalho nem do nome:

- nasce na mesma transação da criação de usuário cujo Perfil ativo tem `is_assignable_triage` ou `is_assignable_mapping`;
- backfill transacional ao ligar a flag num perfil que já tem usuários ativos;
- backfill transacional ao mover uma conta, via `user:manage`, para um Perfil ativo com a flag;
- mover a conta para um Perfil sem flag remove a extensão, e a remoção é bloqueada enquanto houver designação aberta;
- o diretório de atribuíveis (`assignee_directory:read`) e a designação exigem extensão ativa, conta e Perfil ativos e a Atribuibilidade completa (flag + predicado de chaves).

## 7. Mapa rota → chave

O contrato de rotas é a especificação OpenAPI em `src/docs/`; a tabela abaixo
resume o mapeamento de capabilities. O que vale é a chave; a rota pode variar
sem mudar a permissão.

| Rota                                                                                                                                                   | Chave / regra                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /requests`                                                                                                                                       | `request:create` com sessão; sem sessão no modo `PUBLIC`, porta pública sem chave                                                                                                                                                                            |
| `POST /requests/:protocol/public/verify`                                                                                                               | nenhuma; porta pública de verificação de identidade do Solicitante, com rate-limit                                                                                                                                                                           |
| `GET /requests?email=`                                                                                                                                 | `request:track` em `own` com sessão; porta pública sem sessão                                                                                                                                                                                                |
| `GET /requests/:protocol`                                                                                                                              | `request:track` em `own` com sessão; porta pública sem sessão                                                                                                                                                                                                |
| `GET /requests/:protocol/tracking`                                                                                                                     | `request:track` em `own` com sessão; porta pública sem sessão                                                                                                                                                                                                |
| `GET /requests/:protocol/duplicates`                                                                                                                   | `request:track` em `own` com sessão; porta pública sem sessão                                                                                                                                                                                                |
| `POST /requests/:protocol/cancel`                                                                                                                      | `request:track` em `own` com sessão; linha de terceiro retorna 404; solicitação inelegível retorna 422 `rf07_not_eligible`                                                                                                                                   |
| `GET /requests/:protocol/internal`                                                                                                                     | `request:read` + custódia do Responsável da triagem **ou** do Mapeamento corrente; fora dela retorna 404                                                                                                                                                     |
| `PATCH /requests/:protocol/internal`                                                                                                                   | `request:write` + custódia do Responsável da triagem **ou** do Mapeamento corrente; exige também `request:read`; sem custódia de leitura retorna acknowledgement                                                                                             |
| `PATCH /requests/:protocol/internal/assignee`                                                                                                          | `request:assign` (matriz base: Administrador/Admin Root) + custódia do Responsável da triagem **ou** do mapeamento corrente; alvo inválido retorna 400 `assignee_not_assignable`; criador como responsável retorna 400 `assignee_is_requester`               |
| `PATCH /requests/:protocol/assignee`                                                                                                                   | `request:assign` (rota legada de triagem) + custódia; mesmas validações de alvo                                                                                                                                                                              |
| `PATCH /requests/:protocol/status`                                                                                                                     | `request:status_change` + custódia; alvo restrito exige `request:status_override` global                                                                                                                                                                     |
| `GET /requests/assignees`, `GET /users/analysts`                                                                                                       | `assignee_directory:read` (diretório por flag e predicado, não por nome de Perfil). `GET /users/analysts?protocol=` omite o criador da solicitação e responde 404 `request_not_found` se o protocolo não existir; `GET /requests/assignees` permanece global |
| `GET /queue`, `GET /queue/metrics`                                                                                                                     | `queue:read`                                                                                                                                                                                                                                                 |
| `GET /reports/requests.csv`                                                                                                                            | `queue:export`                                                                                                                                                                                                                                               |
| `GET /reports/dashboard`                                                                                                                               | `reports:read`                                                                                                                                                                                                                                               |
| `GET /reports/sla`, `GET /reports/sla.csv`                                                                                                             | `reports:read`                                                                                                                                                                                                                                               |
| `GET /requests/:protocol/triage`                                                                                                                       | `triage:read` + custódia do Responsável da triagem                                                                                                                                                                                                           |
| `POST /requests/:protocol/triage`                                                                                                                      | `triage:write` + custódia do Responsável da triagem                                                                                                                                                                                                          |
| `GET /queue/requests/:protocol/mapping`                                                                                                                | `mapping:read` + custódia do mapeamento corrente                                                                                                                                                                                                             |
| `PUT /queue/requests/:protocol/mapping`                                                                                                                | `mapping:write` + custódia do mapeamento corrente                                                                                                                                                                                                            |
| `GET /prioritization/criteria`                                                                                                                         | `prioritization:write` (avaliador) ou `prioritization_config:read` (configuração)                                                                                                                                                                            |
| `PUT /prioritization/:protocol/score`                                                                                                                  | `prioritization:write` + custódia do Responsável da triagem                                                                                                                                                                                                  |
| `POST /prioritization/:protocol/suggestion`                                                                                                            | `prioritization:write` + custódia do Responsável da triagem; somente leitura, sem auditoria de exibição                                                                                                                                                      |
| `GET /requests/:protocol/pending-items`                                                                                                                | `pending_item:respond` em `own` na porta do Solicitante; `pending_item:read` + custódia do Responsável da triagem na porta interna                                                                                                                           |
| `POST /requests/:protocol/pending-items`                                                                                                               | `pending_item:write` + custódia do Responsável da triagem                                                                                                                                                                                                    |
| `PATCH /requests/:protocol/pending-items/review`                                                                                                       | `pending_item:review` + custódia                                                                                                                                                                                                                             |
| `PATCH /requests/:protocol/pending-items/:id`                                                                                                          | `pending_item:respond` em `own` com sessão; porta pública sem sessão                                                                                                                                                                                         |
| `POST /requests/:protocol/pending-items/:id/attachments`                                                                                               | `pending_item:respond` em `own` com sessão; porta pública sem sessão                                                                                                                                                                                         |
| `GET /requests/:protocol/attachments/:attachmentId`                                                                                                    | `request:read` + custódia do Responsável da triagem **ou** do mapeamento corrente; `request:track` em `own` para o Solicitante autenticado; porta pública (protocolo + nome + e-mail) sem sessão                                                             |
| `GET /requests/:protocol/internal-notes`                                                                                                               | `internal_note:read` + custódia                                                                                                                                                                                                                              |
| `POST /requests/:protocol/internal-notes`                                                                                                              | `internal_note:write` + custódia                                                                                                                                                                                                                             |
| `PUT /requests/:protocol/internal-notes/read`                                                                                                          | `internal_note:read` + custódia                                                                                                                                                                                                                              |
| `GET /audit-history`, `GET /audit-history/:id`                                                                                                         | `audit:read` + custódia                                                                                                                                                                                                                                      |
| `GET /audit-history/:id/attachments/:attachmentId`                                                                                                     | `audit:read` + custódia da solicitação do evento; valida o anexo no snapshot da Auditoria                                                                                                                                                                    |
| `GET /sla-policy`, `GET /sla-policy/versions`, `GET /sla-policy/versions/:versionId`                                                                   | `sla_policy:read`                                                                                                                                                                                                                                            |
| `POST /sla-policy/versions`, `POST /sla-policy/versions/:versionId/activate`                                                                           | `sla_policy:manage`                                                                                                                                                                                                                                          |
| `GET /audit-logs/:protocol`                                                                                                                            | `request:read` + custódia do Responsável da triagem **ou** do mapeamento corrente (timeline da solicitação)                                                                                                                                                  |
| `GET /connectors/email`, `PATCH /connectors/email`, `POST /connectors/email/test`, `GET /connectors/email/pending`, `POST /connectors/email/reprocess` | `connector:manage`                                                                                                                                                                                                                                           |
| `GET /users`, `GET /users/:id`, `GET /users/metrics`                                                                                                   | `user:read`                                                                                                                                                                                                                                                  |
| `POST /users`, `PUT /users/:id`, `PATCH /users/:id/status`, `POST /users/:id/reset-password`                                                           | `user:manage` + matriz de contas                                                                                                                                                                                                                             |
| `GET /users/me`, `PUT /users/me`                                                                                                                       | sessão; autoatendimento sem chave (área, departamento e gestor do próprio bloco exigem `user:manage`)                                                                                                                                                        |
| `GET /profiles`, `GET /profiles/keys`, `GET /profiles/:id`                                                                                             | `profile:read`                                                                                                                                                                                                                                               |
| `POST /profiles`, `PATCH /profiles/:id`, `PATCH /profiles/:id/status`, `POST /profiles/:id/duplicate`                                                  | `profile:manage`                                                                                                                                                                                                                                             |
| `GET /portal-config`                                                                                                                                   | nenhuma; projeção pública                                                                                                                                                                                                                                    |
| `GET /portal-config/sections`                                                                                                                          | seções legíveis ao ator; devolve só as seções cujas chaves de leitura o ator tem (`theme:read`, `category:read`, `status:read`, `portal_setting:read`, `prioritization_config:read`)                                                                         |
| `GET /portal-config/duplicates`                                                                                                                        | `portal_setting:read`                                                                                                                                                                                                                                        |
| `PATCH /portal-config/theme`, `/assets`                                                                                                                | `theme:manage`                                                                                                                                                                                                                                               |
| `PATCH /portal-config/categories`                                                                                                                      | `category:manage`                                                                                                                                                                                                                                            |
| `PATCH /portal-config/statuses`                                                                                                                        | `status:manage`                                                                                                                                                                                                                                              |
| `PATCH /portal-config/access`, `/identity`, `/duplicates`                                                                                              | `portal_setting:manage`                                                                                                                                                                                                                                      |
| `PATCH /portal-config/prioritization-weights`                                                                                                          | `prioritization_config:manage`                                                                                                                                                                                                                               |
| rotas de formulário                                                                                                                                    | removidas na Rodada 01; as chaves `form:read` / `form:manage` saíram do catálogo                                                                                                                                                                             |
| `GET /auth/me`                                                                                                                                         | sessão válida, sem chave específica                                                                                                                                                                                                                          |
| `GET /notifications`, `GET /notifications/stream`, `GET /notifications/unread-count`                                                                   | sessão; autoatendimento sem chave — o destinatário é sempre o usuário da sessão                                                                                                                                                                              |
| `PATCH /notifications/:notificationId/read`, `PATCH /notifications/read-all`                                                                           | sessão; autoatendimento sem chave — só a própria Notificação                                                                                                                                                                                                 |
| `GET /requests/:protocol/conversation`                                                                                                                 | `conversation:read` sob a Custódia do Responsável da fase ativa ou `request:track` em `own`                                                                                                                                                                  |
| `PUT /requests/:protocol/conversation/read`                                                                                                            | mesma audiência da leitura; só o Solicitante ou o Responsável corrente registram checkpoint/recibo                                                                                                                                                           |
| `PATCH /requests/:protocol/conversation/response`                                                                                                      | `conversation:write` sob a Custódia do Responsável da fase ativa                                                                                                                                                                                             |
| `POST`/`PATCH`/`DELETE` em `/requests/:protocol/conversation/messages...`                                                                              | `conversation:write` ou `conversation:reply` conforme a operação e o estado da resposta                                                                                                                                                                      |
| `GET /requests/:protocol/conversation/attachments/:attachmentId`                                                                                       | `conversation:read`/`request:track` ou identidade pública no modo `PUBLIC`                                                                                                                                                                                   |

A leitura administrativa do portal é por seção: a resposta devolve apenas as seções que o ator pode ler. A projeção pública de `GET /portal-config` continua sem chave.

## 8. Contrato de sessão

`GET /auth/me` devolve o perfil e a lista efetiva de permissões. Exemplo parcial para o Analista:

```json
{
  "id": "0f7c...",
  "name": "Ana",
  "email": "ana@empresa.com",
  "avatarUrl": null,
  "profile": { "id": "2", "name": "Analista", "isRoot": false },
  "mustChangePassword": false,
  "permissions": [
    { "key": "request:create", "custody": "global" },
    { "key": "request:track", "custody": "own" },
    { "key": "request:read", "custody": "assigned" },
    { "key": "queue:read", "custody": "assigned" },
    { "key": "assignee_directory:read", "custody": "global" }
  ],
  "session": {
    "idleTimeoutSeconds": 1800,
    "warningBeforeSeconds": 60,
    "expiresAt": "2026-12-03T12:30:00.000Z",
    "serverTime": "2026-12-03T12:00:00.000Z"
  }
}
```

O perfil `Solicitante` devolve exatamente as quatro chaves de autoatendimento:

```json
{
  "profile": { "id": "1", "name": "Solicitante", "isRoot": false },
  "permissions": [
    { "key": "request:create", "custody": "global" },
    { "key": "request:track", "custody": "own" },
    { "key": "pending_item:respond", "custody": "own" },
    { "key": "conversation:reply", "custody": "own" }
  ]
}
```

- `profile` é `{ id, name, isRoot }`: `id` é a identidade estável do Perfil; `name` é o rótulo de exibição, mutável, e não participa da autorização; `isRoot` é a marca estável do Perfil Admin Root e não muda quando o Perfil é renomeado. A marca existe só na sessão — listagens e snapshots de auditoria continuam com `{ id, name }`.
- `permissions` é a lista efetiva, na ordem do catálogo. Chave ausente significa permissão ausente.
- `custody` usa os valores `global`, `own`, `assigned` e `all`.
- A lista é calculada a partir do perfil vigente e cacheada por Perfil (5min, invalidada na edição); mudanças no perfil valem na requisição seguinte na mesma instância.
- O frontend decide por `has(key)` e pelo vínculo, não pelo nome do perfil. A tela “minhas solicitações” usa `has("request:track")`; a resposta a pendências usa `has("pending_item:respond")`; a resposta na Conversa usa `has("conversation:reply")`; a abertura usa `has("request:create")`.
- A única porta sem chave é a pública anônima, no modo `PUBLIC`: sem sessão, não há ator para avaliar.

## 9. Invariantes

Estas regras não são expressáveis como chave e continuam no código:

- `request:assign` não decorre de `triage:write`: um perfil pode triar sem distribuir e distribuir sem triar.
- A atribuibilidade exige a flag explícita e o predicado de chaves; ter as chaves não torna o perfil atribuível.
- Autoria estabelece posse; as chaves de posse operam sobre ela e não aceitam outro vínculo (§ 1.3). Autoria não concede `request:read` nem custódia interna.
- `conversation:reply` exige `request:track`; a chave não vence o bloqueio da resposta — o estado da Conversa é avaliado na operação.
- `conversation:write` inclui envio, liberação/bloqueio e moderação; edição/exclusão do autor é regra da Mensagem, não uma chave.
- A Conversa é auditada; `audit:read` lê o Conteúdo original e os anexos de Mensagens editadas/removidas, com custódia.
- A custódia é por linha e é lida a cada operação. Snapshots e token não concedem acesso.
- `request:status_override` libera o alvo protegido em `PATCH /status`; não substitui `request:status_change` nem sua Custódia. Na Triagem, a mesma chave global permite atuar sobre uma solicitação cujo Status atual é restrito, mas não substitui `triage:write` + Custódia nem torna o Status de saída restrito elegível.
- `queue:read` e `queue:export` são a própria Fila do ator: `assigned` inclui o Responsável da solicitação ou do Mapeamento corrente; `all` dispensa o filtro. A visibilidade da fila não amplia a custódia de notas usada na busca.
- Sem escalação cobre chave e vínculo: o concedente não amplia o que possui (`all` > `assigned`; `own` fixo nas chaves de posse; `profile:manage` incluída).
- Contas, por autoridade (§ 4.2): quem tem `user:manage` gerencia perfis estritamente abaixo; o Admin Root gerencia qualquer conta, inclusive de autoridade igual; contas com o perfil Admin Root ficam fora de rota; ninguém gerencia a própria conta pelas rotas administrativas.
- O Admin Root é único: no máximo uma conta `is_root`, criada só pelo seed; o perfil não perde `profile:manage` nem é desativado, e não é atribuível.
- Snapshots de auditoria guardam o nome do perfil vigente no momento do registro; trilhas antigas continuam exibindo _Gestor_.
- Toda recusa auditável registra a _Tentativa_ com o motivo, sem revelar a existência de recurso que o ator não pode ver.

## 10. LGPD

Como o contrato de acesso trata dados pessoais:

- **Menor privilégio por composição.** Cada perfil recebe só as chaves que precisa, e a custódia limita a linha: menos exposição dos dados do Solicitante.
- **Rastreabilidade.** Toda criação, edição, duplicação e desativação de perfil grava ator, antes e depois; a troca de designação via `user:manage` também.
- **Perfis não guardam dados do titular.** A tabela de perfis tem nome, descrição, flags e chaves; os dados pessoais vivem na conta.
- **Desativação em vez de exclusão.** Perfis não são excluídos fisicamente; a desativação preserva a integridade referencial da trilha. Exclusão e retificação de dados do titular são tratamento da frente de contas, não da de perfis.
- **Diretório mínimo.** `assignee_directory:read` expõe apenas quem pode receber solicitações (§ 6.1), nunca a lista completa de usuários.
- **Porta pública mínima.** O acompanhamento anônimo usa e-mail declarado + protocolo, sem criar conta.
- **Conversa com cópia de auditoria.** A exclusão é lógica: remove da Conversa e do público, mas o texto, os anexos e as Referências originais ficam na Auditoria, acessíveis só com `audit:read` + custódia. Apagamento definitivo por pedido LGPD é processo legal separado.
