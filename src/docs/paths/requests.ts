import { protocolParam, requesterIdentityHeaderParam } from "../components/parameters.ts";
import { error, json } from "../components/responses.ts";

const binaryAttachment = { schema: { type: "string", format: "binary" } };

export default {
  "/requests": {
    get: {
      tags: ["Solicitações"],
      summary: "Listar solicitações por e-mail",
      description:
        "Lista paginada das solicitações vinculadas a um e-mail de solicitante, da mais recente para a mais antiga. " +
        "No modo `PUBLIC` o e-mail vem da query (obrigatório); no modo `AUTHENTICATED` a sessão define o e-mail e `?email=` é recusado com 400.",
      operationId: "getRequestsByEmail",
      security: [{}, { cookieAuth: [] }],
      parameters: [
        {
          name: "email",
          in: "query",
          required: false,
          description: "E-mail do solicitante (apenas no modo PUBLIC).",
          schema: { type: "string", format: "email", example: "maria.silva@empresa.com" },
        },
        {
          name: "status",
          in: "query",
          required: false,
          description: "Nome exato de um status válido.",
          schema: { type: "string", example: "Em triagem" },
        },
        {
          name: "page",
          in: "query",
          required: false,
          schema: { type: "integer", minimum: 1, default: 1 },
        },
        {
          name: "pageSize",
          in: "query",
          required: false,
          description: "Itens por página (1 a 10).",
          schema: { type: "integer", minimum: 1, maximum: 10, default: 10 },
        },
      ],
      responses: {
        "200": { description: "Página de solicitações.", ...json("PaginatedRequestSummary") },
        "400": error("Query `email` ausente/inválida ou status inexistente."),
        "401": error("Modo AUTHENTICATED sem sessão válida."),
      },
    },
    post: {
      tags: ["Solicitações"],
      summary: "Criar solicitação",
      description:
        "Cadastra uma nova solicitação, gera o protocolo e persiste os blocos do formulário. " +
        "Público no modo `PUBLIC`; no modo `AUTHENTICATED` exige sessão e a identidade vem do usuário logado.",
      operationId: "postRequest",
      security: [{}, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["payload"],
              properties: {
                payload: {
                  type: "string",
                  "x-payload-schema": { $ref: "#/components/schemas/CreateRequestPayload" },
                  description:
                    "JSON.stringify de `CreateRequestPayload` (requester, demand, operational, complementary?, schedulePreferences?).",
                  example: JSON.stringify({
                    requester: {
                      fullName: "Maria Silva",
                      corporateEmail: "maria.silva@empresa.com",
                      area: "TI",
                      department: "Desenvolvimento",
                      manager: "José Silva",
                      additionalContact: "",
                    },
                    demand: {
                      title: "Automatizar conciliação bancária",
                      requestType: "Automação",
                      category: "Automação",
                      processName: "Conciliação bancária mensal",
                      description: "Descrição da necessidade.",
                      problem: "Problema ou oportunidade.",
                      expectedResult: "Resultado esperado.",
                      justification: "Justificativa.",
                    },
                    operational: {
                      processDescription: "Descrição resumida.",
                      processSteps: "1. Receber; 2. Conferir.",
                      systemsUsed: "Excel",
                      executionFrequency: "Mensal",
                      volumetry: "500 transações/mês",
                      peopleInvolved: 2,
                      averageExecutionTime: "15 minutos",
                      monthlyEffortHours: 16,
                      hasManualControls: false,
                      mainRisks: "Risco de divergência.",
                      clientImpact: "Impacto no cliente interno.",
                      operationalImpact: "Médio",
                      desiredDeadline: "2026-12-31",
                      perceivedCriticality: "Média",
                    },
                    schedulePreferences: ["2026-09-15T13:30"],
                  }),
                },
                attachments: {
                  type: "array",
                  items: { type: "string", format: "binary" },
                  maxItems: 5,
                  description: "0 a 5 arquivos (10 MB cada): PDF, DOCX, XLSX, PNG ou JPG.",
                },
              },
            },
            encoding: { payload: { contentType: "application/json" } },
          },
        },
      },
      responses: {
        "201": { description: "Solicitação criada.", ...json("CreateRequestResponse") },
        "400": error(
          "Payload inválido, anexo acima de 10 MB, formato não permitido ou mais de 5 anexos.",
        ),
        "401": error("Modo AUTHENTICATED sem sessão válida."),
      },
    },
  },

  "/requests/draft": {
    get: {
      tags: ["Solicitações"],
      summary: "Carregar rascunho da solicitação",
      description:
        "Retorna o rascunho retomável da solicitação do usuário autenticado (RF19). " +
        "Quando não existe rascunho (ou expirou após 7 dias), retorna `draft: null`. " +
        "A identidade da conta autenticada é a chave de retomada; um rascunho expirado é removido na leitura e `fullName`/`corporateEmail` são reescritos a partir da conta.",
      operationId: "getRequestDraft",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": { description: "Rascunho atual (ou nulo).", ...json("RequestDraftResponse") },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:create`."),
      },
    },
    put: {
      tags: ["Solicitações"],
      summary: "Salvar rascunho da solicitação",
      description:
        "Cria ou atualiza o rascunho retomável da solicitação do usuário autenticado (RF19). " +
        "Um único rascunho por usuário; o payload é validado estruturalmente e " +
        "`identification.fullName`/`corporateEmail` são reescritos a partir da conta autenticada.",
      operationId: "putRequestDraft",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/SaveRequestDraftPayload" },
          },
        },
      },
      responses: {
        "200": { description: "Rascunho salvo.", ...json("RequestDraftResponse") },
        "400": error("JSON inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:create`."),
        "422": error("Payload inválido.", "ValidationErrorResponse"),
      },
    },
    delete: {
      tags: ["Solicitações"],
      summary: "Descartar rascunho da solicitação",
      description:
        "Remove o rascunho retomável da solicitação do usuário autenticado (RF19). Operação idempotente.",
      operationId: "deleteRequestDraft",
      security: [{ cookieAuth: [] }],
      responses: {
        "204": { description: "Rascunho descartado (ou inexistente)." },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:create`."),
      },
    },
  },

  "/requests/assignees": {
    get: {
      tags: ["Solicitações"],
      summary: "Listar responsáveis atribuíveis",
      description:
        "Lista os Responsáveis atribuíveis (profissional ativo, usuário ativo e perfil analista). Leitura liberada aos perfis internos.",
      operationId: "getAssignees",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Responsáveis atribuíveis, ordenados por nome.",
          content: {
            "application/json": {
              schema: {
                type: "array",
                items: { $ref: "#/components/schemas/AssigneeSummary" },
              },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `assignee_directory:read`."),
      },
    },
  },

  "/requests/duplicates/check": {
    post: {
      tags: ["Solicitações"],
      summary: "Verificar duplicidade da Demanda",
      description:
        "Consulta o corpus público curado ao concluir a aba de Demanda (RF16). " +
        "Público no modo `PUBLIC` e com sessão obrigatória no modo `AUTHENTICATED`; sujeito a rate limit por IP. " +
        "A resposta nunca ecoa o texto enviado e pode trazer apenas `publicId`, `title`, `summary`, `category`, `status` e `period`. " +
        "A faixa é binária: `high` com até 3 itens ou `none` com lista vazia. " +
        'Flag desligada, índice indisponível ou falha de busca degradam para `200` com `confidence: "none"` e `items: []`. ' +
        "Abertas e concluídas com texto tarjado formam um único corpus; templates de fallback não entram no índice e o alerta exige match em título/resumo, ignorando match apenas de Categoria/período (issue #277). " +
        "O texto passa pelo gate de PII e cai para o template do respectivo Status quando há suspeita. " +
        "O Alerta não vincula registros nem altera Status — a Marcação de duplicidade é o ato formal do RF25.",
      operationId: "postDuplicateCheck",
      security: [{}, { cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/DuplicateCheckRequest" },
            example: {
              demand: {
                title: "Automatizar conciliação bancária",
                requestType: "Automação",
                category: "Automação",
                processName: "Conciliação bancária mensal",
                description: "Conferência manual de extratos e lançamentos.",
                problem: "Retrabalho e risco de divergência no fechamento.",
                expectedResult: "Conciliação automática com trilha de conferência.",
                justification: "Reduzir esforço manual do time financeiro.",
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description:
            "Faixa de confiança e itens públicos do Alerta de duplicidade. Resposta com `Cache-Control: no-store`.",
          headers: {
            "Cache-Control": {
              description: "Impede cache da resposta com dados de terceiros.",
              schema: { type: "string", example: "no-store" },
            },
          },
          ...json("DuplicateCheckResponse"),
        },
        "401": error("Modo AUTHENTICATED sem sessão válida."),
        "422": error(
          "Corpo inválido, campo obrigatório ausente ou chave desconhecida.",
          "ValidationErrorResponse",
        ),
        "429": error("Muitas requisições (rate limit por IP)."),
        "500": error("Falha interna genérica, sem detalhe do corpus."),
      },
    },
  },

  "/requests/{protocol}": {
    get: {
      tags: ["Solicitações"],
      summary: "Consultar solicitação pelo protocolo",
      description:
        "Consulta pública (`PUBLIC`) ou autenticada (`AUTHENTICATED`, restrita às solicitações do usuário logado).",
      operationId: "getRequestsByProtocol",
      security: [{}, { cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": { description: "Detalhe público da solicitação.", ...json("PublicRequestDetail") },
        "400": error("Protocolo inválido."),
        "401": error("Modo AUTHENTICATED sem sessão válida."),
        "404": error("Protocolo não encontrado ou de terceiro (anti-enumeração)."),
      },
    },
    patch: {
      tags: ["Solicitações"],
      summary: "Editar a própria solicitação enviada",
      description:
        "Edição do Solicitante titular (Posse por `requester_user_id`), separada da edição interna. " +
        "Somente com Status `Solicitação enviada` e sem avaliação registrada em `triages`; a elegibilidade é revalidada na gravação, sob lock, no padrão do cancelamento (RF07). " +
        "Analista atribuído não bloqueia a edição. `fullName`/`corporateEmail` enviados são ignorados. " +
        "`schedulePreferences`, quando presente, substitui os horários; ausente preserva os atuais. Anexos são somente adicionados, com máximo total de 5 por solicitação (10 MB por arquivo; PDF, DOCX, XLSX, PNG ou JPG/JPEG). " +
        "Aceita JSON ou multipart com uma parte JSON `payload` e até 5 partes `attachments`. Quando nada muda, não há gravação nem auditoria.",
      operationId: "patchRequesterRequest",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          ...protocolParam,
          description: "Protocolo da solicitação do titular autenticado.",
          schema: { ...protocolParam.schema, pattern: "\\S" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RequesterUpdatePayload" },
          },
          "multipart/form-data": {
            schema: {
              type: "object",
              required: ["payload"],
              properties: {
                payload: { $ref: "#/components/schemas/RequesterUpdatePayload" },
                attachments: {
                  type: "array",
                  maxItems: 5,
                  items: { type: "string", format: "binary" },
                  description:
                    "Novos anexos. O limite total é 5 por solicitação, contando anexos ativos existentes e os de Pendências.",
                },
              },
            },
            encoding: {
              payload: { contentType: "application/json" },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Edição aplicada, ou `updated: false` quando nada mudou.",
          ...json("RequesterUpdateResponse"),
        },
        "400": error(
          "Protocolo vazio; payload multipart inválido; categoria inexistente/inativa; arquivo fora dos tipos/tamanho permitidos; ID de anexo não removível; ou limite total de 5 anexos ativos excedido.",
        ),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:track`."),
        "404": error(
          "Protocolo inexistente, de terceiro ou sem vínculo com a conta (anti-enumeração).",
        ),
        "422": error(
          "Payload inválido ou solicitação inelegível (Status diferente de `Solicitação enviada` ou triagem registrada) — `rf27_not_eligible`.",
        ),
      },
    },
  },

  "/requests/{protocol}/internal": {
    get: {
      tags: ["Solicitações"],
      summary: "Consulta administrativa de solicitação",
      description:
        "Retorna os blocos completos, status, vínculo de duplicidade (`duplicateOfProtocol` e `duplicateProtocols`), priorização, responsáveis, anexos, pendências e estado de leitura. " +
        "Exige `request:read` + Custódia do Responsável da triagem ou do Designado do mapeamento corrente. " +
        "Sem `internal_note:read` na linha, `internalObservations` vem `null`; sem `pending_item:read`, " +
        "`pendingSummary`/`unread` vêm zerados e `correctionAlert` vem `null`.",
      operationId: "getInternalRequestByProtocol",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": { description: "Detalhe interno da solicitação.", ...json("InternalRequestDetail") },
        "401": error("Sem cookie ou token inválido/expirado."),
        "403": error("Sem `request:read`."),
        "404": error("Protocolo inexistente ou fora da Custódia (`request_not_found`)."),
      },
    },
    patch: {
      tags: ["Solicitações"],
      summary: "Atualização interna de solicitação",
      description:
        "Substitui os blocos editáveis (`requester`, `demand`, `operational`, `complementary`). " +
        "Chave ausente = campo limpo (NULL). Exige `request:write` + Custódia do Responsável da triagem ou do mapeamento corrente; quem escreve sem `request:read` recebe `200 { protocol, updated: true }` em vez do detalhe.",
      operationId: "patchInternalRequestByProtocol",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateInternalRequestPayload" },
          },
        },
      },
      responses: {
        "200": {
          description: "Solicitação atualizada (detalhe) ou acknowledgement sem `request:read`.",
          content: {
            "application/json": {
              schema: {
                oneOf: [
                  { $ref: "#/components/schemas/InternalRequestDetail" },
                  { $ref: "#/components/schemas/RequestMutationAcknowledgement" },
                ],
              },
            },
          },
        },
        "400": error("Payload inválido."),
        "401": error("Sem cookie de sessão."),
        "403": error("Sem `request:write`."),
        "404": error("Protocolo inexistente ou fora da Custódia (`request_not_found`)."),
        "422": error("Erro de validação com `fields`.", "ValidationErrorResponse"),
      },
    },
  },

  "/requests/{protocol}/triage": {
    get: {
      tags: ["Triagem"],
      summary: "Consultar triagem da solicitação",
      description:
        "Retorna a triagem vigente (a última criada) ou `null` se ainda não houver. Exige `triage:read` + Custódia do Responsável da triagem **ou** do mapeamento corrente; fora dela responde `403`.",
      operationId: "getTriage",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": {
          description: "Triagem vigente (ou null).",
          content: {
            "application/json": {
              schema: {
                type: "object",
                allOf: [{ $ref: "#/components/schemas/TriagemResponse" }],
                nullable: true,
              },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error(
          "Sem `triage:read` ou Custódia do Responsável da triagem ou do mapeamento corrente.",
        ),
        "404": error("Protocolo inexistente (`request_not_found`)."),
      },
    },
    post: {
      tags: ["Triagem"],
      summary: "Criar triagem da solicitação",
      description:
        "Cria uma nova triagem (append — cada chamada gera um novo registro). A troca de categoria e a transição de status acontecem na mesma transação. " +
        "Perfis: Administrador ou Analista responsável; Visualizador é somente leitura.",
      operationId: "saveTriage",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/CreateTriagePayload" },
          },
        },
      },
      responses: {
        "201": { description: "Triagem criada.", ...json("TriagemResponse") },
        "400": error("Payload inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `triage:write` ou Custódia da linha."),
        "404": error("Protocolo inexistente (`request_not_found`)."),
        "409": error("Conflito de estado (ex.: transição concorrente)."),
        "422": error("Erro de validação da triagem; pode conter `fields`."),
      },
    },
  },

  "/requests/{protocol}/tracking": {
    get: {
      tags: ["Solicitações"],
      summary: "Acompanhamento do solicitante",
      description:
        "Acompanhamento bimodal. Cookie de sessão do Solicitante → `mode: authenticated`; identidade pública (protocolo + nome + e-mail) via `X-Requester-Identity` → `mode: public`. " +
        "O recorte exclui triagem, priorização e notas internas. Apenas o modo autenticado informa canEdit/canReopen e, para titular direto elegível, closureRef. " +
        "A Solicitação duplicada informa a principal em `duplicateOfProtocol`; a lista reversa não é exposta no Acompanhamento.",
      operationId: "getTracking",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [protocolParam, requesterIdentityHeaderParam],
      responses: {
        "200": {
          description: "Detalhe de acompanhamento.",
          headers: {
            "Cache-Control": { schema: { type: "string", example: "private, no-store" } },
          },
          ...json("TrackingResponse"),
        },
        "401": error("Identidade ausente/divergente ou sessão inválida."),
        "403": error(
          "Sessão sem `request:track` ou verificação indisponível no modo AUTHENTICATED.",
        ),
        "404": error("Protocolo não encontrado ou de terceiro (anti-enumeração)."),
      },
    },
  },

  "/requests/{protocol}/attachments/{attachmentId}": {
    get: {
      tags: ["Solicitações"],
      summary: "Baixar anexo da solicitação",
      description:
        "Download autorizado de anexo de solicitação ou Pendência. " +
        "Sessão interna exige `request:read` + Custódia do Responsável da triagem ou do mapeamento corrente; " +
        "o Solicitante autenticado baixa os anexos da própria solicitação com `request:track` em `own`. " +
        "Sem sessão, usa a mesma prova de identidade do acompanhamento (protocolo + nome + e-mail) no modo `PUBLIC`. " +
        "Anexos de Mensagem da Conversa respondem 404 aqui e usam a rota própria da Conversa. " +
        "O binário nunca é servido pela rota estática `/uploads`.",
      operationId: "downloadRequestAttachment",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [
        protocolParam,
        {
          name: "attachmentId",
          in: "path",
          required: true,
          description: "Identificador do anexo vinculado à solicitação.",
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses: {
        "200": {
          description:
            "Conteúdo binário do anexo. O `Content-Type` é o MIME persistido, " +
            "restrito à allowlist de anexos, e `Content-Disposition` usa o nome original.",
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
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
              binaryAttachment,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": binaryAttachment,
            "image/png": binaryAttachment,
            "image/jpeg": binaryAttachment,
          },
        },
        "400": error("Protocolo ou `attachmentId` inválido."),
        "401": error("Sessão inválida ou identidade pública ausente/divergente."),
        "403": error(
          "Sessão sem `request:read`/`request:track` ou verificação indisponível no modo AUTHENTICATED.",
        ),
        "404": error("Solicitação ou anexo não encontrado (anti-enumeração)."),
        "429": error("Muitas tentativas de identidade pública (rate-limit)."),
      },
    },
  },

  "/requests/{protocol}/reopen": {
    post: {
      tags: ["Solicitações"],
      summary: "Reabrir solicitação encerrada",
      description:
        "O titular direto com sessão e `request:track` em `own` pode reabrir um encerramento vigente em Concluído (16) ou Cancelado (17). " +
        "O servidor preserva o protocolo, retorna ao status 1, atualiza as projeções e grava a auditoria na mesma transação. " +
        "O acompanhamento público e o vínculo por e-mail não autorizam esta operação.",
      operationId: "postReopenRequest",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          ...protocolParam,
          schema: { ...protocolParam.schema, pattern: "\\S" },
        },
      ],
      requestBody: { required: true, ...json("ReopenRequestPayload") },
      responses: {
        "200": {
          description: "Solicitação reaberta após commit.",
          ...json("ReopenRequestResponse"),
        },
        "400": error("Protocolo vazio ou composto apenas por espaços."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sessão sem a permissão request:track."),
        "404": error("Protocolo inexistente ou sem vínculo direto com o solicitante autenticado."),
        "409": error(
          "Estado inelegível ou referência de encerramento obsoleta (rf02_closure_conflict).",
        ),
        "422": error("Payload inválido.", "ValidationErrorResponse"),
      },
    },
  },

  "/requests/{protocol}/cancel": {
    post: {
      tags: ["Solicitações"],
      summary: "Cancelar solicitação antes da triagem",
      description:
        "Disponível ao solicitante autenticado com vínculo direto, no estado Solicitação enviada e sem avaliação registrada.",
      operationId: "postCancelRequest",
      security: [{ cookieAuth: [] }],
      parameters: [
        {
          ...protocolParam,
          description:
            "Protocolo de rastreio. Deve conter ao menos um caractere que não seja espaço em branco.",
          schema: { ...protocolParam.schema, pattern: "\\S" },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CancelRequestPayload" } },
        },
      },
      responses: {
        "200": { description: "Solicitação cancelada.", ...json("CancelRequestResponse") },
        "400": error("Protocolo vazio ou composto apenas por espaços em branco."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem permissão para cancelar."),
        "404": error("Protocolo não encontrado para o titular autenticado."),
        "409": error("Conflito com outra alteração ou ciclo obsoleto (rf07_cycle_conflict)."),
        "422": error("Justificativa inválida ou solicitação inelegível (rf07_not_eligible)."),
      },
    },
  },

  "/requests/{protocol}/duplicates": {
    get: {
      tags: ["Solicitações"],
      summary: "Possíveis duplicidades no Acompanhamento",
      description:
        "Seção do Acompanhamento (RF16 — issue #211). Usa a mesma credencial dual do `tracking`: cookie de sessão do Solicitante ou `X-Requester-Identity` no modo `PUBLIC`. " +
        "Espelha a autorização do Acompanhamento (Posse, modo de acesso e, com sessão, a permissão `request:track`) e exclui a própria Solicitação. " +
        "Se a própria Solicitação não estiver publicada, a resposta é vazia. " +
        "Usa o mesmo corpus de abertas e concluídas com texto tarjado e exige match em título/resumo, ignorando match apenas de Categoria/período (issue #277). " +
        "Sujeito a rate limit por IP e com `Cache-Control: no-store`, porque a resposta varia por chamador. " +
        "O DTO é o mesmo do Alerta de duplicidade, com a mesma regra binária `high`/`none`, no máximo 3 itens e sem Protocolo, medida de Similaridade, total ou PII.",
      operationId: "getRequestDuplicates",
      security: [{ cookieAuth: [] }, { requesterIdentity: [] }],
      parameters: [protocolParam, requesterIdentityHeaderParam],
      responses: {
        "200": {
          description:
            "Itens públicos de possível duplicidade, sem a própria Solicitação. Resposta vazia quando a flag está desligada, o índice não está pronto ou a Solicitação não está publicada.",
          ...json("DuplicateCheckResponse"),
        },
        "400": error("Protocolo inválido."),
        "401": error("Identidade ausente/divergente ou sessão inválida."),
        "403": error(
          "Sessão sem `request:track` ou verificação indisponível no modo AUTHENTICATED.",
        ),
        "404": error("Protocolo não encontrado ou de terceiro."),
      },
    },
  },

  "/requests/{protocol}/status": {
    patch: {
      tags: ["Solicitações"],
      summary: "Trocar status da solicitação",
      description:
        "Troca única de status (Motor de Status v4). Administrador tem bypass de perfil/restrição; o responsável com custódia só transita para status com `triageMode = free` ou `mappingMode = free` e nunca restrito. " +
        "Toda transição exige `justification`; destino público exige `lastTechnicalMessage`. Status igual ao atual → 422; status inativo → 409; Visualizador é somente leitura. " +
        "O Status 19 (`Duplicada`) não é alvo desta rota (`409 rf25_use_mark_duplicate`) e a Solicitação nele é imutável (`409 rf25_duplicate_immutable`): use a conclusão da Triagem ou `POST /requests/{protocol}/mark-duplicate`.",
      operationId: "patchRequestStatus",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/UpdateStatusPayload" },
          },
        },
      },
      responses: {
        "200": { description: "Status alterado.", ...json("UpdateStatusResponse") },
        "400": error("Payload inválido ou retorno público ausente."),
        "401": error("Sem sessão ou token inválido."),
        "403": error(
          "Sem `request:status_change`; alvo restrito ou fora do modo `free` exige `request:status_override` global (`request_status_override_required`).",
        ),
        "404": error("Protocolo inexistente, fora da Custódia ou status de destino inexistente."),
        "409": error(
          "Status de destino inativo, conflito de concorrência, saída de Concluído/Cancelado sem reabertura formal (rf02_use_reopen), alvo 19 (`rf25_use_mark_duplicate`) ou Solicitação em 19 (`rf25_duplicate_immutable`).",
        ),
        "422": error("Status de destino igual ao atual ou erro de estado."),
      },
    },
  },

  "/requests/{protocol}/mark-duplicate": {
    post: {
      tags: ["Solicitações"],
      summary: "Marcar solicitação como duplicada",
      description:
        "RF25 (issue #304): vincula a Solicitação duplicada à principal informada e a move para o Status 19 (`Duplicada`) na mesma transação do vínculo e da Auditoria `request.mark_duplicate`. " +
        "Exige `request:status_change` + Custódia da duplicada e da principal (Responsável da triagem ou do mapeamento corrente; `all` para Administrador/Admin Root). " +
        "Sem Custódia ou protocolo inexistente responde o mesmo 404 `request_not_found`. " +
        "O Status 19 precisa estar ativo, terminal, não restrito, inelegível ao corpus e com `mappingMode = none`; `triageMode = conclusion_only` é a saída de Triagem restaurada e convive com a Marcação. O nome vigente no catálogo é usado na resposta e na Auditoria. " +
        "O vínculo é um-para-muitos sem cadeia e imutável nesta fatia; não há Notificação pós-commit.",
      operationId: "postMarkDuplicate",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/MarkDuplicatePayload" },
          },
        },
      },
      responses: {
        "200": {
          description: "Solicitação marcada como duplicada.",
          ...json("MarkDuplicateResponse"),
        },
        "400": error("Protocolo vazio ou payload inválido (schema estrito)."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:status_change`."),
        "404": error(
          "Protocolo da duplicada ou da principal inexistente ou fora da Custódia (`request_not_found`).",
        ),
        "409": error(
          "Duplicada em Status terminal (`rf25_duplicate_terminal`), principal já duplicada (`rf25_primary_is_duplicate`), duplicada já principal (`rf25_duplicate_has_duplicates`), duplicada já vinculada (`rf25_already_duplicate`), Status 19 indisponível (`rf25_status_unavailable`) ou conflito de concorrência (`rf25_concurrent_change`).",
        ),
        "422": error("A principal é a própria duplicada (`rf25_self_duplicate`)."),
      },
    },
  },

  "/requests/{protocol}/internal/assignee": {
    patch: {
      tags: ["Solicitações"],
      summary: "Atribuir responsável interno",
      description:
        "Define/remove o responsável de triagem (`assigneeId`) ou o designado do mapeamento (`mappingAssigneeId`) — exatamente um por chamada. " +
        "Nesta rota ambos são `users.user_id` numérico em string. Exige `request:assign` + Custódia do Responsável da triagem ou do mapeamento corrente; na matriz base, só Administrador e Admin Root atribuem.",
      operationId: "patchInternalAssignee",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AssignAnalystPayload" },
          },
        },
      },
      responses: {
        "200": { description: "Responsável atualizado.", ...json("InternalRequestDetail") },
        "400": error(
          "Payload inválido (não informou exatamente um dos campos), responsável inativo ou perfil não atribuível.",
        ),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:assign`."),
        "404": error("Protocolo inexistente ou fora da Custódia (`request_not_found`)."),
        "409": error("Estado ou custódia mudou durante a atribuição."),
      },
    },
  },

  "/requests/{protocol}/assignee": {
    patch: {
      tags: ["Solicitações"],
      summary: "Atribuir Responsável (legado)",
      description:
        "Rota legada de atribuição por `professionalId` (UUID de `details_professional`). Use `PATCH /requests/{protocol}/internal/assignee`. " +
        "⚠ O schema atual aceita `{}` e remove o responsável silenciosamente.",
      operationId: "patchAssignee",
      deprecated: true,
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/AssignRequestPayload" },
          },
        },
      },
      responses: {
        "200": { description: "Responsável atribuído.", ...json("AssignRequestResponse") },
        "400": error(
          "UUID inválido, profissional inexistente, inativo ou com perfil não atribuível.",
        ),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem `request:assign`."),
        "404": error("Protocolo inexistente ou fora da Custódia (`request_not_found`)."),
        "409": error("Estado ou custódia mudou durante a atribuição."),
      },
    },
  },
};
