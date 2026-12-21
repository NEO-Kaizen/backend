# Notificações

Plataforma de notificações in-app com entrega em tempo real por SSE. O banco é a
fonte de verdade; o stream é apenas transporte. A meta de entrega é de até 5
segundos após o commit.

## Modelo

- **Notificação** — projeção por destinatário, criada na mesma transação do
  evento de negócio.
- **Evento** — união discriminada validada na emissão. A v1 cobre mudança de
  Status, ciclo de Pendência, Agendamento do Mapeamento e Designação de
  Responsável; o RF21 acrescenta os eventos da Conversa.
- **Payload** — allowlist do evento. Nunca carrega mensagem técnica, scores,
  notas internas, campos de triagem ou o texto da Mensagem da Conversa.
- **Canal** — in-app e e-mail gravam na transação; o e-mail grava uma _Operação durável_ e envia depois do commit (RF31). O alerta operacional `connector_failed` persiste primeiro `alert_pending`/`alert_reason` com o estado terminal e cria as notificações em transação separada e recuperável, sem reverter a tentativa terminal.
- **Allowlist** — o Payload é validado na emissão e novamente na porta do canal de e-mail, inclusive no enfileiramento anônimo.
- **Idempotência** — a chave é `evento:destinatário`; repetir a emissão não
  duplica a linha.
- **Audiência** — o ator nunca recebe notificação da própria ação. O destinatário
  depende do Evento; na Conversa é o solicitante autenticado ou o Responsável
  corrente.

## Eventos e audiência

| Evento                                                                      | Destinatário                                                                             | Payload                                                    |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `status_changed`                                                            | solicitante autenticado                                                                  | tipo, protocolo, título, novo Status público               |
| `pending_item_created` / `pending_item_reopened` / `pending_item_validated` | solicitante autenticado                                                                  | tipo, protocolo, título                                    |
| `pending_item_responded`                                                    | Responsável da solicitação                                                               | tipo, protocolo, título                                    |
| `pending_item_responded_unassigned`                                         | Administradores ativos                                                                   | tipo, protocolo, título, aviso "sem responsável designado" |
| `mapping_scheduled`                                                         | solicitante autenticado + Responsável do Mapeamento (`requests.mapping_professional_id`) | tipo, protocolo, título, data/hora do Agendamento          |
| `responsible_assigned`                                                      | analista designado                                                                       | tipo, protocolo, título, categoria, Status atual           |

### `status_changed`

- Emitido na troca direta de status ou no veredito da Triagem, na mesma transação
  da mudança e da auditoria.
- Só notifica quando o destino é público e não restrito.
- Transições para Status interno ou restrito não geram notificação.
- Solicitação sem solicitante autenticado não gera notificação in-app na v1.

### Ciclo de Pendência

- Criação, reabertura e validação notificam o solicitante autenticado.
- Resposta notifica o Responsável; sem Responsável, notifica os Administradores
  ativos com aviso explícito.
- Dominós de Status que acompanham a Pendência não geram Evento próprio.

### `mapping_scheduled`

- Emitido na conclusão do Mapeamento para `Mapeamento agendado` (Status 6).
- Rascunho não emite; reagendamento é nova conclusão, com nova `eventKey` e nova
  data/hora no Payload.
- A audiência usa o estado persistido depois das escritas da mesma transação:
  o Responsável do Mapeamento (`requests.mapping_professional_id`) é principal;
  o executor do mapeamento (`mappings.professional_id`) é fallback documentado
  quando não há esse vínculo. Designação e conclusão no mesmo `PUT`, ou criação
  herdando responsável, notificam o destinatário correto.
- Se a transação falhar, nem o Agendamento nem a Notificação são gravados.

### `responsible_assigned`

- Emitido na Designação nas rotas interna e legada, respeitando a exclusividade
  triagem ↔ mapeamento.
- Sem troca de designado não há Notificação duplicada; na troca de papel do
  mesmo analista a exclusividade apenas move o vínculo, sem novo Evento.
- O Status no Payload é o pós-RN-010 quando a Designação avança a solicitação.

## Eventos da Conversa (RF21)

A Conversa usa a mesma plataforma de Notificação, mas os eventos abaixo são o
alvo do RF21 e dependem da extensão da união de Eventos. O Payload é um
ponteiro; nunca carrega o texto da Mensagem.

