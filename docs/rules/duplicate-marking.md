# Marcação de duplicidade (RF25)

A Marcação de duplicidade (issue #304) vincula uma **Solicitação duplicada** a
uma **Solicitação principal** e move a duplicada para o Status 19
(`Duplicada`). É o ato formal do RF25; o RF16 continua apenas alertando sobre
possível duplicidade, sem vínculo nem mudança de Status
([`duplicate-detection.md`](duplicate-detection.md)).

A operação é `POST /requests/{protocol}/mark-duplicate`; o formato do fio vive
em [`src/docs/`](../../src/docs/). A persistência está em
[`docs/database/duplicate-marking-persistence.md`](../database/duplicate-marking-persistence.md)
e a decisão de modelagem no
[ADR 0019](../adr/0019-vinculo-de-duplicidade-sem-cadeia.md).

## Modelo e invariantes

- O vínculo é **um-para-muitos e de um nível só**: cada duplicada tem no máximo
  uma principal; uma principal pode ter várias duplicadas; não há cadeia.
- Uma Solicitação não pode ser principal de si mesma.
- Uma principal não pode ser duplicada de outra; uma duplicada não pode ser
  principal de outra.
- A Marcação só vale para a duplicada em Status **não terminal**. Concluído
  (16), Cancelado (17) e Duplicada (19) são recusados; sair de 16/17 continua
  exigindo a reabertura formal do titular.
- A duplicada recebe o Status 19 na mesma transação do vínculo e da Auditoria.
  Se qualquer etapa falhar, tudo é revertido.
- O vínculo é imutável nesta fatia: não há desmarcação, reversão nem união de
  conteúdo/Conversa/Anexos/Pendências.
- A reabertura continua valendo somente para 16 e 17; uma Solicitação em 19 não
  é reaberta.

## Status 19 (`Duplicada`)

O id 19 é a saída de Triagem restaurada pela issue #351 e o alvo da Marcação do
RF25; não é core (`DUPLICATE_STATUS_ID` em `src/shared/types/status.ts`). O nome
é configurável pelo Administrador; a operação resolve o id e usa o nome vigente
no banco, sem decidir regra por nome. As migrations garantem as flags:

- `is_active = true`, `is_terminal = true`, `is_public = false`;
- ordem canônica 19 quando criado (se outro Status customizado já ocupar essa
  ordem, a migration usa a próxima ordem livre sem reordenar o catálogo);
- `is_core = false`, `is_restricted = false`, `is_paused = false`;
- `triage_mode = conclusion_only` (saída de Triagem) e `mapping_mode = none`;
- `is_duplicate_corpus_eligible = false`.

Regras de convivência:

- **Triagem** oferece e aceita o 19 como saída enquanto as flags o elegerem
  (`is_active`, não restrito e `triage_mode = conclusion_only`). Concluir a
  Triagem com o 19 **não** cria vínculo em `request_duplicates`; esse vínculo é
  exclusivo da Marcação do RF25.
- **Mapeamento** não oferece nem aceita o 19 como alvo (`mapping_mode = none`).
- **`PATCH /requests/{protocol}/status`** recusa o alvo 19 com
  `409 rf25_use_mark_duplicate` e recusa sair de uma Solicitação em 19 com
  `409 rf25_duplicate_immutable`.
- A Marcação revalida as flags e responde `409 rf25_status_unavailable` se o
  Status estiver ausente, inativo, restrito, inelegível ao corpus ou com
  `mapping_mode` diferente de `none`. O `triage_mode = conclusion_only` faz
  parte da restauração e não torna o 19 indisponível para a Marcação.
- O Status 19 é terminal: deixa a Conversa somente leitura para
  envio/edição/liberação e suprime a projeção do RF16 com motivo
  `terminal_status` na mesma transação, tanto na conclusão da Triagem quanto na
  Marcação. Na Marcação, `applyStatusTransition` também fecha pausa de SLA
  aberta na mesma transação; a conclusão da Triagem reutiliza o fluxo vigente
  das demais saídas de Triagem, sem efeito colateral novo.

## Autorização e custódia

- Sessão válida (`authMiddleware`) e `request:status_change` na rota.
- Custódia resolvida no service como no `PATCH /status`: Responsável da
  triagem ou do mapeamento corrente em `assigned`; Administrador/Admin Root com
  `all` alcançam qualquer linha.
- A custódia é exigida **na duplicada e na principal**. Protocolo inexistente
  ou fora da Custódia recebe o mesmo `404 request_not_found` (anti-enumeração),
  com registro de Tentativa (`request.access_denied`) quando a linha existe mas
  está fora do alcance do ator.
- A resposta nunca expõe dados internos da principal além do protocolo.

## Validações e erros

| Situação                                                | HTTP | `code`                          |
| ------------------------------------------------------- | ---- | ------------------------------- |
| Payload inválido, protocolo vazio ou chave desconhecida | 400  | —                               |
| Sem sessão                                              | 401  | —                               |
| Sem `request:status_change`                             | 403  | —                               |
| Duplicada ou principal inexistente/fora da Custódia     | 404  | `request_not_found`             |
| Principal igual à duplicada                             | 422  | `rf25_self_duplicate`           |
| Duplicada em Status terminal (16, 17 ou 19)             | 409  | `rf25_duplicate_terminal`       |
| Principal já é duplicada de outra                       | 409  | `rf25_primary_is_duplicate`     |
| Duplicada já é principal de outra                       | 409  | `rf25_duplicate_has_duplicates` |
| Duplicada já tem vínculo                                | 409  | `rf25_already_duplicate`        |
| Status 19 ausente/inativo/restrito/flags incompatíveis  | 409  | `rf25_status_unavailable`       |
| Linha ou custódia mudou entre a leitura e a gravação    | 409  | `rf25_concurrent_change`        |

O payload é estrito (`primaryProtocol` não vazio após `trim`; chaves extras
recusadas).

## Transação e Auditoria

Depois das validações iniciais, a operação abre uma única transação:

1. bloqueia as duas linhas de `requests` com `FOR NO KEY UPDATE` em ordem
   determinística por `request_id`;
2. relê o contexto e revalida Status, `closure_ref`, `reopen_ref`, custódia,
   invariantes e disponibilidade do Status 19;
3. insere o vínculo em `request_duplicates` com `created_by` do ator;
4. aplica a transição para o Status 19 por `applyStatusTransition`, fechando
   pausa aberta e suprimindo a projeção RF16;
5. grava `request.mark_duplicate` com `previous_value` igual ao nome do Status
   anterior e `new_value` JSON
   `{"status":"<nome vigente do 19>","primaryProtocol":"<protocolo>"}`;
   `note = null`, `ip_address` do ator e origem `admin` (origem administrativa)
   ou `internal`.

O trigger `enforce_request_status_audit` exige, na mesma transação, um evento
compatível ao entrar no Status 19: `request.mark_duplicate` (Marcação) ou
`request.triage` (conclusão da Triagem). Outros eventos e a ausência de
auditoria continuam recusados — defesa adicional contra `PATCH /status` ou SQL
direto. Não há Notificação pós-commit (o Status é interno).

## Leituras

- `GET /requests/{protocol}/internal`: inclui `duplicateOfProtocol` (`string |
null`) e `duplicateProtocols` (`string[]`, somente quando é principal,
  ordenado por `created_at`/id).
- `GET /requests/{protocol}/tracking` (público e autenticado): inclui
  `duplicateOfProtocol` na duplicada. A lista reversa **não** é exposta, para
  não revelar protocolos de terceiros ao Solicitante da principal.
- `GET /requests/{protocol}` (detalhe público) não muda.

## Fora do escopo

Alerta/detecção do RF16, desmarcação ou reversão, união de conteúdo/Conversa/
Anexos/Pendências, interface de Frontend, reabertura de Solicitação
concluída/cancelada para marcá-la como duplicada e a restauração do Status 19
como saída de Triagem (issue #351, documentada em [`triage.md`](triage.md)).
