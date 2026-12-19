# Conversa da solicitação (RF21)

> **Status:** regra funcional fechada em 01/12/2026. Contrato HTTP, persistência
> e UI entram em PR próprio; este documento é o alvo do comportamento.

A **Conversa** é a thread livre por solicitação entre o Solicitante e o
Responsável. Ela é separada da **Pendência** — pedido estruturado de complemento
— e da **Nota interna** — comunicação só do time. O “canal de conversa” do DLR
não se confunde com **Canal**, que é entrega de Notificação.

## Modelo

- Uma Conversa por solicitação; o histórico é vinculado à solicitação.
- Participantes: Solicitante (autenticado ou anônimo) e o Responsável corrente.
  Outros perfis internos com `conversation:read` leem; não escrevem.
- Administrador e Admin Root com `conversation:write` em `all` podem intervir
  mesmo sem serem o Responsável; a Mensagem mostra o autor real.
- O Solicitante vê nome de exibição e avatar do autor; nunca e-mail, perfil ou
  outros dados internos. A Mensagem anônima tem autor nulo no banco, aparece
  como `author.kind: requester` com `author.id: anonymous` e nome do snapshot
  do Solicitante.
- A Conversa é auditada, mas não entra na Linha do tempo. O conteúdo original de
  Mensagens editadas ou removidas fica na Auditoria. Ver
  [`../adr/0011-conversa-auditavel.md`](../adr/0011-conversa-auditavel.md).
- A Conversa não substitui a Pendência: a Pendência continua sendo o pedido
  estruturado, por item, com revisão do Responsável.

## Estados

O estado canônico é **Resposta do solicitante bloqueada/liberada**. Não é a
Conversa inteira que fica invisível: o histórico e o envio do Responsável
continuam disponíveis; o que muda é a capacidade de o Solicitante escrever.

| Estado             | Solicitante                                                  | Responsável                                  | Observações                                        |
| ------------------ | ------------------------------------------------------------ | -------------------------------------------- | -------------------------------------------------- |
| Resposta bloqueada | Lê o histórico e baixa anexos; não envia, edita ou exclui    | Envia, libera/bloqueia e modera              | Estado inicial; antes da designação, ninguém envia |
| Resposta liberada  | Envia, edita e exclui as próprias Mensagens dentro da janela | Envia, bloqueia e modera                     | A liberação é ato do Responsável                   |
| Status terminal    | Lê e baixa                                                   | Modera; não envia, edita, libera ou bloqueia | Exceção de moderação; ver abaixo                   |

- A Conversa nasce bloqueada e vazia.
- Antes da designação do Responsável, ninguém envia — inclusive o
  Administrador. O Administrador só designa; a Conversa mostra “Aguardando
  designação do Responsável”.
- A liberação e o bloqueio são atos do Responsável corrente (ou do
  Administrador/Admin Root com `conversation:write` `all`) e deixam marcador de
  sistema com autor e momento.
- Reatribuição preserva o estado; o novo Responsável assume o controle.
- O Responsável da fase ativa controla a Conversa: triagem durante a triagem;
  mapeamento durante o mapeamento/atendimento. Se o mapeamento não tiver
  responsável próprio, o de triagem continua.
- Status terminal (`is_terminal = true`, incluindo Concluído, Cancelado e
  Duplicada) deixa a Conversa somente leitura para envio, edição e
  liberação/bloqueio.
- Exceção: no Status terminal, o Responsável corrente (ou Administrador/Admin
  Root com `conversation:write` `all`) ainda pode remover Mensagens por
  moderação, com o marcador de Mensagem removida. O Solicitante não escreve.
- Reabertura restaura o estado anterior (bloqueada/liberada) e volta a permitir
  Mensagens.

## Permissões

As chaves e a matriz estão em [`../rbac.md`](../rbac.md). Em resumo:

| Chave                | Custódia                                                                                   | O que permite                                           |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| `conversation:read`  | Responsável da fase ativa em `assigned`; Visualizador, Administrador e Admin Root em `all` | Ler a Conversa e baixar anexos                          |
| `conversation:write` | Responsável da fase ativa em `assigned`; Administrador e Admin Root em `all`               | Enviar, liberar/bloquear a resposta e moderar Mensagens |
| `conversation:reply` | `own`, exige `request:track`                                                               | O Solicitante envia quando a resposta está liberada     |

- O anônimo usa a porta pública, sem chave e sem perfil: lê e responde com
  protocolo + nome + e-mail, sem Notificação in-app, checkpoint ou recibo.
