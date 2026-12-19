# Persistência da Marcação de duplicidade (RF25)

Documenta o vínculo entre Solicitação duplicada e principal e as migrations do
Status 19, alvo da Marcação do RF25 (issue #304) e saída de Triagem restaurada
pela issue #351. As regras estão em
[`docs/rules/duplicate-marking.md`](../rules/duplicate-marking.md); a decisão de
modelagem no
[ADR 0019](../adr/0019-vinculo-de-duplicidade-sem-cadeia.md).

## Tabela `request_duplicates`

| Campo                  | Tipo        | Obrigatório | Restrição / Default                      | Finalidade                            |
| ---------------------- | ----------- | ----------- | ---------------------------------------- | ------------------------------------- |
| `duplicate_request_id` | BIGINT      | Sim         | PK; FK `requests.request_id` (RESTRICT)  | Solicitação duplicada (uma por linha) |
| `primary_request_id`   | BIGINT      | Sim         | FK `requests.request_id` (RESTRICT); idx | Solicitação principal                 |
| `created_at`           | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`              | Momento da Marcação                   |
| `created_by`           | INTEGER     | Não         | FK `users.user_id` (SET NULL)            | Ator que marcou a duplicidade         |

- `PK` em `duplicate_request_id` garante no máximo uma principal por duplicada;
  a principal pode ter N duplicadas. `requests` não ganha coluna nova.
- `chk_request_duplicates_not_self` (`duplicate_request_id <> primary_request_id`)
  impede autoduplicidade.
- Índice `idx_request_duplicates_primary` em `primary_request_id` atende a
  leitura reversa.
- As FKs usam `ON DELETE RESTRICT`: as duas Solicitações precisam permanecer
  enquanto o vínculo existir. `created_by` usa `SET NULL` para preservar o
  histórico se a conta do ator for removida.
- Trigger `trg_request_duplicates_prevent_chain` (BEFORE INSERT/UPDATE, função
  `prevent_request_duplicate_chain()`) recusa: autoduplicidade; principal que já
  é duplicada; duplicada que já é principal de outra. A garantia é do banco,
  independente da validação do service.
- Trigger `trg_request_duplicates_immutable` (BEFORE UPDATE/DELETE, função
  `prevent_request_duplicates_mutation()`) recusa alteração e remoção: não há
  desmarcação nesta fatia.
- A leitura interna resolve os dois sentidos; o Acompanhamento expõe apenas a
  principal da própria duplicada.

## Status 19 (`Duplicada`)

A migration `20261215120000_create_duplicate_status`:

- cria o `status_id = 19` quando ausente, com `order_number = 19` (ou próxima
  ordem livre se outro Status já ocupar a 19), nome
  `Duplicada`, descrição `Solicitação duplicada de outra demanda`, tom `neutral`,
  `is_active = true`, `is_core = false`, `is_restricted = false`,
  `is_terminal = true`, `is_public = false`, `is_paused = false`,
  `triage_mode = none`, `mapping_mode = none` e
  `is_duplicate_corpus_eligible = false`, ajustando a sequence. A migration
  `20261218120000_restore_duplicate_triage_exit` restaura o 19 como saída de
  Triagem com `triage_mode = conclusion_only`, mantendo `is_terminal = true`,
  `mapping_mode = none` e `is_duplicate_corpus_eligible = false`;
- se o id 19 já existir (ambiente customizado), atualiza **apenas** as flags da
  restauração RF25, sem renomear, remover nem alterar `order_number`,
  `description` ou nome vigentes;
- é idempotente ao reaplicar;
- `down` da migration `20261215120000_create_duplicate_status` é fail-closed
  (ADR 0008): verifica referências em `requests.status_id`,
  `requests.last_public_status_id`, `triages.exit_status`,
  `mappings.target_status_id`, `audit_history.status_id`,
  `audit_history.previous_status_id` e `sla_pauses.status_id_at_pause`; havendo
  qualquer referência, falha sem apagar a linha;
- `down` da migration `20261218120000_restore_duplicate_triage_exit` devolve as
  flags RF25 (`triage_mode = none`) e o trigger anterior, sem apagar o Status 19
  nem referências de Solicitações/Triagens.

## Trigger de Auditoria

A migration `20261215122000_add_duplicate_marking_audit` atualiza
`enforce_request_status_audit()` (definida em
`20261201150000_fix_status_audit_constraints.js`) para:

- aceitar `request.mark_duplicate` na mesma transação;
- quando `NEW.status_id = 19`, exigir exatamente um evento compatível com o nome
  vigente do Status: `request.mark_duplicate` (Marcação) ou `request.triage`
  (conclusão da Triagem).

A migration `20261218120000_restore_duplicate_triage_exit` aplica a versão que
aceita os dois eventos no Status 19; o `down` dela restaura a função de
`20261215122000_add_duplicate_marking_audit`. O evento grava `previous_value` com o nome
do Status anterior e `new_value` JSON com `status` e `primaryProtocol`; o
`recordAudit` deriva `status_id`/`previous_status_id` pelo JSON e pelo nome e
grava `transaction_id = pg_current_xact_id()` na mesma transação. O trigger usa
esses campos — inclusive a igualdade do `transaction_id` com a transação
corrente — para aceitar a entrada no Status 19.

## Migrations

- `20261215120000_create_duplicate_status`: Status 19 e flags RF25.
- `20261215121000_create_request_duplicates`: tabela, CHECK, índice e triggers
  de cadeia/imutabilidade.
- `20261215122000_add_duplicate_marking_audit`: reconhecimento de
  `request.mark_duplicate` e regra do Status 19 no trigger de Auditoria.
- `20261218120000_restore_duplicate_triage_exit`: flags de saída de Triagem do
  Status 19 e trigger aceitando `request.triage` ou `request.mark_duplicate`.

Os testes `db` que manipulam o Status 19 restauram seu baseline pelo fixture
`tests/helpers/duplicateStatus.ts`; o `resetTestDb` compartilhado não força as
flags nem a ordem do 19. A aplicação real pelo runner de migrations é provada
em `tests/db/triage.duplicate.test.ts`, que executa `down`/`up` da migration
antes de consultar o catálogo do portal.
