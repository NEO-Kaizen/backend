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
outros solicitantes. Alvo do RF21: o recorte público passa a mostrar o estado
externo, os anexos originais da solicitação, os anexos de pendências e a
Conversa; o recorte autenticado do Solicitante acrescenta os blocos do
formulário e as preferências de agendamento.

## Anexos

Alvo do RF21: o acompanhamento público passa a listar os anexos originais da
solicitação e os anexos de pendências, com nome, tipo, tamanho e origem. Até a
implementação, o recorte público continua sem anexos.

- O download usa a mesma prova de identidade do acompanhamento: protocolo +
  nome + e-mail, no modo `PUBLIC`. Sem identidade válida, a resposta é o mesmo
  erro genérico do acompanhamento.
- Os anexos da Conversa ficam na própria Conversa; não são duplicados no bloco
  de anexos da solicitação.
- Anexos de Mensagem removida desaparecem do acompanhamento e da Conversa, mas
  permanecem na Auditoria; o conteúdo original não é exposto publicamente.
- No modo `AUTHENTICATED`, a porta pública não existe; o Solicitante usa a
  sessão.
- O detalhe público legado por protocolo continua sem anexos e sem Conversa; o
  acesso completo exige a identidade.

## Conversa

Alvo do RF21: a Conversa passa a fazer parte do acompanhamento; o histórico é
visível ao Solicitante. Até a implementação, o acompanhamento continua sem
Conversa.

- A resposta do Solicitante nasce bloqueada; o Responsável libera. Enquanto
  bloqueada, o Solicitante lê o histórico e baixa anexos, mas não envia, edita
  ou exclui.
- O anônimo não recebe Notificação in-app; ele vê a Mensagem ao abrir ou pelo
  polling de 2s enquanto a Conversa está aberta e a aba visível. O polling pausa
  quando a aba fica oculta.
- O anônimo não tem “digitando”, confirmação de entrega ou de leitura.
- As Referências `#` só apontam para detalhes visíveis neste recorte.
- A Conversa é auditada; o acompanhamento mostra as Mensagens atuais e os
  marcadores, nunca o conteúdo original de uma Mensagem editada ou removida.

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
- O download de anexos usa a mesma identidade e o mesmo erro genérico do
  acompanhamento; não revela a existência do protocolo.
- O protocolo é gerado por FPE sobre o id interno; não é sequencial nem
  enumerável.
