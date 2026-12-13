# Inatividade da sessão (RF23)

A sessão autenticada tem uma janela de inatividade imposta pelo servidor. O
frontend antecipa o aviso, mas a decisão de expirar é sempre do backend.

A decisão arquitetural do store em processo está no
[ADR 0013](../adr/0013-inatividade-da-sessao.md).

O formato do fio — campos, códigos e status — vive na especificação OpenAPI
(`src/docs/`). Este documento registra o comportamento que a OpenAPI não
expressa.

## Janela

- `SESSION_IDLE_TIMEOUT_SECONDS` (default `1800`) define a janela.
- `SESSION_WARNING_BEFORE_SECONDS` (default `60`) é a antecedência do aviso e
  precisa ser menor que a janela; o boot falha se a configuração for inválida.
- A expiração é deslizante: `expiresAt = lastActivityAt + idleTimeout`. Cada
  requisição que conta como atividade move o prazo para `agora + timeout`.
- A sessão expira em `agora >= expiresAt`; o limite é exclusivo (no instante
  exato do vencimento já não há mais sessão).

## Identidade da sessão

- Cada login (inclusive o token temporário de troca de senha) emite um `sid`
  novo, embutido no JWT.
- O `sid` é a chave do rastreamento. Duas abas do mesmo navegador compartilham
  o mesmo cookie e, portanto, a mesma janela; logins em dispositivos ou
  navegadores diferentes têm `sid` e janelas independentes.
- O `sid` não é exposto ao cliente fora do JWT assinado.
- Tokens emitidos antes desta entrega não têm `sid` e passam a responder
  `unauthenticated`; o deploy exige um novo login.

## O que renova

- As requisições de domínio autenticadas renovam por padrão.
- `GET /auth/me` é **passivo**: publica a janela vigente sem deslocá-la. Um
  cliente que consulta a sessão em navegação ou polling não mantém a sessão
  viva.
- **Não renovam**: a consulta `/auth/me` e as leituras de notificações —
  listagem, contador de não lidas e stream SSE. Elas continuam validando a
  sessão e respondem `401 session_expired` quando a janela já venceu, mas não
  deslocam o prazo.
- Requisições recusadas (conta inativa, token revogado, troca de senha
  pendente) não renovam.
- `POST /auth/session/touch` existe para o frontend registrar atividade do
  usuário sem outra operação de domínio.

## Expiração e erros

- Sem cookie, token inválido, conta/perfil inativo ou token revogado por troca
  de senha: `401` com `code: "unauthenticated"`.
- Janela de inatividade vencida: `401` com `code: "session_expired"` e cookie
  de sessão invalidado no navegador.
- Os dois códigos são distintos: o frontend trata `session_expired` como saída
  por inatividade e mantém o fluxo de login para `unauthenticated`.
- Depois de expirada, a sessão continua expirada para o mesmo `sid`; reenviar o
  cookie antigo não abre uma janela nova.
- Uma conexão SSE já aberta não é encerrada pelo servidor ao expirar; ela deixa
  de ser renovada e a próxima requisição autenticada responde
  `401 session_expired`.
- `POST /auth/session/touch` devolve o bloco `session` na raiz; `GET /auth/me`
  devolve os dados do usuário com o mesmo bloco aninhado em `session`.

## Store em processo

- A atividade vive em um `Map` no processo, por `sid`. Não há store externo
  nesta entrega.
- Reiniciar o processo zera o store: a primeira requisição de um `sid`
  desconhecido abre uma janela nova. Sessões ativas sobrevivem ao restart pelo
  JWT, mas com a janela recalculada a partir da primeira requisição.
- Sessões expiradas permanecem como tombstone até um sweep de retenção
  (`idleTimeout + validade do JWT`) para impedir replay.
- Logout limpa o cookie. Não há revogação server-side do JWT nesta entrega; um
  replay do token continua limitado pela expiração natural e pela revogação por
  senha, como antes desta entrega.
