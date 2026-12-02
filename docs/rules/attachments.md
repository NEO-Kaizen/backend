# Anexos — visualização e download (RF09)

Solicitantes e o time interno visualizam e baixam os **Anexos** de uma
solicitação — os enviados na abertura e os enviados em resposta a Pendências.
Todo acesso é registrado na trilha de auditoria (RN13). O formato do fio
(rotas, headers, códigos de erro) está em `src/docs/paths/attachments.ts`.

## Quem pode baixar

A decisão é tomada a cada requisição, no service, sobre a linha da solicitação.
A sessão é obrigatória.

| Ator                                    | Alcance                                                   | Sem alcance            |
| --------------------------------------- | --------------------------------------------------------- | ---------------------- |
| Qualquer perfil que abriu a solicitação | Posse (`own`): vínculo `requester_user_id` ou e-mail      | —                      |
| Solicitante                             | Só a posse                                                | `404` (não revela)     |
| Analista                                | Solicitações atribuídas a ele (triagem **ou** mapeamento) | `403`, como no detalhe |
| Gestor e Administrador                  | Todas                                                     | —                      |
| Sem sessão (identidade pública/anônimo) | Nenhum                                                    | `401`                  |

- A posse usa a mesma função do acompanhamento (`isRequestOwner`): o vínculo
  direto vence; o e-mail normalizado é o fallback de solicitações antigas.
- O Analista sem custódia recebe `403` (e não `404`) porque já enxerga a
  solicitação pela Fila; a regra é a mesma do `GET /requests/:protocol/internal`.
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

`entity_id` é o protocolo; `change_origin` é `requester` (Solicitante), `admin`
(Administrador) ou `internal` (Analista/Gestor). Tentativas negadas (`403`/`404`)
não geram evento.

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
