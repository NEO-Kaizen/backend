import { protocolParam } from "../components/parameters.ts";
import { error, json } from "../components/responses.ts";

const binaryAttachment = { schema: { type: "string", format: "binary" } };

const messageIdParam = {
  name: "messageId",
  in: "path",
  required: true,
  description: "Identificador da Mensagem da Conversa.",
  schema: { type: "string", pattern: "^[1-9]\\d*$", example: "12" },
};

const conversationAttachmentIdParam = {
  name: "attachmentId",
  in: "path",
  required: true,
  description: "Identificador do anexo da Conversa.",
  schema: { type: "string", format: "uuid", example: "9b2c1d8e-7f6a-4c5b-8a90-123456789abc" },
};

export default {
  "/requests/{protocol}/conversation": {
    get: {
      tags: ["Conversa"],
      summary: "Ler o estado e o histórico da Conversa",
      description:
        "Devolve o estado da resposta, o histórico paginado e o catálogo de Referências. " +
        "Aceita sessão interna ou a identidade pública do acompanhamento (protocolo + nome + " +
        "e-mail) no modo `PUBLIC`. O anônimo lê o histórico e baixa anexos, mas recebe " +
        "`unread` zerado e `receipts` vazio: não há checkpoint, recibo nem Notificação. " +
        "`pollCursor` é o cursor da Mensagem mais nova e `after` devolve só as Mensagens " +
        "posteriores, em ordem cronológica, para o polling de 2s do frontend público; nesse " +
        "modo o catálogo só é recalculado quando a página nova traz Referências. " +
        "Mensagens trazem `references` com o nome e o valor atual do alvo; a Conversa não " +
        "guarda snapshot e alvo removido vira `available: false` com o nome `Indisponível`. " +
        "O catálogo deriva do recorte do acompanhamento (campos, anexos e Pendências) e " +
        "exclui dados internos e outras solicitações. " +
        "Mensagem editada traz `editedAt`; Mensagem removida aparece como tombstone, com " +
        "`content` nulo, `attachments`/`references` vazios e `deletedAt`/`deletedBy` preenchidos. " +
        "Devolve `unread` (não lidas do destinatário atual) e `receipts` das Mensagens da página " +
        "enviadas pelo ator ao lado oposto. Para o participante autenticado, abrir a página mais " +
        "recente avança o checkpoint até a Mensagem mais nova devolvida, registra a entrega e a " +
        "leitura (recibos) de todas as Mensagens até o checkpoint efetivo — inclusive as fora da " +
        "página por causa do `limit` — e marca como lidas as Notificações da Conversa até o mesmo " +
        "limite; um cursor antigo não regride o checkpoint nem marca Notificação posterior. Página " +
        "vazia não avança o checkpoint, mas ainda devolve as não lidas do participante. Visualizador e outros leitores " +
        "internos não têm estado de leitura: recebem `unread` zerado e `receipts` vazio. " +
        "Leitura interna exige `conversation:read` sob a Custódia do Responsável da fase ativa; " +
        "o Solicitante autenticado lê a própria Conversa por `request:track`. " +
        "Antes da designação do Responsável, `awaitingResponsible` é `true` e ninguém envia.",
      operationId: "getConversation",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [
        protocolParam,
        {
          name: "X-Requester-Identity",
          in: "header",
          required: false,
          description:
            'JSON `{"name":"...","email":"..."}` verificado previamente em `POST .../public/verify`.',
          schema: { type: "string" },
          example: '{"name":"Maria Silva","email":"maria.silva@empresa.com"}',
        },
        {
          name: "limit",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, maximum: 50, default: 20 },
        },
        {
          name: "cursor",
          in: "query",
          required: false,
          description: "Cursor opaco devolvido em `nextCursor`; pagina o histórico para trás.",
          schema: { type: "string" },
        },
        {
          name: "after",
          in: "query",
          required: false,
          description:
            "Cursor opaco de polling devolvido em `pollCursor`; devolve só as Mensagens " +
            "posteriores, em ordem cronológica. Não combine com `cursor`.",
          schema: { type: "string" },
        },
      ],
      responses: {
        "200": { description: "Estado e página do histórico.", ...json("ConversationResponse") },
        "400": error("Protocolo, `limit`, cursor inválido ou `cursor` com `after`."),
        "401": error("Sem sessão, identidade pública ausente/divergente ou protocolo inexistente."),
        "403": error(
          "Sem `conversation:read`/`request:track` ou verificação indisponível no modo AUTHENTICATED.",
        ),
        "404": error("Solicitação não encontrada ou fora da Custódia."),
        "429": error("Muitas tentativas de identidade pública."),
      },
    },
  },

  "/requests/{protocol}/conversation/read": {
    put: {
      tags: ["Conversa"],
      summary: "Registrar a leitura da Conversa",
      description:
        "Avança o checkpoint do participante autenticado (Solicitante ou Responsável corrente) " +
        "até `lastMessageId` e marca como lidas as Mensagens do lado oposto até esse ponto, " +
        "produzindo recibos de leitura. O checkpoint nunca retrocede: um `lastMessageId` antigo " +
        "não marca Notificação de Mensagem posterior. Também marca como lidas as Notificações da " +
        "Conversa até o checkpoint efetivo. Outros leitores internos não têm estado de leitura e " +
        "recebem 403; o anônimo não tem leitura persistente. A operação não gera evento de Auditoria.",
      operationId: "markConversationRead",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/MarkConversationReadRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Leitura registrada; não lidas restantes.",
          ...json("ConversationReadResponse"),
        },
        "400": error("Payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Leitor interno que não é o destinatário atual da Conversa."),
        "404": error("Solicitação ou Mensagem não encontrada, ou fora da Custódia/Posse."),
      },
    },
  },

  "/requests/{protocol}/conversation/response": {
    patch: {
      tags: ["Conversa"],
      summary: "Liberar ou bloquear a resposta do Solicitante",
      description:
        "O Responsável da fase ativa, ou o Administrador/Admin Root com `conversation:write` " +
        "em `all`, libera (`unlocked: true`) ou bloqueia (`unlocked: false`) a resposta do " +
        "Solicitante. Exige designação prévia do Responsável e solicitação não terminal. " +
        "Cada mudança grava `conversation.unlock`/`conversation.lock` na mesma transação, com " +
        "ator, momento e estado anterior/novo, e insere um marcador de sistema na timeline " +
        "(`author.kind = system`, `Resposta liberada`/`Resposta bloqueada`). Repetir o estado " +
        "atual é idempotente e não cria marcador nem evento.",
      operationId: "updateConversationResponse",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateConversationResponseRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Estado da resposta após a operação.",
          ...json("ConversationStateResponse"),
        },
        "400": error("Payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `conversation:write`."),
        "404": error("Solicitação não encontrada ou fora da Custódia."),
        "409": error("Conversa aguardando Responsável ou solicitação terminal."),
      },
    },
  },

  "/requests/{protocol}/conversation/messages": {
    post: {
      tags: ["Conversa"],
      summary: "Enviar Mensagem na Conversa",
      description:
        "Cria uma Mensagem de texto simples em nome do Responsável da fase ativa (ou do " +
        "Administrador/Admin Root com `conversation:write`), que envia mesmo com a resposta " +
        "bloqueada. O Solicitante autenticado envia pela posse de `conversation:reply`, que " +
        "exige `request:track`, somente quando a resposta está liberada. O Solicitante " +
        "anônimo usa protocolo + nome + e-mail no modo `PUBLIC`, também somente quando a " +
        "resposta está liberada; a Mensagem é auditada como autor anônimo e exposta com " +
        "`author.kind: requester` e `author.id: anonymous`. O Responsável recebe a " +
        "Notificação in-app, sem o texto. Aceita Referências " +
        "`#` para campo, anexo ou Pendência visíveis na própria solicitação; alvo de outra " +
        "solicitação, dado interno ou inexistente é recusado com " +
        "`conversation_reference_invalid`. A criação é auditada na mesma transação como " +
        "`conversation_message.create`, com snapshot do texto, anexos e Referências (sem o " +
        "valor do alvo).",
      operationId: "createConversationMessage",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [
        protocolParam,
        {
          name: "X-Requester-Identity",
          in: "header",
          required: false,
          description:
            'JSON `{"name":"...","email":"..."}` verificado previamente em `POST .../public/verify`.',
          schema: { type: "string" },
          example: '{"name":"Maria Silva","email":"maria.silva@empresa.com"}',
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateConversationMessageRequest" },
          },
          "multipart/form-data": {
            schema: {
              type: "object",
              description:
                "Mensagem só de anexo, só de texto ou ambos. Ao menos uma parte " +
                "(`content` ou `attachments`) é obrigatória.",
              properties: {
                content: {
                  type: "string",
                  maxLength: 2000,
                  description: "Texto simples; omita para Mensagem só de anexo.",
                },
                references: {
                  type: "string",
                  description:
                    "Array JSON de Referências válidas, por exemplo " +
                    '`[{"type":"field","targetId":"demand.category"}]`.',
                },
                attachments: {
                  type: "array",
                  items: { type: "string", format: "binary" },
                  maxItems: 5,
                  description:
                    "0 a 5 arquivos. Documento até 10MB, imagem até 30MB e total " +
                    "de 50MB por Mensagem. Formatos: PDF, DOC, DOCX, ODT, RTF, XLS, " +
                    "XLSX, CSV, ODS, PPT, PPTX, PNG, JPG/JPEG, WEBP e GIF.",
                },
              },
            },
          },
        },
      },
      responses: {
        "201": { description: "Mensagem criada.", ...json("ConversationMessage") },
        "400": error(
          "Mensagem vazia, texto acima de 2.000 caracteres, formato não permitido, " +
            "limite de anexos/tamanho, limite de 50 anexos da solicitação ou Referência inválida.",
        ),
        "401": error("Sem sessão, identidade pública ausente/divergente ou protocolo inexistente."),
        "403": error(
          "Sem `conversation:write`/`conversation:reply` ou verificação indisponível no modo AUTHENTICATED.",
        ),
        "404": error("Solicitação não encontrada, fora da Custódia ou fora da Posse."),
        "409": error(
          "Conversa aguardando Responsável, solicitação terminal ou resposta bloqueada.",
        ),
        "429": error("Muitas tentativas de identidade pública."),
      },
    },
  },

  "/requests/{protocol}/conversation/messages/{messageId}": {
    patch: {
      tags: ["Conversa"],
      summary: "Editar a própria Mensagem da Conversa",
      description:
        "O autor edita o texto e/ou as Referências da própria Mensagem em até 15 minutos do " +
        "envio. Omitir `references` preserva o conjunto; enviar `[]` limpa. Exige a Conversa " +
        "ativa: no Status terminal a edição é recusada, e o Solicitante também é recusado com a " +
        "resposta bloqueada. Referência a alvo de outra solicitação, dado interno ou inexistente " +
        "é recusada com `conversation_reference_invalid`. A operação grava " +
        "`conversation_message.edit` na mesma transação, com o snapshot anterior e o novo, " +
        "incluindo as Referências sem congelar o valor do alvo; a Mensagem passa a exibir " +
        "`editedAt` (marcador “editada”). Marcadores de sistema não são editáveis.",
      operationId: "updateConversationMessage",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam, messageIdParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateConversationMessageRequest" },
          },
          "multipart/form-data": {
            schema: {
              type: "object",
              description:
                "Edita texto e/ou anexos. Omitir `content` preserva o texto atual; " +
                "omitir `attachments` não adiciona arquivos. `removeAttachmentIds` " +
                'recebe um array JSON serializado, por exemplo `["<uuid>"]`.',
              properties: {
                content: {
                  type: "string",
                  maxLength: 2000,
                  description: "Novo texto; vazio limpa o texto e exige anexo restante.",
                },
                attachments: {
                  type: "array",
                  items: { type: "string", format: "binary" },
                  maxItems: 5,
                  description:
                    "Arquivos a adicionar. O total final da Mensagem continua em " +
                    "no máximo 5 anexos e 50MB.",
                },
                removeAttachmentIds: {
                  type: "string",
                  description: "Array JSON de UUIDs dos anexos atuais a remover.",
                  example: '["9b2c1d8e-7f6a-4c5b-8a90-123456789abc"]',
                },
                references: {
                  type: "string",
                  description:
                    "Array JSON que substitui as Referências da Mensagem; omitir " +
                    "preserva e `[]` limpa.",
                  example: '[{"type":"field","targetId":"demand.category"}]',
                },
              },
            },
          },
        },
      },
      responses: {
        "200": { description: "Mensagem atualizada.", ...json("ConversationMessage") },
        "400": error(
          "Payload inválido, Mensagem que ficaria vazia, anexo inválido, limite " +
            "de anexos/tamanho ou Referência inválida.",
        ),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `conversation:write` nem `conversation:reply`."),
        "404": error("Solicitação ou Mensagem não encontrada, ou fora da autoria/Custódia."),
        "409": error(
          "Conversa aguardando Responsável, terminal, resposta bloqueada, Mensagem removida, " +
            "marcador de sistema ou janela de 15 minutos encerrada.",
        ),
      },
    },
    delete: {
      tags: ["Conversa"],
      summary: "Excluir uma Mensagem da Conversa",
      description:
        "O autor exclui a própria Mensagem em até 15 minutos; o Responsável da fase ativa ou o " +
        "Administrador/Admin Root com `conversation:write` modera qualquer Mensagem, a qualquer " +
        "tempo, inclusive no Status terminal e com a resposta bloqueada. A exclusão é lógica: a " +
        "Mensagem vira tombstone (`content` nulo, `deletedAt` e `deletedBy` preenchidos) e o " +
        "original fica na Auditoria. A ação grava `conversation_message.delete` (autor) ou " +
        "`conversation_message.moderate` (moderação) na mesma transação. Marcadores de sistema não " +
        "são removíveis.",
      operationId: "deleteConversationMessage",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam, messageIdParam],
      responses: {
        "200": { description: "Mensagem removida (tombstone).", ...json("ConversationMessage") },
        "400": error("Identificador de Mensagem inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `conversation:write` nem `conversation:reply`."),
        "404": error("Solicitação ou Mensagem não encontrada, ou fora da autoria/Custódia."),
        "409": error(
          "Conversa aguardando Responsável, terminal sem moderação, resposta bloqueada para o " +
            "autor, Mensagem já removida, marcador de sistema ou janela de 15 minutos encerrada.",
        ),
      },
    },
  },

  "/requests/{protocol}/conversation/attachments/{attachmentId}": {
    get: {
      tags: ["Conversa"],
      summary: "Baixar anexo da Conversa",
      description:
        "Serve o binário de um anexo ativo de Mensagem. A sessão interna passa pelas " +
        "mesmas regras de leitura da Conversa (`conversation:read` sob a Custódia do " +
        "Responsável da fase ativa ou `request:track` do Solicitante). O anônimo usa a " +
        "identidade pública do acompanhamento (protocolo + nome + e-mail) no modo " +
        "`PUBLIC`. Anexo de Mensagem removida responde 404 e só é recuperável pela rota " +
        "de Auditoria do #262. O arquivo nunca é servido pelo estático público.",
      operationId: "downloadConversationAttachment",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [protocolParam, conversationAttachmentIdParam],
      responses: {
        "200": {
          description:
            "Conteúdo binário do anexo. O `Content-Type` é o MIME persistido da " +
            "allowlist e `Content-Disposition` usa o nome original.",
          headers: {
            "Content-Disposition": {
              description: 'Sempre `attachment; filename="..."`.',
              schema: { type: "string" },
            },
            "Cache-Control": { schema: { type: "string", example: "private, no-store" } },
            "X-Content-Type-Options": { schema: { type: "string", example: "nosniff" } },
          },
          content: {
            "application/pdf": binaryAttachment,
            "application/msword": binaryAttachment,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
              binaryAttachment,
            "application/vnd.oasis.opendocument.text": binaryAttachment,
            "application/rtf": binaryAttachment,
            "text/rtf": binaryAttachment,
            "application/vnd.ms-excel": binaryAttachment,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": binaryAttachment,
            "text/csv": binaryAttachment,
            "application/csv": binaryAttachment,
            "application/vnd.oasis.opendocument.spreadsheet": binaryAttachment,
            "application/vnd.ms-powerpoint": binaryAttachment,
            "application/vnd.openxmlformats-officedocument.presentationml.presentation":
              binaryAttachment,
            "image/png": binaryAttachment,
            "image/jpeg": binaryAttachment,
            "image/webp": binaryAttachment,
            "image/gif": binaryAttachment,
          },
        },
        "400": error("Protocolo ou identificador de anexo inválido."),
        "401": error("Identidade pública divergente ou ausente."),
        "403": error("Sem `conversation:read`/`request:track` ou modo fora de `PUBLIC`."),
        "404": error("Solicitação, anexo ou Mensagem ativa não encontrados."),
        "429": error("Muitas tentativas de identidade pública."),
      },
    },
  },
};
