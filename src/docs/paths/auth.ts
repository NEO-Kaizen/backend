import { error } from "../components/responses.ts";

export default {
  "/auth/login": {
    post: {
      tags: ["Autenticação"],
      summary: "Autenticar usuário",
      description:
        "Autentica o usuário com e-mail e senha. Em caso de sucesso, define um cookie de sessão " +
        "HttpOnly com o token JWT e retorna os dados do usuário (sem a senha).",
      operationId: "authLogin",
      security: [],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/LoginRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Login realizado com sucesso. Cookie `session_id` definido.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginResponse" },
            },
          },
        },
        "400": error("E-mail ou senha ausentes."),
        "401": error("Credenciais inválidas."),
      },
    },
  },
  "/auth/logout": {
    post: {
      tags: ["Autenticação"],
      summary: "Encerrar sessão",
      description:
        "Remove o cookie de sessão do navegador. Idempotente — retorna sucesso mesmo sem sessão ativa.",
      operationId: "authLogout",
      security: [],
      responses: {
        "200": {
          description: "Sessão encerrada com sucesso.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LogoutResponse" },
            },
          },
        },
      },
    },
  },
  "/auth/me": {
    get: {
      tags: ["Autenticação"],
      summary: "Consultar sessão atual",
      description:
        "Retorna os dados do usuário da sessão atual a partir do cookie HttpOnly. " +
        "Valida o JWT e revalida usuário e perfil no banco a cada chamada. " +
        "A consulta é passiva: não renova a janela de inatividade; a renovação explícita é feita por `POST /auth/session/touch`.",
      operationId: "authMe",
      responses: {
        "200": {
          description: "Dados da sessão atual, permissões efetivas e janela de inatividade.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/MeResponse" },
            },
          },
        },
        "401": error(
          "Sem cookie (`unauthenticated`) ou sessão expirada por inatividade (`session_expired`).",
          "AuthenticationErrorResponse",
        ),
      },
    },
  },
  "/auth/session/touch": {
    post: {
      tags: ["Autenticação"],
      summary: "Renovar a janela de inatividade",
      description:
        "Registra atividade do usuário e desloca a janela para `agora + idleTimeoutSeconds`. " +
        "Retorna o bloco `session` atualizado. Se a janela já venceu, responde " +
        "`401 session_expired` e invalida o cookie.",
      operationId: "authSessionTouch",
      responses: {
        "200": {
          description: "Janela renovada.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/SessionInfo" },
            },
          },
        },
        "401": error(
          "Sessão ausente (`unauthenticated`) ou expirada por inatividade (`session_expired`).",
          "AuthenticationErrorResponse",
        ),
        "403": error("Troca de senha obrigatória antes de continuar."),
      },
    },
  },
  "/auth/change-password": {
    put: {
      tags: ["Autenticação"],
      summary: "Trocar senha",
      description:
        "Altera a senha do usuário autenticado. Requer cookie de sessão valido. " +
        "O usuário deve informar a senha atual e a nova senha (confirmada).",
      operationId: "authChangePassword",
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/ChangePasswordRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "Senha alterada com sucesso.",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ChangePasswordResponse" },
            },
          },
        },
        "400": {
          description: "Payload inválido (senhas não conferem ou igual à atual).",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ValidationErrorResponse" },
            },
          },
        },
        "401": error("Sem cookie ou sessão inválida/expirada.", "AuthenticationErrorResponse"),
      },
    },
  },
};
