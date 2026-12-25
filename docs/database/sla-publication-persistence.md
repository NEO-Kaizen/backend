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
testemunho, validade e identidade de execução. A tabela histórica
`sla_evaluations` foi removida na F02-C. O progresso do produtor vive em
`sla_current_producer_progress`.

A leitura usa `REPEATABLE READ` e bloqueia apenas a posição da visão para
atualizá-la. As concessões e a custódia são verificadas no banco em cada
operação. A janela de 60 segundos se inicia na primeira mudança e permanece
ancorada quando surgem outras. O recibo identifica o conjunto disponibilizado.
A retomada pode reenviar um aviso sem confirmação com o mesmo recibo.
O consumidor deve deduplicar por recibo e confirmar após a sincronização.
As alterações posteriores continuam pendentes. Sem confirmação, o histórico
pendente pode crescer e deve ser acompanhado na operação; não há política
definitiva de retenção ou purga por tempo.

Com ambas as flags desabilitadas, os runtimes correspondentes deixam de ser
iniciados; a desativação não remove a tabela nem as posições persistidas. O
comportamento residual das interfaces nessa condição não foi certificado
integralmente. A reversão remove a tabela e as posições, inclusive avisos não
confirmados. As avaliações e a fila operacional são preservadas.
