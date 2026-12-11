# Relatórios, métricas e priorização

## Métricas da fila

- Total de solicitações visíveis ao ator.
- Sem responsável de triagem.
- Em andamento: hoje a métrica considera `Em triagem`, `Em mapeamento`,
  `Em análise de viabilidade`, `Em desenvolvimento` e `Em homologação` **por
  nome** (inclui Status não-core; dívida registrada no código).
- Atrasadas: prazo desejado anterior a hoje e Status não terminal. Vencer hoje
  ainda não é atraso.

Com `queue:export` em `assigned`, o ator vê somente as solicitações em que é
Responsável (triagem ou mapeamento); com `all`, vê tudo.

## Dashboard

- `summary` representa o estado atual de toda a operação e ignora todos os
  filtros. O campo `overdue` é `null` enquanto o cálculo de SLA não estiver
  disponível.
- Datas de início/fim e agrupamentos do dashboard usam UTC; a data final é
  inclusiva.
- Os indicadores novos aplicam período, categoria e prioridade. Os gráficos
  legados permanecem para compatibilidade e seguem a matriz de filtros
  específica do contrato: situação/status filtram `byPriority` e `byCategory`,
  mas não filtram os indicadores que medem status ou situação.
- `sla` e as métricas que dependem do SLA retornam `null` enquanto não houver
  suporte. `situation=overdue` não produz correspondências nesses gráficos
  legados; o sistema não substitui prazo de SLA por `desired_deadline`.
- Solicitações canceladas não contam como conclusões. Uma reabertura é uma
  transição de status auditada: ela remove o status terminal a partir da data
  da reabertura e devolve a solicitação ao backlog.
- A reconstrução histórica prioriza os IDs de status gravados na auditoria.
  IDs estáveis continuam válidos mesmo após renomeação. Eventos antigos sem IDs
  podem ser resolvidos pelo nome atual; se o nome histórico não corresponder ou
  a trilha estiver incompleta, o estado é tratado como irreconstruível, não
  substituído pelo status atual. Esses casos são
  contabilizados em `operational.unreconstructableStatusAtStart` e
  `operational.unreconstructableStatusAtEnd`. Eventos antigos parcialmente sem
  `status_id` que ainda possam ser inferidos pelo nome não incrementam esses
  contadores.
- Para uma solicitação sem transições auditadas e ainda no Status core inicial
  (`Solicitação enviada`), o fim do período é reconstruído pelo status atual; o
  início também é reconstruído quando ela já existia antes do período. Isso
  não se aplica a solicitações cujo status atual diverge do Status inicial.

## Relatório de SLA e gargalos (RF15 — Fase A)

- A população é definida pela criação da solicitação no período UTC. `from` é
  inclusivo; `to` é inclusivo no dia, portanto a busca termina no início do dia
  seguinte. Sem `to`, a criação não pode ser posterior ao instante do cálculo.
- Os indicadores atuais são calculados para solicitações não terminalizadas
  independentemente do período; categoria e prioridade continuam filtrando
  esses itens. Os indicadores concluídos usam somente a população do período.
- `current` conta o Status atual não terminal, usa a idade desde a entrada atual
  e retorna a média e os cinco itens mais antigos. Empates são ordenados pelo
  protocolo.
- O tempo corrido de cada visita é a soma do tempo ativo e do tempo pausado.
  Uma visita em `sla_mode='pause'` é pausada; `is_paused` é a fonte equivalente
  usada pelo histórico de Status. Hoje ambos apontam para o mesmo conjunto de
  Status, mas são colunas separadas e não há restrição cruzada que impeça
  divergência futura.
- As linhas sem etapa representam Status com `sla_mode` igual a `pause`,
  `wait`, `close_cycle` ou `close_cycle_wait`. `none` e `close_terminal` não
  geram linha no relatório.
- O intervalo de um Status terminal tem duração ativa e pausada igual a zero;
  a saída é o instante de entrada. A reabertura é uma transição posterior e o
  intervalo terminal não recebe duração. A política de contagem de
  cancelamentos e reaberturas nas estatísticas é comportamento atual, pendente
  de definição de produto.
- Visitas repetidas à mesma etapa são somadas antes do cálculo da estatística
  da solicitação. A média usa a soma das durações dividida pela quantidade de
  visitas concluídas; o p90 usa nearest-rank (`ceil(n * 0.9) - 1`) e retorna
  `null` quando não há amostra.
- `sla` retorna `null` porque a Fase A não calcula metas ou conformidade.
- Uma trilha que não pode ser reconstruída é contabilizada em
  `population.unreconstructableCount`; a solicitação não entra nas métricas.
- `oldest` é limitado a cinco itens por linha. `filterOptions` acompanha a
  resposta com as categorias e prioridades disponíveis, usando o mesmo
  conjunto do dashboard.

## Métricas de usuários

Ver [`users-and-profiles.md`](users-and-profiles.md).

## Exportação CSV

- Exporta **todas** as solicitações que casam com os filtros, sem paginação.
- Herda a mesma semântica de `search` da fila, incluindo descrição, problema e
  notas internas. A rota exige `queue:export` + Custódia.
- A exigência de “sem responsável” não pode ser combinada com um responsável
  específico.
- Valores iniciados por `=`, `+`, `-` ou `@` são neutralizados para não virarem
  fórmula de planilha.
- O “Resultado da Triagem” lê o campo legado de texto; triagens novas não
  alimentam esse campo e a coluna fica vazia. Correção pendente.
- A “Data de Conclusão” usa a última transição auditada para o Status terminal
  atual, incluindo o bypass do Administrador.

## Priorização

- Notas por critério são inteiros de 1 a 5.
- Todos os critérios ativos precisam ser avaliados.
- O motor exige exatamente 10 critérios ativos; qualquer outro número é falha de
  configuração.
- O peso vem do cadastro de critérios, nunca do payload.
- A pontuação é a média ponderada normalizada para a escala 10..50, com uma casa
  decimal.
- A classificação (`Baixa`, `Média`, `Alta`, `Crítica`) vem das faixas de
  prioridade cadastradas, não de limites fixos no código.
- A avaliação substitui o estado atual e grava auditoria com o snapshot
  anterior/novo.
- Perfis: Administrador ou Analista responsável pela solicitação.