- O `#` usa a leitura da Conversa/tracking; não cria chave nova.
- Edição e exclusão do autor são regras da Mensagem, não uma chave.
- `conversation:write` inclui moderação; não inclui editar o conteúdo alheio.
- A chave `conversation:reply` não vence o bloqueio da resposta: o estado é
  avaliado na operação.
- O Solicitante autenticado lê pela projeção de `request:track` e responde por
  `conversation:reply`.
- Após reatribuição, o autor interno que perdeu a custódia corrente também perde
  a edição/exclusão da própria Mensagem, mesmo dentro dos 15 minutos: a custódia
  `assigned` do Responsável da fase ativa prevalece sobre a autoria. O novo
  Responsável controla a Conversa e pode moderar; a autoria original continua no
  tombstone e na Auditoria. O Solicitante não é afetado por essa regra: a
  edição/exclusão dele é a regra da Mensagem, pela posse de `request:track` e
  `conversation:reply`, e continua sujeita ao bloqueio da resposta.

## Mensagens

- Texto de até 2.000 caracteres, com quebras de linha; texto simples, sem
  Markdown.
- A Mensagem pode ter só texto, só anexo ou ambos; não pode ser vazia.
- Cada Mensagem exibe autor, nome de exibição, avatar, momento e os marcadores
  de editada/removida.
- O autor edita ou exclui as próprias Mensagens em até 15 minutos, contados da
  criação; uma edição não reinicia a janela.
- Edição mostra o marcador “editada” e passa a exibir o texto atual; a versão
  anterior fica na Auditoria.
- Exclusão é lógica: a Mensagem vira **Mensagem removida**, com autor, momento e
  quem removeu. Texto, anexos e Referências originais ficam na Auditoria; a
  Conversa não devolve esse conteúdo.
- A exclusão pelo próprio autor grava `conversation_message.delete`; a remoção
  por moderação grava `conversation_message.moderate`. Se o autor também for
  moderador, a exclusão dentro da janela e com a Conversa ativa usa a ação de
  autor; fora da janela ou no terminal, usa a moderação.
- O Responsável corrente (ou Administrador/Admin Root com `conversation:write`)
  pode remover qualquer Mensagem por moderação, a qualquer tempo, inclusive no
  Status terminal.
- Enquanto a resposta está bloqueada, o Solicitante não envia, edita ou exclui.
- Não existe `@`; a referência a detalhes usa `#` (ver abaixo).
- Não existe Mensagem interna na Conversa; comunicação só do time continua na
  Nota interna.
- A Conversa mostra apenas marcadores de sistema da própria Conversa (liberação,
  bloqueio, edição, exclusão). O marcador de liberação/bloqueio é um item do
  histórico com `author.kind = system`, o ator em `author` e o momento em
  `createdAt`; ele entra na paginação normal e não é editável, excluível nem
  moderável. Mudanças de Status, Pendências e Agendamentos continuam nas suas
  seções próprias.

## Anexos

- Formatos: PDF, DOC, DOCX, ODT, RTF, XLS, XLSX, CSV, ODS, PPT, PPTX, PNG,
  JPG/JPEG, WEBP e GIF.
- Limites: 5 anexos por Mensagem; documento até 10MB; imagem até 30MB; total de
  50MB por Mensagem; 50 anexos por solicitação, somando solicitação, Pendências
  e Conversa.
- O limite de 30MB para imagem vale só na Conversa; solicitação e Pendências
  continuam em 10MB.
- Anexos de Mensagem removida desaparecem da Conversa e do acompanhamento
  público, e deixam de contar no limite global. Os bytes permanecem no
  armazenamento privado e só são acessíveis pela Auditoria, com `audit:read`.
- O acompanhamento público lista e baixa os anexos originais da solicitação e os
  anexos de Pendências; os anexos da Conversa ficam na Conversa. O `#` lista os
  anexos da solicitação e de Pendências, e não os da Conversa; o chip mostra o
  nome do arquivo, sem rótulo de origem.
- O upload da Mensagem é `multipart/form-data` com `content` e até 5
  `attachments`; a Mensagem pode ser só texto, só anexo ou ambos. `content`
  vazio com anexos equivale a omitir o texto. Na edição, o `PATCH` aceita
  `content`, novos `attachments` e `removeAttachmentIds`; anexo removido ou
  substituído mantém a linha e os bytes no armazenamento privado, mas sai da
  Conversa e do limite global.
