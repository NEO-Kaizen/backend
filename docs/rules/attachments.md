# Anexos — visualização e download (RF09)

Solicitantes e o time interno visualizam e baixam os **Anexos** de uma
solicitação — os enviados na abertura e os enviados em resposta a Pendências.
Todo acesso é registrado na trilha de auditoria (RN13). O formato do fio
(rotas, headers, códigos de erro) está em `src/docs/paths/attachments.ts`.

## Quem pode baixar

A sessão é obrigatória. O gate da rota exige `request:track` **ou**
`request:read` (`docs/rbac.md`); a linha é resolvida no service, a cada
requisição, por um destes vínculos:

| Vínculo  | Chave           | Alcança a linha quando…                                                                                       |
| -------- | --------------- | ------------------------------------------------------------------------------------------------------------- |
| Posse    | `request:track` | o ator é o Solicitante da linha (`requester_user_id`; e-mail normalizado como fallback)                       |
| Custódia | `request:read`  | `all`, ou `assigned` com o ator Responsável da triagem **ou** do Mapeamento corrente — a regra do `/internal` |

Nos Perfis base: o Solicitante baixa as próprias solicitações; o Analista, as
que estão sob sua Custódia; Gestor, Administrador e Admin Root, todas.
Perfis customizados seguem as chaves concedidas, nunca o nome do Perfil.

- Linha inexistente ou fora do alcance recebe o `404` uniforme
  (`request_not_found`), sem revelar a existência do protocolo, e registra a
  Tentativa (`request.access_denied`) com as chaves avaliadas — como os demais
  domínios de solicitação.
- Sem sessão (identidade pública/anônimo): `401`.
- A Posse usa a mesma função do acompanhamento (`isRequesterOwner`).
- O Anexo é sempre buscado **dentro** da solicitação autorizada
  (`request_id` + `attachment_id`): trocar só o id na URL não alcança Anexos de
  outra solicitação.

## Visualizar × baixar

- `disposition=inline` abre o arquivo no navegador (PDF e imagens); DOCX/XLSX
  continuam sendo baixados pelo próprio navegador.
- `disposition=attachment` (padrão) força o download com o nome original.
- O ZIP (`/attachments/archive`) reúne todos os Anexos da solicitação em
  `anexos-{protocolo}.zip`. Nomes repetidos ganham sufixo ` (2)`, ` (3)`… e
  separadores de caminho são trocados por `_`.
- Se algum arquivo do ZIP não estiver no armazenamento, **nada** é entregue
  (`attachment_file_unavailable`): um pacote incompleto sem aviso seria pior.

## Auditoria (RN13)

O evento é gravado **antes** de o arquivo sair; se a gravação falhar, a resposta
é erro e o arquivo não é enviado.

| Ação                           | Quando                    | `new_value`     | `note`                    |
| ------------------------------ | ------------------------- | --------------- | ------------------------- |
| `request.view_attachment`      | um Anexo com `inline`     | nome do arquivo | `attachment_id=<uuid>`    |
| `request.download_attachment`  | um Anexo com `attachment` | nome do arquivo | `attachment_id=<uuid>`    |
| `request.download_attachments` | ZIP com todos os Anexos   | `N anexo(s)`    | nomes das entradas do ZIP |

`entity_id` é o protocolo. `change_origin` é `requester` quando o acesso veio
pela Posse, `admin` quando o ator tem `request:status_override` global (mesma
regra de `hasAdministrativeAuditOrigin`, sem comparar nome de Perfil) e
`internal` nos demais casos. Recusas geram apenas `request.access_denied`.

## Detalhes que expõem o link

- `GET /requests/:protocol/internal` e o acompanhamento autenticado
  (`GET /requests/:protocol/tracking` com sessão do dono) preenchem
  `downloadUrl` com o caminho relativo da rota de download e `canDownload: true`.
- O acompanhamento público (identidade sem sessão) e o detalhe público legado
  continuam sem anexos.

## Fora de escopo

- Download com identidade pública (protocolo + nome + e-mail) e a migração dos
  arquivos para armazenamento privado — issue #245. Até lá os arquivos ainda
  ficam sob `UPLOAD_DIR`, que o `app.ts` serve em `/uploads` para os assets do
  portal.
- `downloadUrl` nos Anexos de Pendência (`responseAttachments`): a rota já os
  serve (são linhas da mesma tabela), mas o DTO de Pendências segue com
  `canDownload: false` até a porta pública de #245.
