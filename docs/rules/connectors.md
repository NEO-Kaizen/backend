# Conectores (RF31)

Um **Conector** é a instância global que liga o MAAT a um **Provedor** externo.
Nesta fatia há apenas o de e-mail, sobre SMTP genérico (Gmail, Outlook ou
outro). O de calendário vem depois, atrás da mesma ideia de operação durável.

## Configuração

- Uma instância por finalidade. Não há configuração por área/departamento nem
  cadastro de tipos novos pela API.
- A configuração não-secreta (provedor, host, porta, remetente) é editável em
  claro. A credencial é **write-only**: envio novo substitui, envio vazio mantém,
  leitura devolve só máscara (`••••••••`) e `hasCredential`.
- Ativar exige host, porta, remetente e credencial. Configuração incompleta
  responde `422`; nenhuma operação é criada quando o Conector está inativo ou não configurado.
- Desativar pausa as pendências existentes sem apagá-las; reativar retoma o
  processamento. **Nenhuma operação nova** é criada enquanto inativo/não
  configurado; pendências já enfileiradas voltam a ser processadas ao reativar.

## Custódia de credencial

- A chave-mestra (base64 de 32 bytes) vive somente em `CONNECTOR_ENCRYPTION_KEY`
  no ambiente; em produção o boot falha sem ela.
- A credencial é cifrada com AES-256-GCM antes de tocar o banco, com o propósito
  como AAD. O valor em claro existe só no instante do envio.
- Nenhum segredo aparece em resposta, log, Auditoria, template ou registro de
  entregas. Perder a chave-mestra sem plano de recifragem exige recadastrar a
  credencial. Decisão em [`../adr/0020-custodia-de-credenciais.md`](../adr/0020-custodia-de-credenciais.md).

## Operação durável e entrega

- O ato de domínio e a operação de e-mail nascem na **mesma transação**, pela
  seam `emitNotification(trx, evento)` com o canal de e-mail registrado. Se o ato
  sofre rollback, a operação também; se a emissão falha, o ato não é gravado.
- A chamada SMTP acontece **fora** da transação, no executor em processo. A
  operação é reivindicada com lock, token de lease e deadline total por envio;
  o lease expirado permite recuperação sem sobrescrever um resultado concorrente.
- Uma varredura roda por vez (single-flight). O alerta gravado usa um `EventEmitter`
  em processo: a premissa é instância única do executor; em múltiplas réplicas o
  SSE depende de reconexão/catch-up para ver alertas de outras réplicas.
- Uma entrega por evento×destinatário (`dedup_key`), inclusive sob retentativa.
- Falha transitória (timeout, conexão, 4xx): 1 envio + 3 reenvios em 1/5/15 min;
  pode concluir na retentativa. Falha permanente (autenticação, destinatário
  inválido, configuração, validação TLS) não reenvia.
- A classificação segue a semântica SMTP do transporte genérico: respostas `4xx`
  são transitórias e `5xx` são permanentes (com `530/535` marcando credencial
  inválida). A menção genérica a “5xx” no épico #356 descreve falhas HTTP de
  outros Provedores; aqui ela não implica reenvio de rejeição SMTP permanente.
- Esgotado ou permanente: a operação fica pendente e reprocessável, com novo
  ciclo de 4 tentativas. O fluxo de domínio nunca bloqueia nem finge sucesso
  externo; a resposta HTTP confirma apenas o ato no MAAT.
- Teste de e-mail envia de verdade ao destinatário escolhido pelo administrador,
  é auditado e **não** entra no ciclo de retentativas nem no registro operacional de entregas.

## Audiência e conteúdo

- E-mail é outro canal da mesma Matriz de audiência; não cria Evento novo.
- Audiência in-app → e-mail para usuários com conta. Extensão única: o
  **Solicitante anônimo** recebe, no e-mail declarado, os eventos públicos
  destinados ao Solicitante (`status_changed`, ciclo de Pendência,
  `mapping_scheduled` e mensagem do Responsável na Conversa).
- O ator nunca recebe a própria ação.
- `conversation_unlocked` e `conversation_locked` ficam fora do e-mail: o
  Solicitante anônimo não tem estado persistente de Leitura da conversa nem
  gate de resposta a ser liberado/bloqueado, então não há acontecimento público
  correspondente no canal sem sessão.
- O Payload continua sendo a allowlist. Nunca entram Status interno/restrito,
  nota interna, texto de Mensagem, score ou campo de triagem. No anônimo o
  recorte é o mesmo, sem sessão.

## Template e identidade

- HTML único, cor primária da Aparência clara e nome da plataforma.
- Logo entra só se houver URL absoluta http(s) renderizável (spike do logo);
  sem isso, nome da plataforma em texto. Não há slot escuro nem template por
  evento.

## Auditoria, registro e alertas

- Atos de ator (configurar, trocar credencial, ativar/desativar, testar,
  reprocessar) vão à Auditoria com entidade `connector`. A credencial nunca é
  registrada, nem mascarada, na Auditoria.
- Tentativas e resultados ficam em `delivery_attempts`, separado da Auditoria e
  da trilha da Solicitação, com erro sanitizado (sem segredo ou PII extra).
- Esgotamento/invalidade gera Notificação in-app `connector_failed` **uma vez
  por operação** aos detentores de `connector:manage`, com dados para a home do
  frontend. A home mostra aviso genérico; detalhe técnico só na configuração.
- Sem descarte automático dos registros operacionais na v1 (pergunta 10 do
  épico); minimização desde o nascimento.

## Persistência e contrato

Ver [`../database/connectors-persistence.md`](../database/connectors-persistence.md).
O contrato HTTP é a especificação OpenAPI em `src/docs/`. Todas as rotas deste
módulo exigem sessão e `connector:manage` — inclusive a leitura, que devolve a
credencial mascarada.