| Evento                                          | Destinatário                                                  | Payload                        |
| ----------------------------------------------- | ------------------------------------------------------------- | ------------------------------ |
| `conversation_unlocked` / `conversation_locked` | solicitante autenticado                                       | tipo, protocolo, título, ator  |
| `conversation_message_from_responsible`         | solicitante autenticado, inclusive com resposta bloqueada     | tipo, protocolo, título, autor |
| `conversation_message_from_requester`           | Responsável corrente; sem Responsável, Administradores ativos | tipo, protocolo, título, autor |

- Emitidos na mesma transação da Mensagem ou da liberação/bloqueio.
- O ator nunca recebe a própria ação.
- O solicitante anônimo não recebe Notificação in-app; vê ao abrir. Pelo RF31,
  recebe no e-mail declarado os eventos públicos destinados ao Solicitante, com
  o mesmo Payload da allowlist — nunca texto de Mensagem. A Mensagem anônima
  notifica o Responsável com `actor.id: anonymous` e o nome do snapshot; o texto
  nunca entra no Payload.
- A Mensagem do Responsável notifica mesmo com a resposta bloqueada; a
  Notificação não promete resposta.
- Sem Responsável, a Mensagem do Solicitante cai nos Administradores ativos. O
  gate atual responde 409 antes da designação, então esse fallback é defesa
  para estados futuros e não tem cenário HTTP válido hoje.
- Não há Notificação para edição, exclusão, Referência `#`, leitura ou
  auditoria.
- Ao abrir a Conversa (`GET`) ou registrar a leitura
  (`PUT /requests/:protocol/conversation/read`), as Notificações até o
  checkpoint efetivo são marcadas como lidas. Checkpoint antigo (retry/outra
  aba) ou cursor antigo não marca Notificação de Mensagem posterior. Se a
  Conversa está aberta e visível, não há toast, mas a Notificação é criada.

## Leitura

- A listagem é da mais recente para a mais antiga.
- Marcar como lida é idempotente e devolve o instante original.
- Notificação de outro usuário responde como inexistente, sem revelar
  existência.
- Marcar em massa atinge apenas as notificações do usuário autenticado.
- A leitura da Conversa marca as Notificações correspondentes como lidas; o
  Centro de Não Lidas mantém o registro.

## Stream SSE

- O destinatário é sempre o usuário autenticado; nenhuma rota aceita destinatário
  no payload.
- A Conversa usa WebSocket próprio para o conteúdo em tempo real; o Stream SSE
  continua sendo o transporte das Notificações.
- A reconexão reenvia notificações posteriores à âncora, em ordem cronológica; a
  âncora precisa pertencer ao usuário.
- Eventos ao vivo são enfileirados durante o replay para não se perderem entre a
  consulta e a assinatura.
- O cliente deduplica por id.

## Fora de escopo da v1

- WebSocket para Notificações; a Conversa usa WebSocket próprio no RF21.
- Poda/retenção automática e auditoria de leitura.

## Canal de e-mail (RF31)

- O e-mail consome os mesmos Eventos e audiências da Matriz. Não cria Evento
  nem audiência novos; a única extensão é o Solicitante anônimo nos eventos
  públicos a ele destinados.
- Dentro da transação, o canal grava uma Operação durável por evento×destinatário
  (chave `email:<eventKey>:<destinatário>`; anônimo: `email:<eventKey>:anonymous`).
  Entregas são em lote (`whereIn` + insert agrupado), sem N+1. Nenhum SMTP é
  chamado na transação.
- `connector_failed` é o Evento de Notificação in-app do alerta operacional;
  seu Payload é somente `connector`, `reason` e `operationId`.
- Template único: cor primária da Aparência clara, logo só por URL absoluta
  http(s) aprovada no spike; sem logo, nome da plataforma em texto.
- Falha transitória reenvia em 1/5/15 min (1 + 3); falha permanente não reenvia;
  esgotada, a operação fica pendente e reprocessável, sem falso sucesso.
- Esgotamento/credencial inválida gera Notificação in-app `connector_failed`
  uma vez por operação aos detentores de `connector:manage`.

## Persistência e contrato

Ver
[`docs/database/notifications-persistence.md`](../database/notifications-persistence.md).
O contrato HTTP é a especificação OpenAPI em `src/docs/`, servida em
`GET /api-docs` em desenvolvimento.

## Acesso

As rotas de `/notifications` são autoatendimento: exigem sessão e operam apenas
sobre as Notificações do próprio usuário. Não há chave no catálogo RBAC — o
destinatário é sempre o ator da sessão, como em `GET /users/me`. Nenhum id de
destinatário é aceito do cliente.
