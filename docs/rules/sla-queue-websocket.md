# WebSocket da fila de SLA (RF01)

> **Status:** contrato de transporte da fila RF01. A especificação HTTP da fila
> continua em `src/docs/` e no artefato `docs/openapi.json`; este documento
> define apenas o protocolo do WebSocket, que não faz parte da OpenAPI. A regra
> de negócio do monitoramento está em [`rf01.md`](rf01.md).

## Conexão

```text
ws://<host>/ws/sla-queue
Subprotocolo: sla-queue.v1
```

- O upgrade é roteado pelo mesmo servidor HTTP da Conversa. O caminho
  `/ws/conversation` continua atendido pelo WebSocket da Conversa, com o
  protocolo dela; os dois transportes coexistem e não compartilham salas.
- Autenticação: a mesma sessão do HTTP, pelo cookie `session_id` (JWT
  HttpOnly) enviado no upgrade. Sem sessão, o upgrade é recusado com HTTP
  `401`; token de troca de senha (`scope = change_password`) também é recusado.
- Autorização: exige `queue:read` com custódia `assigned` ou `all`. Não há
  gate por nome textual de Perfil: analistas ficam restritos pela custódia e
  gestores, administradores e visualizadores recebem conforme suas concessões
  efetivas. Sem a chave/custódia o upgrade é recusado com HTTP `403` e a recusa
  entra na trilha de acesso negado (`queue.access_denied`).
- O subprotocolo `sla-queue.v1` é obrigatório no upgrade; a ausência é
  recusada com HTTP `400`.
- Origin: quando o cabeçalho `Origin` está presente, precisa estar na
  allowlist de `CORS_ORIGINS`; caso contrário o upgrade é recusado com `403`.
  Clientes fora do navegador podem omitir o cabeçalho.
- Limites: frames cliente→servidor de até 16 KiB; ping do servidor a cada 30 s
  com derrubada de conexões sem pong. Frames binários recebem
  `mensagem_invalida`.
- Várias abas ou dispositivos do mesmo usuário mantêm conexões independentes.
  A confirmação é do destinatário (usuário), não de uma conexão isolada.

## Fonte da verdade e janela

O WebSocket **não recalcula SLA e não abre uma segunda janela de consolidação**.
Ele transporta a Comunicação Consolidada produzida pela janela fixa de 60 s já
existente (`consolidarComunicacao`) e persiste a posição por usuário e visão em
`sla_publication_state`.

- `janelaId` é o recibo estável da janela consolidada. Reconexões e retomadas
  reemitem o mesmo recibo; o cliente deduplica por ele.
- `protocolos` é a interseção entre as solicitações da janela e a custódia
  vigente de `queue:read` no momento da entrega. Uma solicitação fora da
  custódia nunca é anunciada.
- `pendentes` é a união das janelas entregues e ainda não confirmadas nesta
  conexão. `solicitacoesDistintas` conta protocolos únicos, nunca a soma das
  janelas.
- Ao conectar, o servidor relê as janelas pendentes do estado persistido. Não
  depende de mensagens voláteis: o que não foi confirmado volta na próxima
  conexão.
- A confirmação remove do estado persistido apenas as alterações daquele
  recibo, na mesma transação. Confirmar duas vezes é idempotente na resposta
  (`efetivada: false` na segunda) e não recria a pendência.

## Cliente → servidor

Todas as mensagens são JSON com `v: 1`. Tipo desconhecido, versão diferente,
payload fora do schema ou frame binário recebem `erro` e não alteram pendências.

```json
{ "v": 1, "tipo": "confirmacao", "janelaId": "<64 hex>" }
```

Confirma que o cliente sincronizou a janela. O recibo precisa ter sido
entregue a alguma conexão do mesmo destinatário.

```json
{ "v": 1, "tipo": "retomada" }
```

Pede a releitura do estado persistido. É útil depois de uma suspensão do
navegador; a resposta repete janelas pendentes e atualiza o recorte de custódia.

## Servidor → cliente

```json
{
  "v": 1,
  "tipo": "pronto",
  "custodia": "assigned",
  "pendentes": { "janelas": 0, "solicitacoesDistintas": 0, "protocolos": [] }
}
```

