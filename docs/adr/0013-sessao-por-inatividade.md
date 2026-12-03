# Sessão por inatividade com store em processo

**Status:** aceito — 03/12/2026

A RF23 exige que o servidor encerre a sessão autenticada por inatividade, com
expiração deslizante e aviso prévio no frontend. Decidimos rastrear a última
atividade por `sid` em um **store em processo**, sem Redis e sem tabela de
sessão, mantendo o JWT stateless.

## Contexto

- A implantação é de **um processo por ambiente**, como registrado no ADR 0010.
- O JWT já carrega identidade, perfil e `password_changed_at`; a revogação por
  troca de senha continua sendo feita pelo token.
- O frontend precisa saber quando a sessão vence para exibir o aviso e conduzir
  a reautenticação; o relógio do navegador não é confiável.
- SSE de notificações e leituras de polling são chamadas automáticas: não podem
  manter a sessão viva.
- Store compartilhado/externo está fora do escopo desta entrega.

## Decisão

- O login emite um `sid` novo no JWT. Cada login tem janela própria; abas do
  mesmo navegador compartilham o cookie e, portanto, o mesmo `sid`.
- `src/modules/auth/auth.session.ts` mantém `Map<sid, lastActivityAt>` em
  processo. A expiração é deslizante:
  `expiresAt = lastActivityAt + SESSION_IDLE_TIMEOUT_SECONDS`.
- `authMiddleware` valida a sessão e, por padrão, renova a janela. Uma variante
  passiva (`nonRenewingAuthMiddleware`) apenas consulta; ela é usada nas
  leituras de notificações e no stream SSE.
- Sessão vencida responde `401` com `code: "session_expired"` e limpa o cookie.
  Cookie ausente, JWT inválido, conta inativa e revogação por senha respondem
  `code: "unauthenticated"`, preservando a distinção para o frontend.
- `GET /auth/me` publica `session: { idleTimeoutSeconds, warningBeforeSeconds,
expiresAt, serverTime }`; `POST /auth/session/touch` renova e devolve o mesmo
  bloco.
- Sessões expiradas permanecem como tombstone até `idleTimeout + validade do
JWT`; reenviar o cookie antigo não abre uma janela nova. O sweep é preguiçoso,
  disparado no registro de novas sessões.
- Um `sid` desconhecido abre a janela no instante da primeira requisição. Isso
  cobre reinício do processo e tokens emitidos em testes; não há tentativa de
  recuperar atividade de uma instância anterior.
- Logout remove o `sid` do store e limpa o cookie. O JWT não é revogado
  server-side — o replay continua limitado pela expiração natural e pela
  revogação por senha, como antes desta entrega.
- Uma conexão SSE aberta consulta o `sid` a cada heartbeat e é encerrada quando
  a janela vence; a reconexão recebe `401 session_expired`.
- Os call sites continuam atrás de funções pequenas (`renewSessionActivity`,
  `peekSessionActivity`, `registerSession`, `endSession`): trocar por um store
  compartilhado é substituir a implementação, não reescrever os controllers.

## Alternativas consideradas

- **Somente a expiração do JWT**: simples e stateless, mas não implementa
  inatividade, aviso prévio nem sliding expiration.
- **Store compartilhado (Redis ou `LISTEN/NOTIFY`)**: necessário com mais de uma
  instância; adiciona serviço, provisionamento, configuração e um novo modo de
  falha sem ganho na implantação atual.
- **Tabela de sessão no PostgreSQL**: daria durabilidade e inspeção, mas
  adicionaria escrita/leitura por requisição e transação ao caminho de
  autenticação. O estado é efêmero por natureza; o banco não é a fonte certa.
- **Sessão opaca no servidor com cookie não-JWT**: resolveria revogação e
  atividade no mesmo lugar, mas exigiria trocar todo o regime de autenticação
  atual e o contrato do frontend.

## Consequências

- Reiniciar o processo zera a atividade: a primeira requisição de um `sid`
  desconhecido abre uma janela nova. Sessões ativas sobrevivem ao restart pelo
  JWT, mas com o prazo recalculado.
- A solução vale para uma instância. Com múltiplas instâncias, o store precisa
  ser compartilhado, ou cada instância aplicará sua própria janela.
- Tokens emitidos antes do deploy não têm `sid` e passam a responder
  `unauthenticated`; o deploy exige novo login.
- Não há escrita no banco por requisição autenticada; o custo é memória
  proporcional ao número de logins ativos, limitado pelo sweep de tombstones.
- O frontend passa a depender de `session` em `/auth/me` e do código
  `session_expired` para separar saída por inatividade de falha de autenticação.
- Replay de um JWT após logout continua possível até a expiração natural ou a
  próxima troca de senha. Revogação server-side de logout fica para uma entrega
  com store compartilhado.
