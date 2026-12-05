# WebSocket da Conversa (RF21)

> **Status:** contrato de transporte da Conversa. O contrato HTTP continua em
> `src/docs/` e o artefato `docs/openapi.json`; este documento define apenas o
> protocolo do WebSocket, que não faz parte da OpenAPI. A decisão de transporte
> está no [ADR 0012](../adr/0012-tempo-real-da-conversa.md).

## Conexão

```text
ws://<host>/ws/conversation
```

- Autenticação: a mesma sessão do HTTP, pelo cookie `session_id` (JWT
  HttpOnly) enviado no upgrade. Sem sessão, o upgrade é recusado com HTTP `401`;
  um token de troca de senha (`scope = change_password`) também é recusado.
- Não existe WebSocket anônimo. O Solicitante anônimo usa o acompanhamento
  público com polling.
- A conexão pode assinar mais de uma solicitação, mas cada `subscribe` é
  autorizado individualmente. A autorização é refeita a cada assinatura com as
  Permissões vigentes e a custódia da solicitação.
- Múltiplas abas/dispositivos do mesmo usuário mantêm conexões independentes;
  a leitura é por usuário, não por conexão.

Depois de conectar, o cliente precisa assinar a Conversa. Antes disso, nenhum
evento da solicitação é entregue.

## Cliente → servidor

Todas as mensagens são JSON. Tipos desconhecidos ou payload inválido recebem
`error` e não mudam assinaturas.

```json
{ "type": "subscribe", "protocol": "MAAT-ABCD-EFGH" }
```

Assina a Conversa depois da autorização. A resposta é:

```json
{ "type": "subscribed", "protocol": "MAAT-ABCD-EFGH" }
```

Solicitação inexistente e solicitação fora da custódia/posse devolvem o mesmo
erro, sem assinar:

```json
{ "type": "error", "code": "request_not_found", "message": "Solicitação não encontrada" }
```

```json
{ "type": "unsubscribe", "protocol": "MAAT-ABCD-EFGH" }
```

Resposta: `{ "type": "unsubscribed", "protocol": "MAAT-ABCD-EFGH" }`.

```json
{ "type": "typing", "protocol": "MAAT-ABCD-EFGH" }
```

“Digitando” efêmero, sem persistência. O servidor propaga apenas para as outras
conexões assinadas na mesma solicitação e não devolve para as abas do próprio
autor. Só o Solicitante e o Responsável corrente emitem; leitores internos não
têm indicador. Presença online não faz parte do protocolo.

## Servidor → cliente

Eventos de conteúdo carregam a mesma projeção `ConversationMessage` do contrato
HTTP (`id`, `content`, `author`, `createdAt`, `editedAt`, `deletedAt`,
`deletedBy`, `attachments`, `references`).

```json
{ "type": "message.created", "protocol": "MAAT-ABCD-EFGH", "message": { "...": "..." } }
{ "type": "message.updated", "protocol": "MAAT-ABCD-EFGH", "message": { "...": "..." } }
{ "type": "message.deleted", "protocol": "MAAT-ABCD-EFGH", "message": { "...": "..." } }
```

- `message.created` é publicado depois do commit da Mensagem.
- `message.updated` reflete o estado atual; `editedAt` fica preenchido.
- `message.deleted` é o tombstone (`content: null`, `deletedAt`/`deletedBy`).

```json
{
  "type": "response.unlocked",
  "protocol": "MAAT-ABCD-EFGH",
  "state": { "responseLocked": false, "awaitingResponsible": false, "isTerminal": false },
  "message": { "content": "Resposta liberada", "author": { "kind": "system" } }
}
```

`response.locked` tem a mesma forma, com `state.responseLocked: true` e o
marcador “Resposta bloqueada”. O `message` é o marcador de sistema que também
entra no histórico.

```json
{
  "type": "message.delivered",
  "protocol": "MAAT-ABCD-EFGH",
  "messageIds": ["42", "43"],
  "userId": "7",
  "at": "2026-12-05T12:00:00.000Z"
}
```

```json
{
  "type": "message.read",
  "protocol": "MAAT-ABCD-EFGH",
  "messageIds": ["42", "43"],
  "userId": "7",
  "at": "2026-12-05T12:00:00.000Z"
}
```

Entrega e leitura são por Mensagem e do destinatário atual. Os eventos são
publicados quando o checkpoint avança (`GET /requests/:protocol/conversation` ou
`PUT /requests/:protocol/conversation/read`) e `userId` identifica quem leu.
Outros leitores internos não geram recibo. O evento é entregue a todas as
conexões assinadas, inclusive às do remetente, para atualizar enviada,
entregue e lida nas múltiplas abas.

```json
{
  "type": "typing",
  "protocol": "MAAT-ABCD-EFGH",
  "author": { "id": "3", "name": "Ana Triagem", "kind": "responsible" }
}
```

```json
{
  "type": "error",
  "code": "not_subscribed",
  "message": "Assine a Conversa antes de enviar eventos."
}
```

## Reconexão, ordem e deduplicação

- A Mensagem é persistida antes do broadcast; o WebSocket não é fonte de
  verdade e o envio continua por HTTP.
- A reconexão não tem replay no socket: o cliente refaz
  `GET /requests/:protocol/conversation` (com `cursor` quando precisar paginar)
  para buscar o que perdeu e junta com os eventos ao vivo.
- A ordem canônica é o `message.id` (crescente). Eventos de Mensagem carregam o
  `id`; o cliente ordena por ele.
- O cliente deduplica por `message.id`: a Mensagem pode chegar pela resposta
  HTTP, pelo evento e pelo histórico da reconexão.
- Os eventos de recibo usam `messageIds`; o cliente aplica por Mensagem e
  mantém o maior `deliveredAt`/`readAt` por destinatário.

## Dependência

O Node 24 traz o cliente WebSocket, mas não um servidor. A dependência
`ws` (runtime) implementa o servidor RFC 6455 sem build nativo; os testes usam
o mesmo pacote como cliente real.

## Operação

- Múltiplas instâncias exigem sticky sessions ou backplane no WebSocket, como já
  ocorre com o SSE do RF20. Sem isso, a conexão fica presa a uma instância e não
  vê eventos publicados em outra.
- O `GET /notifications/stream` (SSE) continua sendo o transporte das
  Notificações; o WebSocket da Conversa não o substitui.
- “Digitando” não é auditado nem persistido. Leitura, entrega e Notificações
  também não entram na Auditoria.
- A UI/frontend não faz parte deste repositório; este documento é a fronteira.
