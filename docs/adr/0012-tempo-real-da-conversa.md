# Tempo real da Conversa

**Status:** aceito — 01/12/2026

O RF21 pede uma Conversa em tempo real, com “digitando” e confirmação de
entrega/leitura no autenticado, e polling para o anônimo. O RF20 já entrega
Notificações por Server-Sent Events (SSE). Decidimos usar **WebSocket apenas para
a Conversa**, mantendo o SSE do RF20, e enviar Mensagens por **HTTP**.

## Contexto

- O RF20 tem Stream SSE com replay, dedupe e payload allowlist; a Conversa é um
  fluxo diferente, com presença efêmera e confirmações por Mensagem.
- O autenticado precisa de nova Mensagem, “digitando”, entrega, leitura,
  liberação/bloqueio e edição/exclusão em tempo real.
- O anônimo não tem sessão nem WebSocket; ele vê a Conversa pelo acompanhamento
  público.
- A Mensagem tem anexos (até 5, com limites por tipo) e validação de estado
  (bloqueada/liberada, autoria, janela de edição); o envio por HTTP reutiliza
  validação, transação e upload.
- A Auditoria é a fonte de verdade do conteúdo original; o WebSocket é
  transporte, não fonte de verdade.

## Decisão

- **WebSocket da Conversa** para eventos: nova Mensagem, “digitando”, entrega,
  leitura, liberação/bloqueio e edição/exclusão.
- **HTTP** para envio de Mensagem (JSON/multipart), com a mesma validação e
  transação do restante do backend.
- **SSE do RF20** continua sendo o transporte das Notificações; o WebSocket da
  Conversa não o substitui.
- **Anônimo** faz polling a cada 2s enquanto a Conversa está aberta e a aba
  visível; pausa quando oculta. Sem “digitando”, entrega ou leitura.
- A Mensagem é persistida antes do broadcast; a reconexão busca o que perdeu; a
  ordem é por id; o cliente deduplica por id.
- “Digitando” é efêmero, não persistido; presença online fica fora.
- Confirmações de entrega/leitura são por Mensagem e do destinatário atual
  (Responsável corrente ou Solicitante); outros leitores internos não geram
  confirmação. O anônimo não tem confirmação.
- A Notificação é sempre criada. Se a Conversa está aberta e visível, não há
  toast; ao marcar a Conversa como lida, as Notificações correspondentes são
  marcadas como lidas.

## Alternativas consideradas

- **SSE para a Conversa**: reutilizaria o transporte existente, mas não cobre
  naturalmente eventos bidirecionais como “digitando”, entrega e leitura; o
  cliente continuaria enviando por HTTP.
- **WebSocket para tudo**: uma conexão só, mas reescreveria o RF20 e misturaria
  o Stream de Notificações com a Conversa.
- **Polling para todos**: mais simples, mas não atende ao tempo real pedido para
  o autenticado.
- **Envio pelo WebSocket**: evitaria o HTTP, mas duplicaria validação, upload e
  transação; o HTTP continua sendo a borda de escrita.

## Consequências

- O frontend autenticado mantém duas conexões: SSE para Notificações e WebSocket
  para a Conversa.
- Múltiplas instâncias do backend exigem sticky sessions ou backplane para o
  WebSocket; o SSE já tem preocupação operacional semelhante.
- O polling de 2s do anônimo gera carga por cliente e precisa ser medido; a pausa
  com a aba oculta é obrigatória.
- A garantia de persistir antes do broadcast, sincronizar na reconexão e
  deduplicar por id é parte do contrato da Conversa, não uma otimização.
- O envio por HTTP mantém a Conversa alinhada ao contrato e à validação do
  backend; o WebSocket não é uma segunda porta de escrita.
