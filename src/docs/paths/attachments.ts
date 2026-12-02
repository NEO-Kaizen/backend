import { protocolParam } from "../components/parameters.ts";
import { error } from "../components/responses.ts";

const ACCESS_RULES =
  "**Acesso (sessão obrigatória):** o Solicitante baixa os Anexos das próprias solicitações (posse); " +
  "Gestor e Administrador, de qualquer solicitação; Analista, das solicitações atribuídas a ele " +
  "(triagem ou mapeamento). Qualquer perfil baixa os Anexos de uma solicitação que ele mesmo abriu. " +
  "O acesso sem sessão (identidade pública) não é suportado.\n\n" +
  "**Auditoria (RN13):** todo acesso bem-sucedido grava um evento `request.*` em `audit_history` " +
  "antes de o arquivo ser enviado; sem registro, não há download.";

const fileHeaders = {
  "Content-Disposition": {
    schema: { type: "string" },
    description:
      "`attachment` ou `inline`, com `filename` ASCII e `filename*` UTF-8 (RFC 6266/5987).",
  },
  "Cache-Control": { schema: { type: "string", enum: ["private, no-store"] } },
  "X-Content-Type-Options": { schema: { type: "string", enum: ["nosniff"] } },
};

const commonErrors = {
  "401": error("Sem sessão ou token inválido."),
  "403": error(
    "Troca de senha pendente, ou Analista sem atribuição na solicitação (mesma regra do detalhe interno).",
  ),
};

export default {
  "/requests/{protocol}/attachments/archive": {
    get: {
      tags: ["Anexos"],
      summary: "Baixar todos os Anexos da solicitação (ZIP)",
      description:
        "Empacota todos os Anexos da solicitação — os enviados na abertura e os de Pendências — em " +
        "`anexos-{protocol}.zip`. As entradas não são comprimidas (os formatos aceitos já são " +
        "comprimidos); nomes repetidos recebem sufixo ` (2)`, ` (3)`… Se algum arquivo estiver " +
        "indisponível no armazenamento, nada é entregue.\n\n" +
        ACCESS_RULES +
        " Evento: `request.download_attachments`.",
      operationId: "downloadRequestAttachmentsArchive",
      security: [{ cookieAuth: [] }],
      parameters: [protocolParam],
      responses: {
        "200": {
          description: "Arquivo ZIP com os Anexos.",
          headers: fileHeaders,
          content: { "application/zip": { schema: { type: "string", format: "binary" } } },
        },
        ...commonErrors,
        "404": error(
          "Protocolo não encontrado (ou de terceiro, para o Solicitante); `request_has_no_attachments` quando a solicitação não tem Anexos; `attachment_file_unavailable` quando um arquivo não está no armazenamento.",
        ),
      },
    },
  },
  "/requests/{protocol}/attachments/{attachmentId}": {
    get: {
      tags: ["Anexos"],
      summary: "Visualizar ou baixar um Anexo",
      description:
        "Entrega o arquivo de um Anexo da solicitação com o MIME gravado no upload. " +
        "`disposition=inline` abre no navegador (evento `request.view_attachment`); " +
        "`disposition=attachment` (padrão) força o download (evento `request.download_attachment`). " +
        "É a URL exposta em `downloadUrl` nos detalhes interno e de acompanhamento autenticado.\n\n" +
        ACCESS_RULES,
      operationId: "downloadRequestAttachment",
      security: [{ cookieAuth: [] }],
      parameters: [
        protocolParam,
        {
          name: "attachmentId",
          in: "path",
          required: true,
          description: "Identificador do Anexo (`attachments.attachment_id`).",
          schema: { type: "string", format: "uuid" },
        },
        {
          name: "disposition",
          in: "query",
          required: false,
          description: "`inline` para visualizar; `attachment` para baixar.",
          schema: { type: "string", enum: ["inline", "attachment"], default: "attachment" },
        },
      ],
      responses: {
        "200": {
          description: "Conteúdo do Anexo.",
          headers: fileHeaders,
          content: {
            "application/pdf": { schema: { type: "string", format: "binary" } },
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
              schema: { type: "string", format: "binary" },
            },
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {
              schema: { type: "string", format: "binary" },
            },
            "image/png": { schema: { type: "string", format: "binary" } },
            "image/jpeg": { schema: { type: "string", format: "binary" } },
          },
        },
        "400": error("`attachmentId` não é um UUID ou `disposition` inválido."),
        ...commonErrors,
        "404": error(
          "Protocolo não encontrado (ou de terceiro, para o Solicitante), Anexo inexistente nesta solicitação, ou `attachment_file_unavailable` quando o arquivo não está no armazenamento.",
        ),
      },
    },
  },
};