- A allowlist valida extensão, MIME e assinatura do conteúdo. Formatos legados
  podem conter macro; o sistema não executa nem serve o arquivo inline.
- O download passa por
  `GET /requests/:protocol/conversation/attachments/:attachmentId`, com a mesma
  audiência da leitura: sessão interna com `conversation:read`/custódia ou o
  Solicitante por `request:track`. Anexo de Mensagem removida responde 404 e só
  é recuperável pela Auditoria (#262). Anexos da Conversa nunca aparecem na
  rota de anexos da solicitação nem no estático público.
- O anônimo baixa com a mesma prova de identidade do acompanhamento: protocolo +
  nome + e-mail, no modo `PUBLIC`.
- Formatos legados podem conter macro; o sistema não executa o arquivo.

## Referências

- O `#` referencia apenas detalhes visíveis ao Solicitante no acompanhamento:
  protocolo, Status público, agendamento, os campos do formulário de abertura
  (identificação do Solicitante, demanda, operacional e complementar), anexos e
  Pendências. O conjunto de campos é o mesmo `FIELD_KEYS` usado nas Pendências;
  o catálogo deriva do DTO de tracking autenticado.
- O catálogo exato acompanha o DTO de tracking; o Responsável usa o mesmo
  conjunto. Dados internos (triagem, priorização, Notas internas) ficam fora.
- Cada Mensagem aceita até 20 Referências; a identidade do alvo é validada
  contra o catálogo da própria solicitação no envio e na edição.
- O compositor mostra o placeholder “Use # para referenciar detalhes da
  solicitação”; ao digitar `#`, abre o seletor. Só referências válidas viram
  chip; `#` digitado fora do seletor continua texto.
- O chip mostra o nome do detalhe; valores curtos (protocolo, status, categoria)
  mostram o valor atual; textos longos mostram só o nome.
- Clicar rola/realça a seção; anexo abre/baixa; Pendência rola até o item.
- A Conversa renderiza o valor atual; não há snapshot histórico na Conversa. A
  Auditoria guarda a Referência como parte do conteúdo original da Mensagem, mas
  não congela o valor do detalhe. Se o detalhe sumir, o chip vira
  “indisponível”.
- `#` não notifica.

## Notificações

A matriz de eventos e audiência está em [`notifications.md`](notifications.md).
Em resumo:

| Evento                        | Destinatário                                                  |
| ----------------------------- | ------------------------------------------------------------- |
| Resposta liberada / bloqueada | Solicitante autenticado                                       |
| Mensagem do Responsável       | Solicitante autenticado, inclusive com resposta bloqueada     |
| Mensagem do Solicitante       | Responsável corrente; sem Responsável, Administradores ativos |

- A Notificação é criada na mesma transação da Mensagem ou da liberação/bloqueio.
- O ator nunca recebe a própria ação.
- O anônimo não recebe Notificação in-app; vê ao abrir. E-mail é RF31.
- O Payload é um ponteiro: protocolo, título, tipo do evento e autor (`id`,
  `name`, `kind`); nunca o texto da Mensagem.
- Ao abrir a Conversa, as Notificações correspondentes são marcadas como lidas.
  Se a Conversa está aberta e visível, não há toast, mas a Notificação é criada.
- Não há Notificação para edição, exclusão, `#`, leitura ou auditoria.

## Tempo real e leitura

Ver [`../adr/0012-tempo-real-da-conversa.md`](../adr/0012-tempo-real-da-conversa.md)
para a decisão de transporte e
[`conversation-websocket.md`](conversation-websocket.md) para o protocolo do
WebSocket (autenticação, assinatura, eventos, reconexão e deduplicação).

- Autenticado: WebSocket da Conversa para nova Mensagem, digitando, entrega,
  leitura, liberação/bloqueio e edição/exclusão; envio por HTTP; o Stream SSE do
  RF20 continua sendo o transporte das Notificações.
- Anônimo: polling a cada 2s enquanto a Conversa está aberta e a aba visível;
  pausa quando oculta. Sem digitando, entrega ou leitura. O `GET` devolve
  `pollCursor` e aceita `after` para trazer só as Mensagens novas; o backend não
  implementa o timer.
- Confirmações no autenticado: o remetente vê enviada, entregue e lida por
  Mensagem. A leitura é do destinatário atual — Responsável corrente ou
  Solicitante; outros leitores internos não geram confirmação. O anônimo não tem
  entrega nem leitura.
- Não lidas: checkpoint por participante; Solicitante autenticado e Responsável
  corrente têm marcador e badge. Abrir a Conversa marca como lida e compartilha
  o estado com a Confirmação de leitura. O anônimo não tem estado persistente.
- `GET /requests/:protocol/conversation` devolve `unread` e os `receipts` das
  Mensagens da página enviadas pelo ator ao destinatário atual. Abrir a página
  mais recente avança o checkpoint até a Mensagem mais nova devolvida, registra
  a entrega e a leitura (recibos) de todas as Mensagens até o checkpoint
  efetivo — inclusive as fora da página por causa do `limit` — e marca as
  Notificações da Conversa até o mesmo limite como lidas; um cursor antigo não
  regride o checkpoint nem marca Notificação de Mensagem posterior. Página vazia
  não avança o checkpoint, mas ainda devolve as não lidas.
- `PUT /requests/:protocol/conversation/read` avança o checkpoint
  (`lastMessageId`), emite os recibos de leitura, devolve as não lidas e não
  gera evento de Auditoria. O checkpoint nunca retrocede: um `lastMessageId`
  antigo (retry/outra aba) não marca Notificação de Mensagem posterior.
- “Digitando” é efêmero, não persistido, expira em poucos segundos; presença
  online fica fora.
- Múltiplas abas/dispositivos do mesmo usuário recebem a Mensagem; a leitura é
  por usuário, não por conexão.
- Garantias: a Mensagem é persistida antes do broadcast; a reconexão busca o que
  perdeu; a ordem é por id; o cliente deduplica por id.

## Métricas e auditoria

- Não existe projeção própria de “tempo sem movimentação” (RF01) neste
  repositório: não há coluna nem cálculo dedicado. A trilha de auditoria —
  Mensagem, liberação e bloqueio — é a fonte de interação consumida pelo RF01.
- Mensagens, liberação e bloqueio não alteram o RF13 (“tempo por status”), o SLA
  nem `last_external_update_at`/a “Última atualização” pública do acompanhamento;
  a Conversa tem timestamps próprios.
- A Conversa é auditada: criação, edição, exclusão/moderação de Mensagem e
  liberação/bloqueio geram evento em `audit_history` na mesma transação, com
  snapshot do texto, dos anexos e das Referências. O original de uma Mensagem
  editada ou removida é recuperável na Auditoria; a Conversa mostra o estado
  atual ou o marcador. Ver
  [`../adr/0011-conversa-auditavel.md`](../adr/0011-conversa-auditavel.md).
- O snapshot auditado de criação e edição inclui os metadados dos anexos
  (#249) e a identidade das Referências (#250, `tipo` + `targetId`); o valor do
  alvo não é congelado. O contrato de
  `conversation_message.create/edit/delete/moderate` não muda.
- Leitura, entrega, “digitando” e Notificações não entram na Auditoria.
- A Auditoria da Conversa é lida pela trilha existente, filtrada por solicitação,
  com `audit:read` + custódia. O Solicitante não lê a Auditoria; não há aba
  dedicada nesta RF.
- A Conversa não entra na busca da fila (RF04), no PDF (RF08) nem no dataset de
  BI (RF32).

## Fora de escopo

- Aba/tela dedicada de auditoria da Conversa; a consulta usa a trilha existente.
- Apagamento definitivo de conteúdo por solicitação LGPD; o fluxo separado é
  jurídico/operacional.
- `@` menções e diretório interno no compositor.
- Busca da Conversa na fila, PDF e BI.
- Presença online, indicador de digitando e confirmações para o anônimo.
- Pedido de liberação pelo Solicitante.
- Mensagens antes da designação do Responsável.
- Mensagens internas na Conversa; elas continuam na Nota interna.
- Mais de uma Conversa por solicitação.
- Contrato HTTP, persistência e UI: entram em PR próprio.

## Dependências

- **RF09** — o acompanhamento público passa a listar/baixar anexos originais e
  de Pendências.
- **RF20** — novos eventos de Conversa no catálogo de Notificações; o SSE
  permanece.
- **RF22** — chaves `conversation:*` e custódia da fase ativa.
- **RF01** — Mensagens entram no “tempo sem movimentação”.
- **WebSocket** — novo transporte; múltiplas instâncias exigem sticky
  sessions/backplane. O polling de 2s do anônimo precisa ser medido e pausar com
  a aba oculta.
