# Persistência da posição de sincronização do SLA

A migration `20261215180000_create_sla_publication_state.js` cria a tabela
`sla_publication_state`. A chave primária combina o usuário autenticado
(`user_id`, referência a `users.user_id` com exclusão em cascata) e
`view_hash`, SHA-256 da identidade da visão e da lista ordenada de classes.
A aplicação fornece uma identidade estável por contexto de sincronização,
incluindo os filtros externos. A paginação não muda essa identidade.

O campo JSONB `progress` contém o instante da última publicação, assinaturas
e posições de classificação por solicitação e alterações ainda sem confirmação.
Os resultados publicados vêm de `sla_current_results`, revalidados por
testemunho, validade e identidade de execução/ciclo. Há no máximo um resultado
corrente por solicitação (`request_id` único; migration incremental
`20261220120000_sla_current_results_one_per_request.js`), preservando
`execution_ref` e `cycle_ref` como atributos do resultado. Em bancos já
migrados, a consolidação mantém, por solicitação, o resultado de maior
`corte` (desempate: `evaluated_at` mais recente, depois `current_id` maior);
os excedentes são eliminados de forma irreversível (o rollback estrutural não
recupera linhas removidas). A tabela histórica `sla_evaluations` foi removida
na F02-C. O progresso do produtor vive em `sla_current_producer_progress`.

A leitura usa `REPEATABLE READ` e bloqueia apenas a posição da visão para
atualizá-la. As concessões e a custódia são verificadas no banco em cada
operação. A janela de 60 segundos se inicia na primeira mudança e permanece
ancorada quando surgem outras. O recibo identifica o conjunto disponibilizado.
A retomada pode reenviar um aviso sem confirmação com o mesmo recibo.
O consumidor deve deduplicar por recibo e confirmar após a sincronização.
As alterações posteriores continuam pendentes. Sem confirmação, o histórico
pendente pode crescer e deve ser acompanhado na operação; não há política
definitiva de retenção ou purga por tempo.

Com ambas as flags desabilitadas, o processo não inicia o produtor nem a
publicação da fila. O WebSocket permanece registrado. Após autenticação e
revalidação da custódia, pode entregar ou reenviar janelas já persistidas e
receber confirmações. A retomada não executa o avaliador. Ver
[protocolo](../rules/sla-queue-websocket.md) e [ADR 0021](../adr/0021-resultado-corrente-e-publicacao-rf01.md).

A reversão remove a tabela e as posições, inclusive avisos não
confirmados. As avaliações e a fila operacional são preservadas.
