import { error } from "../components/responses.ts";

export default {
  "/portal-config": {
    get: {
      tags: ["Configuração do portal"],
      summary: "Consultar configuração do portal",
      description:
        "Configuração consolidada (pública). Retorna um objeto plano com platformName, solicitationMode, protocolMask, theme, assets, categories, statuses e prioritizationWeights.",
      operationId: "getPortalConfig",
      security: [],
      responses: {
        "200": {
          description: "Configuração consolidada do portal.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PortalConfig" },
            },
          },
        },
      },
    },
  },
  "/portal-config/sections": {
    get: {
      tags: ["Configuração do portal"],
      summary: "Consultar seções legíveis da configuração do portal",
      description:
        "Configuração do portal recortada pelas seções legíveis ao ator. Exige ao menos uma chave de leitura de seção — `theme:read`, `category:read`, `status:read`, " +
        "`portal_setting:read` ou `prioritization_config:read` — e devolve apenas as seções que o ator pode ler: " +
        "`portal_setting:read` → platformName, solicitationMode, protocolMask; `theme:read` → theme, assets; " +
        "`category:read` → categories; `status:read` → statuses; `prioritization_config:read` → prioritizationWeights. " +
        "A projeção pública de `GET /portal-config` permanece sem chave.",
      operationId: "getReadableSections",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Configuração recortada pelas seções legíveis ao ator.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PortalSections" },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sem nenhuma chave de leitura do portal."),
      },
    },
  },
  "/portal-config/export.sql": {
    get: {
      tags: ["Configuração do portal"],
      summary: "Exportar estrutura SQL do banco",
      description:
        "Baixa a estrutura do schema público do PostgreSQL, sem dados, exclusivamente para o perfil base Administrador.",
      operationId: "exportPortalSchemaSql",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Arquivo SQL com tipos, sequences, tabelas, restrições, índices e views.",
          content: { "application/sql": { schema: { type: "string" } } },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Acesso restrito ao perfil Administrador."),
      },
    },
  },
  "/portal-config/access": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar modo de acesso do portal",
      description:
        "Altera o modo de abertura do portal (`PUBLIC` ou `AUTHENTICATED`). Exige perfil `Administrador`.",
      operationId: "updatePortalAccess",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PortalAccessPatchBody" },
          },
        },
      },
      responses: {
        "200": {
          description: "Modo de acesso alterado com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["solicitationMode"],
                properties: {
                  solicitationMode: {
                    type: "string",
                    enum: ["PUBLIC", "AUTHENTICATED"],
                    example: "PUBLIC",
                  },
                },
              },
            },
          },
        },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
  "/portal-config/identity": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar identidade do portal",
      description:
        "Altera o nome da plataforma (`platformName`) e/ou a máscara do protocolo (`protocolMask`). Exige perfil `Administrador`.",
      operationId: "updatePortalIdentity",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PortalIdentityPatchBody" },
          },
        },
      },
      responses: {
        "200": {
          description: "Identidade alterada com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["platformName", "protocolMask"],
                properties: {
                  platformName: { type: "string", example: "MAAT" },
                  protocolMask: { type: "string", example: "MAAT" },
                },
              },
            },
          },
        },
        "400": error("Body inválido (informe ao menos um campo)."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
  "/portal-config/inactivity-threshold": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar limite de inatividade do dashboard",
      description:
        "Atualiza o limite de inatividade em milissegundos. Exige `portal_setting:manage`.",
      operationId: "updateDashboardInactivityThreshold",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["inactivityThresholdMs"],
              properties: {
                inactivityThresholdMs: {
                  type: "integer",
                  minimum: 1,
                  example: 432000000,
                },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Limite de inatividade atualizado.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["inactivityThresholdMs"],
                properties: {
                  inactivityThresholdMs: { type: "integer", example: 432000000 },
                },
              },
            },
          },
        },
        "400": {
          description: "Body inválido.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "401": {
          description: "Sem sessão ou token inválido.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
        "403": {
          description: "Sessão sem a permissão `portal_setting:manage`.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ErrorResponse" },
            },
          },
        },
      },
    },
  },
  "/portal-config/theme": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar Aparência do portal",
      description:
        "Altera a Aparência completa (light/dark) de forma atômica. Exige perfil `Administrador`.",
      operationId: "updatePortalTheme",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PortalThemePatchBody" },
          },
        },
      },
      responses: {
        "200": {
          description: "Aparência alterada com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["theme"],
                properties: { theme: { $ref: "#/components/schemas/PortalTheme" } },
              },
            },
          },
        },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
  "/portal-config/assets": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar assets do portal",
      description:
        "Altera assets (logo, avatar, login image, favicon em claro/escuro) via multipart/form-data. Aceita JSON na parte `assets` e/ou arquivos binários. Exige perfil `Administrador`.",
      operationId: "updatePortalAssets",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: {
                assets: {
                  type: "string",
                  description:
                    "JSON com chaves de asset (URLs diretas), enviado como CAMPO DE TEXTO (não arquivo). " +
                    'Ex: {"logoLightUrl": "/uploads/portal/logo-light.png", "logoUsePrimaryColor": false}.',
                  example:
                    '{"logoLightUrl":"/uploads/portal/logo-light.png","logoUsePrimaryColor":false}',
                },
                // Arquivos binários individuais (campos de upload, opcionais):
                logoLightUrl: {
                  type: "string",
                  format: "binary",
                  description: "Imagem PNG/SVG (máx 2MB).",
                },
                logoDarkUrl: {
                  type: "string",
                  format: "binary",
                  description: "Imagem PNG/SVG (máx 2MB).",
                },
                avatarLightUrl: {
                  type: "string",
                  format: "binary",
                  description: "Imagem JPG/PNG (máx 2MB).",
                },
                avatarDarkUrl: {
                  type: "string",
                  format: "binary",
                  description: "Imagem JPG/PNG (máx 2MB).",
                },
                loginImageLightUrl: {
                  type: "string",
                  format: "binary",
                  description: "Imagem JPG/PNG/WEBP (máx 5MB).",
                },
                loginImageDarkUrl: {
                  type: "string",
                  format: "binary",
                  description: "Imagem JPG/PNG/WEBP (máx 5MB).",
                },
                faviconLightUrl: {
                  type: "string",
                  format: "binary",
                  description: "Ícone ICO/SVG/PNG (máx 1MB).",
                },
                faviconDarkUrl: {
                  type: "string",
                  format: "binary",
                  description: "Ícone ICO/SVG/PNG (máx 1MB).",
                },
              },
            },
            encoding: {
              assets: { contentType: "application/json" },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Assets alterados com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["assets"],
                properties: { assets: { $ref: "#/components/schemas/PortalAssets" } },
              },
            },
          },
        },
        "400": error("Body inválido, JSON malformado ou nenhum asset informado."),
        "413": error("Arquivo excede o limite de tamanho da chave."),
        "415": error("MIME/extensão não permitido para a chave."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
  "/portal-config/categories": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar categorias do portal",
      description:
        "Substitui a lista completa de categorias de forma atômica. `isPubliclyListable` é obrigatório em cada item e controla a elegibilidade da Categoria para o corpus de duplicidade: alterná-lo suprime ou republica, na mesma transação, as projeções das Solicitações da Categoria. Exige perfil `Administrador`.",
      operationId: "updatePortalCategories",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PortalCategoriesPatchBody" },
          },
        },
      },
      responses: {
        "200": {
          description: "Categorias alteradas com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["categories"],
                properties: {
                  categories: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PortalCategory" },
                  },
                },
              },
            },
          },
        },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
  "/portal-config/statuses": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar status do ciclo do portal",
      description:
        "Substitui a lista completa de status do ciclo de forma atômica. Statuses de núcleo são imutáveis; a elegibilidade para o corpus do 16 (ligado) e do 17 (desligado) também é fixa. `isDuplicateCorpusEligible` é obrigatório em cada item. Alterar elegibilidade, `isActive`, `isTerminal` ou `isRestricted` reavalia, na mesma transação, as projeções das Solicitações do Status. `isPaused` é somente leitura nas respostas e definido por migration/seed; não pode ser enviado neste PATCH. Exige perfil `Administrador`.",
      operationId: "updatePortalStatuses",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PortalStatusesPatchBody" },
            example: {
              statuses: [
                {
                  id: 1,
                  name: "Solicitação enviada",
                  isCore: true,
                  isPublic: true,
                  isTerminal: false,
                  triageMode: "none",
                  mappingMode: "none",
                  isRestricted: false,
                  tone: "neutral",
                  isActive: true,
                },
                {
                  id: 3,
                  name: "Em triagem",
                  isCore: true,
                  isPublic: true,
                  isTerminal: false,
                  triageMode: "free",
                  mappingMode: "none",
                  isRestricted: false,
                  tone: "info",
                  isActive: true,
                },
                {
                  id: 4,
                  name: "Pendente de informações",
                  isCore: true,
                  isPublic: true,
                  isTerminal: false,
                  triageMode: "free",
                  mappingMode: "free",
                  isRestricted: false,
                  tone: "warning",
                  isActive: true,
                },
                {
                  id: 6,
                  name: "Mapeamento agendado",
                  isCore: true,
                  isPublic: false,
                  isTerminal: false,
                  triageMode: "none",
                  mappingMode: "conclusion_only",
                  isRestricted: false,
                  tone: "info",
                  isActive: true,
                },
                {
                  id: 7,
                  name: "Em mapeamento",
                  isCore: true,
                  isPublic: true,
                  isTerminal: false,
                  triageMode: "none",
                  mappingMode: "free",
                  isRestricted: false,
                  tone: "info",
                  isActive: true,
                },
                {
                  id: 16,
                  name: "Concluído",
                  isCore: true,
                  isPublic: true,
                  isTerminal: true,
                  triageMode: "conclusion_only",
                  mappingMode: "conclusion_only",
                  isRestricted: false,
                  tone: "success",
                  isActive: true,
                },
                {
                  id: 17,
                  name: "Cancelado",
                  isCore: true,
                  isPublic: true,
                  isTerminal: true,
                  triageMode: "conclusion_only",
                  mappingMode: "conclusion_only",
                  isRestricted: false,
                  tone: "error",
                  isActive: true,
                },
              ],
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Status alterados com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["statuses"],
                properties: {
                  statuses: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PortalStatus" },
                  },
                },
              },
            },
          },
        },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
        "409": error(
          "Violação de Status core. Códigos estáveis: `core_status_missing`, `core_status_removed`, `core_status_renamed`, `core_status_forced`, `core_status_forced_inactive`, `core_status_locked`, `core_status_corpus_eligibility_locked`.",
        ),
      },
    },
  },
  "/portal-config/prioritization-weights": {
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar pesos de priorização",
      description:
        "Altera os pesos (inteiro 1–10) de todos os critérios de priorização de forma atômica. Exige perfil `Administrador`.",
      operationId: "updatePortalPrioritizationWeights",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/PortalPrioritizationWeightsPatchBody" },
          },
        },
      },
      responses: {
        "200": {
          description: "Pesos alterados com sucesso.",
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["prioritizationWeights"],
                properties: {
                  prioritizationWeights: {
                    $ref: "#/components/schemas/PrioritizationWeights",
                  },
                },
              },
            },
          },
        },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
  "/portal-config/duplicates": {
    get: {
      tags: ["Configuração do portal"],
      summary: "Consultar configuração de detecção de duplicidade",
      description:
        "Devolve a flag de detecção de duplicidade e a janela de conclusão (1..36 meses) vigentes. " +
        "A seção não faz parte da projeção pública de `GET /portal-config` nem de `GET /portal-config/sections`; " +
        "exige `portal_setting:read`.",
      operationId: "getPortalDuplicateDetection",
      security: [{ cookieAuth: [] }],
      responses: {
        "200": {
          description: "Configuração de detecção de duplicidade vigente.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DuplicateDetectionSettings" },
            },
          },
        },
        "401": error("Sem sessão ou token inválido."),
        "403": error("Sessão sem a permissão `portal_setting:read`."),
      },
    },
    patch: {
      tags: ["Configuração do portal"],
      summary: "Alterar configuração de detecção de duplicidade",
      description:
        "Altera a flag de detecção de duplicidade e a janela de conclusão (1..36 meses) de forma atômica e auditada. Com a flag desligada, `POST /requests/duplicates/check` responde vazio e o índice não é construído. Exige perfil `Administrador`.",
      operationId: "updatePortalDuplicateDetection",
      security: [{ cookieAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/DuplicateDetectionPatchBody" },
          },
        },
      },
      responses: {
        "200": {
          description: "Configuração de detecção de duplicidade alterada com sucesso.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/DuplicateDetectionSettings" },
            },
          },
        },
        "400": error("Body inválido."),
        "401": error("Sem sessão ou token inválido."),
        "403": error("Perfil sem acesso (apenas Administrador)."),
      },
    },
  },
};
