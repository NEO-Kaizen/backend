# Acesso público e acompanhamento do solicitante

## Modo de acesso

- **`PUBLIC`** — o formulário e o acompanhamento aceitam solicitante sem conta.
- **`AUTHENTICATED`** — o fluxo público é fechado: listagem, detalhe público e
  criação de solicitação exigem sessão.

O acompanhamento aplica a própria checagem de modo; a verificação de identidade
responde indisponível em `AUTHENTICATED`. A exceção é o detalhe público antigo,
que em `PUBLIC` aceita apenas o protocolo por compatibilidade.

Um cookie de sessão inválido, expirado ou revogado é tratado como ausência de
sessão no modo `PUBLIC`: o cookie é descartado na resposta e a rota segue pelo
fluxo público. Isso evita que uma sessão antiga (por exemplo, após troca de
senha ou rotação de segredo) bloqueie a criação ou o acompanhamento anônimo.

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
outros solicitantes. O recorte público mostra apenas o estado externo; o recorte
autenticado do Solicitante acrescenta os blocos do formulário e anexos.

## Anti-enumeração

- Identidade inválida não distingue “protocolo inexistente” de “dados
  divergentes”.
- A listagem por e-mail só devolve as solicitações do e-mail informado ou da
  sessão.
- O protocolo é gerado por FPE sobre o id interno; não é sequencial nem
  enumerável.
