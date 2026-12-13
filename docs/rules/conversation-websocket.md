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
  autorizado individualmente. A sessão, as Permissões e a custódia são
  revalidadas a cada assinatura **e antes de cada evento entregue**. Quem perde
  a custódia ou a Permissão de leitura sai daquela sala e recebe
  `request_not_found`; sessão desativada ou senha trocada encerram o socket com
  código `4401`.
- Origin: quando o cabeçalho `Origin` está presente, precisa estar na allowlist
  de `CORS_ORIGINS`; caso contrário o upgrade é recusado com `403`. Clientes
  fora do navegador podem omitir o cabeçalho.
- Limites: frames cliente→servidor de até 16 KiB (`maxPayload`); o servidor
  envia ping a cada 30 s e derruba conexões sem pong. O protocolo não aceita
  frames binários nem envio de Mensagem pelo socket; um frame binário recebe
  `invalid_message`.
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

Entrega e leitura são por Mensagem e do destinatário atual. Os eventos só são
publicados quando o estado realmente transiciona: `message.delivered` quando
`delivered_at` passa de nulo para preenchido, e `message.read` apenas quando o
checkpoint de leitura avança. Um `GET` que abre a Conversa registra e publica
entrega e, em seguida, leitura; repetir o `GET` não republica nada. O
`PUT /requests/:protocol/conversation/read` é o ato explícito de leitura e
publica apenas `message.read` (um id antigo não avança o checkpoint e não
reemite). `userId` identifica quem recebeu/leu. Outros leitores internos não
geram recibo. O evento é entregue a todas as conexões assinadas, inclusive às do
remetente, para atualizar entregue e lida nas múltiplas abas; o envio dos frames
preserva a ordem `delivered` antes de `read`.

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

## Erros do socket

- `invalid_message`: JSON inválido, tipo desconhecido, payload fora do schema ou
  frame binário. A assinatura atual é preservada.
- `request_not_found`: solicitação inexistente, fora da custódia ou com a
  Permissão de leitura revogada. A sala daquela solicitação é removida e a
  recusa entra na trilha de acesso negado.
- `not_subscribed`: evento efêmero enviado sem `subscribe`.
- `session_revoked`: token inválido/expirado, conta desativada ou senha trocada.
  O servidor envia o frame e fecha o socket com código `4401`; o cliente precisa
  autenticar de novo antes de reconectar.
- `internal_error`: falha inesperada ao validar a autorização ou processar o
  evento. O servidor registra a causa e mantém a conexão para nova tentativa.

```json
{ "type": "error", "code": "session_revoked", "message": "Token inválido ou expirado" }
{ "type": "error", "code": "internal_error", "message": "Não foi possível validar o acesso à Conversa." }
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
- A recusa de assinatura ou de entrega reutiliza a autorização de leitura do
  HTTP e entra na trilha de acesso negado (`request.access_denied`), como as
  demais rotas custodiais.
- “Digitando” não é auditado nem persistido. Leitura, entrega e Notificações
  também não entram na Auditoria.
- A UI/frontend não faz parte deste repositório; este documento é a fronteira.
