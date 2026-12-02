# Conversa auditável

**Status:** aceito — 02/12/2026

O RF21 permite editar e excluir Mensagens da Conversa. A primeira versão deste
ADR (01/12/2026) concluiu que a Conversa ficaria **fora da auditoria** e que
texto e anexos removidos seriam descartados. A revisão do PR #243 questionou o
descarte: ele quebra o padrão do restante da aplicação, que não exclui registros
e mantém a trilha de auditoria append-only. Revimos a decisão: **toda Mensagem é
auditável**, o conteúdo original fica na Auditoria e a Conversa mostra apenas o
estado atual ou o marcador.

## Contexto

- A Conversa é uma thread livre entre Solicitante e Responsável, separada da
  Pendência e da Nota interna.
- O RF21 pede edição e exclusão; o critério de aceite fala em histórico
  persistido.
- A Auditoria existente é imutável e usada para rastrear mudanças de solicitação,
  triagem, mapeamento, pendências, contas e configuração. Ela não apaga linhas e
  é a fonte de prova para disputas e auditoria interna.
- Levar texto livre e anexos para a Auditoria amplia a exposição de PII; a
  decisão aceita esse custo com acesso restrito a `audit:read`.
- Exclusão definitiva por pedido LGPD não cabe no fluxo da Conversa: a trilha é
  append-only e o apagamento é um processo legal separado.

## Decisão

- A Conversa grava eventos em `audit_history` na mesma transação da mudança:
  `conversation_message.create`, `edit`, `delete` e `moderate`; e
  `conversation.unlock`/`lock` para a liberação e o bloqueio da resposta.
- Cada evento guarda um snapshot canônico do conteúdo: identificador da
  Mensagem, autor, texto, metadados dos anexos e Referências. Na criação, o
  snapshot vai em `new_value`; na edição, o antes e o depois; na exclusão ou
  moderação, o original vai em `previous_value`.
- Os bytes dos anexos permanecem no armazenamento privado. Anexo removido ou
  substituído sai da Conversa, do acompanhamento público e do limite global, mas
  continua disponível para a Auditoria por rota autorizada com `audit:read` e
  custódia.
- A Mensagem é preservada logicamente; a Conversa não devolve o conteúdo de uma
  Mensagem removida. O original é recuperável apenas pela Auditoria.
- A Auditoria da Conversa é lida pela trilha existente, filtrada por solicitação,
  com `audit:read` + custódia. Não há aba/tela dedicada nesta RF; o Solicitante
  não lê a Auditoria.
- Leitura, entrega, “digitando” e Notificações não entram na Auditoria.
- A Conversa continua fora da Linha do tempo interna, da busca da fila, do PDF e
  do BI.

## Alternativas consideradas

- **Manter a Conversa fora da Auditoria:** preservaria menos PII e reduziria
  armazenamento, mas descartaria a prova do texto e dos anexos e quebraria o
  padrão de retenção do sistema. Foi a decisão revista.
- **Auditar só edição e exclusão:** daria rastreabilidade parcial, mas uma
  Mensagem nunca alterada não teria conteúdo auditado e a criação dependeria da
  linha atual.
- **Guardar só metadados dos anexos:** reduziria armazenamento, mas não
  recuperaria o arquivo original em uma disputa.
- **Aba dedicada de auditoria da Conversa:** daria uma experiência específica,
  mas reabriria UI e contrato sem necessidade imediata; a trilha existente
  atende à consulta por solicitação.
- **Apagamento definitivo sob solicitação:** atenderia à remoção do titular, mas
  conflita com o append-only e exige anonimização ou expurgo com decisão legal
  própria.

## Consequências

- A Auditoria passa a conter texto livre, anexos e possíveis dados pessoais; o
  acesso fica restrito a `audit:read` + custódia e nunca é replicado em
  Notificação, log ou resposta pública.
- O armazenamento cresce com cada versão de texto e com os bytes dos anexos
  removidos; a política de retenção da Auditoria precisa cobrir esse volume.
- “Excluir” deixa de significar apagamento definitivo: a exclusão é lógica e o
  original permanece na Auditoria. Pedidos de eliminação seguem processo legal
  separado.
- O catálogo de auditoria e o `CHECK` de `entity_type` precisam das novas
  entidades e ações; a consulta por protocolo passa a incluir os eventos da
  Conversa.
- A decisão é difícil de reverter: uma vez que o original é retido, não há como
  “desauditar” o conteúdo sem um expurgo explícito.