Primeiro frame após o upgrade. `custodia` é o escopo vigente no upgrade.

```json
{
  "v": 1,
  "tipo": "janela",
  "janelaId": "<64 hex>",
  "inicio": 1760000000000,
  "fim": 1760000060000,
  "protocolos": ["MAAT-ABCD-EFGH"],
  "solicitacoesDistintas": 1,
  "impacto": ["filtragem"],
  "global": true,
  "pendentes": { "janelas": 1, "solicitacoesDistintas": 1, "protocolos": ["MAAT-ABCD-EFGH"] }
}
```

- `inicio`/`fim` são época em milissegundos da janela de consolidação.
- `impacto` e `global` vêm da Comunicação Consolidada e permitem ao cliente
  decidir entre atualizar a página, reordenar ou refiltrar.
- `protocolos` já está filtrado por autorização e custódia.

```json
{
  "v": 1,
  "tipo": "confirmacao",
  "janelaId": "<64 hex>",
  "efetivada": true,
  "pendentes": { "janelas": 0, "solicitacoesDistintas": 0, "protocolos": [] }
}
```

Eco da confirmação para todas as conexões do destinatário. `efetivada` indica
se a remoção persistida ocorreu nesta chamada.

```json
{
  "v": 1,
  "tipo": "estado",
  "pendentes": { "janelas": 1, "solicitacoesDistintas": 1, "protocolos": ["MAAT-ABCD-EFGH"] }
}
```

Atualização do resumo sem uma janela nova, por exemplo quando a custódia
estreitou e uma pendência deixou de ser anunciável.

```json
{
  "v": 1,
  "tipo": "erro",
  "codigo": "mensagem_invalida",
  "mensagem": "Mensagem do WebSocket inválida."
}
```

## Erros e fechamento

- `mensagem_invalida`: JSON inválido, versão ou tipo desconhecido, payload fora
  do schema ou frame binário. A conexão e as pendências são preservadas.
- `sessao_encerrada`: token inválido/expirado, conta desativada, senha trocada
  ou troca de senha pendente. O servidor envia o frame e fecha com código
  `4401`.
- `acesso_revogado`: `queue:read` ou custódia válida deixou de existir. O
  servidor envia o frame e fecha com código `4403`.
- `interno`: falha inesperada ao validar ou processar. A conexão é preservada
  para nova tentativa.

## Reconexão, ordem e deduplicação

- O estado persistido é a fonte de verdade; o socket é transporte.
- O cliente deduplica por `janelaId` e mantém o conjunto de protocolos
  pendentes pela união de `pendentes.protocolos`, não pela soma das janelas.
- Uma janela só deve ser confirmada depois de o cliente aplicar a atualização
  (ou decidir que ela não altera a interação em curso).
- A custódia é reavaliada a cada entrega e a cada retomada. Perder o vínculo de
  uma solicitação remove o protocolo do resumo; a pendência persistida não é
  confirmada automaticamente.
- A ordem de entrega por conexão é serializada; janelas diferentes podem ser
  confirmadas fora de ordem, cada uma pelo seu recibo.

## Operação

- Múltiplas instâncias exigem sticky sessions ou backplane no WebSocket, como
  já ocorre com o SSE das Notificações e com o WebSocket da Conversa.
- A ligação operacional da fila fornece o destino de avisos ao transporte
  (`notify`) e chama `resume`/`release` no ciclo de vida da observação. O
  endpoint também retoma o estado persistido por conta própria ao conectar.
- O estado pendente em `sla_publication_state.progress` pode crescer enquanto não
  houver confirmação; não há política definitiva de retenção nem limpeza
  automática por tempo
  ([`../database/sla-publication-persistence.md`](../database/sla-publication-persistence.md)).
- Com ambas as flags desabilitadas, os runtimes correspondentes deixam de ser
  iniciados; a desativação não remove a borda WebSocket nem o estado persistido.
  O comportamento residual das interfaces nessa condição não foi certificado
  integralmente. A operação em múltiplas instâncias não foi testada.
- O frontend não faz parte deste repositório; `sla-queue.v1` é a fronteira do
  contrato.
