# Fonte de suspensões do Motor de SLA

O motor lê o ledger RF14 com a migration original
`20261204120000_create_sla_pauses.js` de homologação
`b846990967ecb3fa14b9782752d1b59495b2fd8e`. A definição e o nome são
preservados para uso pelo mesmo histórico de migrations. A reversão elimina
a tabela e o tipo de motivo. Não executar reversão em banco com dados reais.

O protocolo delimita a consulta por `requests.request_id`. O índice parcial
impede duas pausas abertas por solicitação. Intervalos encerrados podem se
sobrepor. `pause_id` identifica a pausa, sem provar ciclo ou execução.
A associação exige referência de pertencimento e cobertura qualificadas.
A criação e o início do intervalo não provam o instante do commit.

A incorporação se limita à estrutura consumida. A escrita da RF14, suas
permissões e ações de auditoria continuam sob responsabilidade da RF14.
A avaliação armazena em `sla_current_results.provenance` as referências de
autoridade, acontecimentos da execução, prioridade, meta e tempos auditados.
Uma previsão condicional reutiliza a jornada da versão vinculada, limitada
pelo horizonte explícito, suporte temporal e validade. Não altera o resultado
persistido nem atribui pertencimento a pausas por coincidência temporal.
