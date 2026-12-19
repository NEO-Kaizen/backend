# Persistência da Sinalização de duplicidade (RF33)

Documenta as tabelas de Sinalização de duplicidade interna, a rejeição de
candidatas e o descarte total da Sinalização, alvo da issue #361 (RF33.2) e
criadas pelas issues #360 (criação automática) e #361 (rejeição/descarte). As
regras de negócio estão em [`docs/rules/duplicate-detection.md`](../rules/duplicate-detection.md)
e [`docs/rules/duplicate-signaling.md`](../rules/duplicate-signaling.md); a
decisão de modelagem no [ADR 0019](../adr/0019-vinculo-de-duplicidade-sem-cadeia.md).

## Tabela `duplicate_signaling`

| Campo          | Tipo        | Obrigatório | Restrição / Default                        | Finalidade                                                                                         |
| -------------- | ----------- | ----------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| `signaling_id` | UUID        | Sim         | PK, DEFAULT `gen_random_uuid()`            | Identificador da Sinalização                                                                       |
| `request_id`   | BIGINT      | Sim         | UK; FK `requests.request_id` (CASCADE)     | Solicitação-fonte (a mais nova do par suspeito)                                                    |
| `status`       | enum        | Sim         | `pending` \| `resolved`, default `pending` | `pending` enquanto a revisão está aberta; `resolved` quando encerrada (rejeição total ou descarte) |
| `discarded_at` | TIMESTAMPTZ | Não         | DEFAULT NULL                               | Quando preenchido, encerra permanentemente a Sinalização da fonte (descarte / rejeitar todas)      |
| `created_at`   | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                | Momento da criação da Sinalização                                                                  |
| `updated_at`   | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                | Momento da última atualização                                                                      |

- `UK` em `request_id` garante no máximo uma Sinalização por Solicitação-fonte.
- Índices `idx_duplicate_signaling_status` e `idx_duplicate_signaling_created_at` atendem leituras da Fila/detalhe.
- A FK usa `ON DELETE CASCADE`: se a Solicitação-fonte for removida, a Sinalização é removida.

## Tabela `duplicate_signaling_candidates`

| Campo                  | Tipo        | Obrigatório | Restrição / Default                                            | Finalidade                                                                                         |
| ---------------------- | ----------- | ----------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `signaling_id`         | UUID        | Sim         | PK (composta); FK `duplicate_signaling.signaling_id` (CASCADE) | Sinalização a que a candidata pertence                                                             |
| `candidate_request_id` | BIGINT      | Sim         | PK (composta); FK `requests.request_id` (CASCADE)              | Solicitação candidata anterior                                                                     |
| `position`             | INTEGER     | Sim         | DEFAULT 0                                                      | Posição no ranking do RF16 (ordem de inserção)                                                     |
| `rejected_at`          | TIMESTAMPTZ | Não         | DEFAULT NULL                                                   | Quando preenchido, afasta permanentemente a candidata do par fonte–candidata (rejeição individual) |
| `created_at`           | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                                    | Momento da inclusão da candidata                                                                   |

- `PK` composta em (`signaling_id`, `candidate_request_id`) garante no máximo um vínculo fonte–candidata.
- Até três candidatas por Sinalização (regra de negócio, aplicada na criação).

## Rejeição individual de candidata (RF33.2, issue #361)

A rejeição individual de uma candidata preenche `rejected_at` na linha da
candidata correspondente. A rejeição:

- persiste para o par fonte–candidata (a candidata não reaparece);
- não altera o Status nem cria vínculo formal de duplicidade (isso é RF25);
- quando é a última candidata não rejeitada, o `status` da Sinalização passa a
  `resolved` (a Sinalização sai da Fila/detalhe), mas a fonte **não** é
  descartada: uma candidata diferente ainda pode gerar nova Sinalização depois;
- não reaparece em backfill, recálculo ou reativação da flag.

## Descarte total da Sinalização (rejeitar todas) (RF33.2, issue #361)

O descarte preenche `discarded_at` na Sinalização e `rejected_at` em todas as
candidatas ainda não rejeitadas, e passa `status` a `resolved`. O descarte:

- encerra permanentemente a Sinalização da Solicitação-fonte;
- rejeita candidatas atuais e futuras;
- impede qualquer nova Sinalização para a fonte, mesmo após edição ou mudança
  material da Solicitação;
- a criação automática (`createDuplicateSignalingAfterCreation`) pula fontes
  com `discarded_at` preenchido.

## Auditoria

Toda rejeição individual e todo descarte gravam um evento de Auditoria na mesma
transação da escrita, com ator do Responsável (`user_id`) e `change_origin`
`admin` ou `internal`:

- `request.duplicate_signaling_candidate_rejected` — rejeição individual;
- `request.duplicate_signaling_discarded` — descarte total.

O `request_protocol` é o protocolo da Solicitação-fonte. O `new_value` carrega o
protocolo da candidata rejeitada ou o instante do descarte; `previous_value` é
`null` (não há estado anterior significativo). A justificativa é gravada em
`note`.

## Migrations

- `20261218120000_create_duplicate_signaling.js` (issue #360): cria as duas
  tabelas com `status` em `pending`/`resolved`.
- `20261218120001_add_duplicate_signaling_reject_discard.js` (issue #361):
  acrescenta `discarded_at` em `duplicate_signaling` e `rejected_at` em
  `duplicate_signaling_candidates`. `down` reversível remove ambas as colunas.
