# Acesso público e acompanhamento do solicitante

## Modo de acesso

- **`PUBLIC`** — o formulário e o acompanhamento aceitam solicitante sem conta.
- **`AUTHENTICATED`** — o fluxo público é fechado: listagem, detalhe público e
  criação de solicitação exigem sessão.

O acompanhamento aplica a própria checagem de modo; a verificação de identidade
responde indisponível em `AUTHENTICATED`. A exceção é o detalhe público antigo,
que em `PUBLIC` aceita apenas o protocolo por compatibilidade.

> **Dívida:** as rotas de pendências não consultam o modo. Em `AUTHENTICATED`,
> uma identidade pública previamente validada ainda consegue listar, responder e
> anexar pendências. Ver [`README.md`](README.md).

## Identidade pública

O solicitante comprova identidade com **protocolo + nome + e-mail**, sem criar
sessão e sem receber JWT ou cookie novo.

- A comparação normaliza o nome (trim, minúsculas, sem acentos) e o e-mail
  (trim, minúsculas); o protocolo precisa ser idêntico ao da URL.
- Divergência, ausência ou solicitação inexistente respondem o mesmo erro
  genérico, sem revelar qual campo divergiu nem se o protocolo existe.
- A verificação tem rate-limit; todas as tentativas contam.
- O backend revalida a identidade a cada chamada e não confia na validade
  guardada pelo cliente. A TTL é responsabilidade do frontend.

## Dual-auth e Posse

- **Acompanhamento:** a Posse é o vínculo `requests.requester_user_id`; em
  solicitações legadas sem vínculo, compara o e-mail normalizado. Sessão de
  perfil interno é recusada. Em `AUTHENTICATED`, sem sessão do Solicitante
  também é recusado.
- **Pendências:** a Posse segue a mesma regra do acompanhamento — vínculo por
  `requests.requester_user_id`; em solicitações legadas sem vínculo, compara
  nome e e-mail da conta. Sessão interna passa sem checagem de custódia; sem
  cookie, exige identidade pública validada.

## Recorte do acompanhamento

O acompanhamento nunca inclui triagem, priorização, notas internas ou dados de
outros solicitantes. O recorte público mostra o estado externo, os anexos
originais da solicitação, os anexos de Pendências e a Conversa; o recorte
autenticado do Solicitante acrescenta os blocos do formulário e as preferências
de agendamento. A Conversa é lida por `GET /requests/:protocol/conversation` e
respondida por `POST /requests/:protocol/conversation/messages`, com a mesma
prova de identidade do acompanhamento.

## Anexos

O acompanhamento lista os anexos originais da solicitação e os anexos de
Pendências.

- O download usa a mesma prova de identidade do acompanhamento: protocolo +
  nome + e-mail, no modo `PUBLIC`. Sem identidade válida, a resposta é o mesmo
  erro genérico do acompanhamento.
- A sessão interna usa `request:read` + Custódia do Responsável corrente; o
  Solicitante autenticado usa `request:track` em `own` sobre a própria
  solicitação.
- O download público aplica o mesmo limite de tentativas de identidade do
  acompanhamento; falhas contam e downloads legítimos não são bloqueados.
- Os anexos da Conversa ficam na própria Conversa; não são duplicados no bloco
  de anexos da solicitação.
- Anexos de Mensagem removida desaparecem do acompanhamento e da Conversa, mas
  permanecem na Auditoria; o conteúdo original não é exposto publicamente.
- No modo `AUTHENTICATED`, a porta pública não existe; o Solicitante usa a
  sessão.
- O detalhe público legado por protocolo continua sem anexos e sem Conversa; o
  acesso completo exige a identidade.

## Conversa

A Conversa faz parte do acompanhamento; o histórico é visível ao Solicitante.

- `GET /requests/:protocol/conversation` aceita sessão ou a identidade pública
  (protocolo + nome + e-mail) no modo `PUBLIC`. O anônimo lê o histórico com
  `unread` zerado e `receipts` vazio; não há checkpoint persistente.
- `POST /requests/:protocol/conversation/messages` responde com a mesma prova de
  identidade, somente quando a resposta está liberada. Bloqueado é somente
  leitura.
- Para o polling, a resposta traz `pollCursor` (cursor da Mensagem mais nova) e
  `GET ...?after=<pollCursor>` devolve só as Mensagens posteriores, em ordem
  cronológica. O frontend polla a cada 2s com a aba visível e pausa quando ela
  fica oculta; o backend não implementa o timer.
- O anônimo não recebe Notificação in-app; ele vê a Mensagem ao abrir ou pelo
  polling. O Responsável recebe a Notificação da Mensagem anônima, sem o texto.
- O anônimo não tem “digitando”, confirmação de entrega ou de leitura.
- As Referências `#` só apontam para detalhes visíveis neste recorte.
- A Conversa é auditada; o acompanhamento mostra as Mensagens atuais e os
  marcadores, nunca o conteúdo original de uma Mensagem editada ou removida nem
  a Auditoria.

A exceção é a seção "Possíveis duplicidades" (issue #211): ela só aparece
quando o Alerta retorna `high`, mostra até 3 itens públicos de outras
Solicitações, sem Protocolo nem dados internos, e segue o padrão de seção
recolhível das demais. Regras em
[`duplicate-detection.md`](duplicate-detection.md).

## Anti-enumeração

- Identidade inválida não distingue “protocolo inexistente” de “dados
  divergentes”.
- A listagem por e-mail só devolve as solicitações do e-mail informado ou da
  sessão.
- O download de anexos e a Conversa usam a mesma identidade e o mesmo erro
  genérico do acompanhamento; não revelam a existência do protocolo.
- O protocolo é gerado por FPE sobre o id interno; não é sequencial nem
  enumerável.
