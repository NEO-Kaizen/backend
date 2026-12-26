# Persistência do produtor do resultado corrente

A tabela `sla_current_results` foi criada por `20261218120000_create_sla_current_results.js`.
A migration `20261220120000_sla_current_results_one_per_request.js` substitui a
unicidade inicial do par `(request_id, execution_ref)` por `UNIQUE(request_id)`.
Cada solicitação tem no máximo um resultado corrente. Execução, ciclo, corte,
validade, testemunho e proveniência qualificam esse resultado.
Ver a [decisão de persistência](../adr/0021-resultado-corrente-e-publicacao-rf01.md)
e a [consolidação dos registros existentes](sla-publication-persistence.md).

A migration `20261218140000_create_sla_current_producer_progress.js` cria
`sla_current_producer_progress` para dar ao ciclo uma memória durável, sem
depender de estado em processo:

| Coluna                 | Papel                                                         |
| ---------------------- | ------------------------------------------------------------- |
| `request_id`           | PK e FK para `requests`, com exclusão em cascata              |
| `attempts`             | Tentativas acumuladas de processamento                        |
| `consecutive_failures` | Base da espera exponencial                                    |
| `last_outcome`         | `reused`, `produced`, `indeterminate`, `failed` ou `rejected` |
| `last_error`           | Motivo técnico da última falha/rejeição                       |
| `last_attempt_at`      | Instante da última tentativa                                  |
| `next_attempt_at`      | Próxima verificação (sucesso) ou retry (falha)                |

A seleção ordena por `due_at`: a primeira entre a próxima verificação, a
expiração do resultado, o retry de falha e `-infinity` para nunca tentadas.
Assim uma solicitação recém-atendida sai da frente, uma falha entra em espera
exponencial e solicitações ainda não avaliadas não são abandonadas pelo limite
do lote.

A mesma migration cria o índice
`idx_sla_current_results_request_corte (request_id, corte DESC)` para a leitura
da linha mais recente. O `down` remove o índice e a tabela de progresso; os
resultados correntes e as estruturas históricas são preservados.
