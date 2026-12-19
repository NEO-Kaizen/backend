# Trilha de auditoria

A auditoria registra as ações administrativas e de negócio. A Linha do tempo interna e
as telas de auditoria derivam dela.

## Invariantes

- A tabela é **append-only**: não há `UPDATE`, `DELETE` nem `TRUNCATE`.
- Cada evento é gravado na **mesma transação** da mudança de estado; se a
  transação falhar, nem o estado nem o evento existem.
- `note` é a justificativa **interna**; o retorno ao solicitante é um snapshot
  separado e nunca é concatenado à nota.
- Linhas antigas sem ator após `SET NULL` legado são indistinguíveis de ações de
  sistema na leitura.

### Exceção de migration

A migration `20261206120000_add_conversation_audit_protocol_and_hash.js`
faz um backfill **one-time** de `audit_history.request_protocol` para os eventos
da Conversa já existentes. Ela desliga o trigger append-only apenas dentro da
própria transação, grava somente o vínculo derivado e recria o trigger no
`finally`. É a exceção registrada no espírito do
[ADR 0008](../adr/0008-migrations-de-dados-sem-rollback.md): não é padrão para
migrations novas e não reescreve conteúdo, valores anteriores/novos ou atores.

## Catálogo

Os nomes das entidades e os valores de ação vigentes estão definidos na
[OpenAPI](../openapi.json). A fundação da Política de SLA (#293) acrescenta
`sla_policy` (`create`, `activate`), `sla_calendar` (`update`), `sla_holiday`
(`create`, `remove`) e `sla_alert_rule` (`update`); a exportação XLSX adiciona
`report` (`export_queue`, `export_audit_logs`); os Conectores (RF31) acrescentam
`connector` (`configure`, `credential_update`, `activate`, `deactivate`, `test`,
`reprocess`).

Entidade nova exige atualização do catálogo em código **e** do `CHECK` do banco
no mesmo PR.

## Transições de Status

- Toda mudança de Status e seu evento de auditoria são gravados na mesma
  transação. Uma tentativa negada não altera o Status.
- Uma constraint trigger exige, no commit, exatamente um evento de auditoria
  correspondente a cada mudança real de `requests.status_id` na mesma
  transação. Ao entrar no Status 19 (`Duplicada`), o evento precisa ser
  `request.mark_duplicate` (Marcação RF25) ou `request.triage` (conclusão da
  Triagem).
- A Marcação de duplicidade (RF25) usa a ação dedicada
  `request.mark_duplicate`, com `previous_value` do Status anterior e
  `new_value` JSON `{"status":"<nome vigente do 19>","primaryProtocol":"<protocolo>"}`.
- Transições automáticas usam origem de sistema; ações humanas usam o ator da
  sessão.

## Origens

- Na listagem/detalhe, `actor.kind` é `user` quando há `user_id`,
  `requester` para a ação anônima do Solicitante (sem conta, origem
  `requester`) e `system` nas ações sem ator humano.
- `self` — ação do próprio usuário no autoatendimento.
- `admin` — ação de Administrador.
- `system` — ação automática (RN-010, transição de pendência, liberação de
  responsável).
- `requester`, `manual`, `internal` — conforme o fluxo que originou a ação.

## Conteúdo da Conversa

- A criação, a edição, a exclusão e a moderação de Mensagem gravam evento em
  `audit_history` na mesma transação da mudança de estado.
- O evento guarda um snapshot canônico com identificador da Mensagem, autor,
  texto, metadados dos anexos e Referências. Na criação, o snapshot vai em
  `new_value`; na edição, o antes e o depois; na exclusão ou moderação, o
  original vai em `previous_value`.
- A liberação e o bloqueio da resposta gravam `conversation.unlock` e
  `conversation.lock`, com o estado anterior e o novo.
- O binário dos anexos não entra no evento: ele permanece no armazenamento
  privado, e o snapshot guarda os metadados (incluindo o hash SHA-256) e o
  vínculo para o download de auditoria.
- Os eventos da Conversa guardam `request_protocol` para a consulta por
  solicitação. O anexo original é baixado por
  `GET /audit-history/:id/attachments/:attachmentId`, com `audit:read` +
  Custódia, e o evento só serve o UUID que aparece no seu snapshot.
- A exclusão na Conversa é lógica: a linha da Mensagem e o anexo permanecem, mas
  a Conversa e o acompanhamento público não devolvem o conteúdo removido.
- Leitura, entrega, “digitando” e Notificações não geram evento de Auditoria.
- A Auditoria da Conversa é interna: o Solicitante não lê. O acesso usa
  `audit:read` + custódia, sem chave nova.
- Em `assigned`, a **listagem** dos eventos da Conversa usa a fase ativa:
  o designado do mapeamento corrente ou, sem ele, o Responsável da triagem
  (`mapping_assignee_user_id ?? responsible_user_id`). O **detalhe** e o
  **download do anexo** mantêm a regra de `audit:read` da tabela do RBAC —
  Responsável da triagem **ou** do mapeamento corrente. A diferença é
  intencional: a listagem acompanha quem controla a Conversa agora, enquanto
  a prova do evento continua acessível aos dois vínculos.

## Reconstrução de tempo por Status

A reconstrução falha se a trilha for inválida ou não terminar no Status atual
persistido. As regras de domínio estão em
[`status-time.md`](status-time.md); o formato e o acesso estão na
[OpenAPI](../openapi.json).

- A listagem administrativa exige `audit:read`; a Linha do tempo de uma
  solicitação exige `request:read` + Custódia do Responsável da triagem **ou**
  do Designado do mapeamento corrente.
- A listagem administrativa filtra por entidade e por solicitação; a trilha por
  protocolo inclui os eventos da Conversa.
- A listagem é ordenada do evento mais recente para o mais antigo por padrão;
  `order=asc` inverte a ordem. Em ambos os casos o desempate é por `audit_id`.
- A listagem aceita ainda os filtros `from`/`to` (dias inclusivos em
  `America/Sao_Paulo`), `user`, `actionType` e `search`, aplicados também ao
  total e à exportação.
- Respostas administrativas não devem ser armazenadas por navegador ou
  intermediários.

## Privacidade

- Não grave senhas, tokens ou PII desnecessária nos valores anterior/novo.
- Em troca/redefinição de senha, o hash nunca é registrado.
- Mensagens de erro não revelam existência de recurso de terceiros.
- O conteúdo da Conversa é texto livre e pode conter PII; nunca é replicado em
  Notificação, log ou resposta pública.
- A retenção segue a Auditoria; a exclusão na Conversa é lógica e não apaga o
  original.
