# Notificações

Plataforma de notificações in-app com entrega em tempo real por SSE. O banco é a
fonte de verdade; o stream é apenas transporte. A meta de entrega é de até 5
segundos após o commit.

## Modelo

- **Notificação** — projeção por destinatário, criada na mesma transação do
  evento de negócio.
- **Evento** — união discriminada validada na emissão; a v1 atual tem apenas
  `status_changed`. O RF21 acrescenta os eventos da Conversa.
- **Payload** — allowlist do evento. Nunca carrega mensagem técnica, scores,
  notas internas, campos de triagem ou o texto da Mensagem da Conversa.
- **Canal** — o canal in-app grava na transação; e-mail será outra implementação.
- **Idempotência** — a chave é `evento:destinatário`; repetir a emissão não
  duplica a linha.
- **Audiência** — o ator nunca recebe notificação da própria ação. O destinatário
  depende do Evento: na v1 atual de `status_changed` é o solicitante vinculado;
  na Conversa é o solicitante autenticado ou o Responsável corrente.

## Evento `status_changed`

- Emitido na troca direta de status, na mesma transação da mudança e da
  auditoria.
- Só notifica quando o destino é público e não restrito.
- Transições para Status interno ou restrito não geram notificação.
- Solicitação sem solicitante autenticado não gera notificação in-app na v1.
- Se a transação falhar, nem o Status nem a notificação são gravados.
- Após o commit, a Notificação é publicada no emissor tipado.

> Triagem e mapeamento não emitem notificação, mesmo quando o destino é público.

## Eventos da Conversa (RF21)

A Conversa usa a mesma plataforma de Notificação, mas os eventos abaixo são o
alvo do RF21 e dependem da extensão da união de Eventos; a v1 atual da
plataforma cobre apenas `status_changed`. O Payload é um ponteiro; nunca carrega
o texto da Mensagem.

| Evento                                          | Destinatário                                                  | Payload                        |
| ----------------------------------------------- | ------------------------------------------------------------- | ------------------------------ |
| `conversation_unlocked` / `conversation_locked` | solicitante autenticado                                       | tipo, protocolo, título, ator  |
| `conversation_message_from_responsible`         | solicitante autenticado, inclusive com resposta bloqueada     | tipo, protocolo, título, autor |
| `conversation_message_from_requester`           | Responsável corrente; sem Responsável, Administradores ativos | tipo, protocolo, título, autor |

- Emitidos na mesma transação da Mensagem ou da liberação/bloqueio.
- O ator nunca recebe a própria ação.
- O solicitante anônimo não recebe Notificação in-app; vê ao abrir. E-mail é
  RF31.
- A Mensagem do Responsável notifica mesmo com a resposta bloqueada; a
  Notificação não promete resposta.
- Não há Notificação para edição, exclusão, Referência `#`, leitura ou
  auditoria.
- Ao abrir a Conversa, as Notificações correspondentes são marcadas como lidas.
  Se a Conversa está aberta e visível, não há toast, mas a Notificação é criada.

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

- Notificações de pendência, mapeamento e designação; os eventos da Conversa
  são o alvo do RF21 e dependem da extensão da plataforma.
- Canal de e-mail.
- WebSocket para Notificações; a Conversa usa WebSocket próprio no RF21.
- Outbox durável, poda/retenção automática e auditoria de leitura.

## Persistência

Ver
[`docs/database/notifications-persistence.md`](../database/notifications-persistence.md).
