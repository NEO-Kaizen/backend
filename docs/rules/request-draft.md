# Rascunho retomável (RF19)

O rascunho retomável preserva o preenchimento do formulário de Solicitação entre
sessões e dispositivos da mesma conta autenticada. Ele não é uma Solicitação:
não tem Protocolo, Status nem entrada na fila; só se torna Solicitação no envio.

## Escopo e credencial

- O rascunho é persistido no servidor por conta (`request_drafts.user_id`), com
  um único registro por usuário (`uk_request_drafts_user_id`).
- Todos os endpoints `/requests/draft` exigem sessão válida (`authMiddleware`) e
  a chave `request:create`. Sem sessão respondem `401`; sem a chave, `403`.
- A tela de solicitação pode ser usada sem sessão: nesse caso o frontend mantém
  apenas o rascunho local do dispositivo; a retomada entre dispositivos depende
  da conta autenticada.

## Conteúdo e validação

- O payload (`RequestDraftPayload`) espelha o estado do formulário (blocos 1–4):
  identificação, demanda, operacional, complementares, índice do bloco atual
  (`currentStep`), blocos concluídos/visitados, preferências de horário e
  metadados de anexos. O binário do anexo não é serializado; o arquivo precisa
  ser reanexado no envio.
- O `PUT /requests/draft` valida a estrutura completa com schema Zod estrito.
  Campos vazios são aceitos porque representam blocos ainda não preenchidos; a
  validação semântica (obrigatoriedade, categoria ativa, datas etc.) fica para o
  envio real da Solicitação.
- A identidade do Solicitante (`identification.fullName` e
  `identification.corporateEmail`) é sempre reescrita a partir da conta
  autenticada na leitura e na gravação (`GET` e `PUT`); o valor enviado pelo
  cliente nesses campos é ignorado.

## Ciclo de vida

- **Leitura (`GET /requests/draft`)**: devolve `{ draft, updatedAt }` do usuário
  ou `{ draft: null, updatedAt: null }` quando não há rascunho.
- **Gravação (`PUT /requests/draft`)**: cria ou substitui o rascunho do usuário
  (upsert por `user_id`), renovando `updated_at`.
- **Descarte (`DELETE /requests/draft`)**: remove o rascunho; é idempotente e
  responde `204` mesmo quando não existe.
- **TTL de 7 dias**: rascunho com `updated_at` mais antigo que 7 dias é expirado.
  A expiração é avaliada na leitura: o registro é removido e a resposta volta a
  `{ draft: null, updatedAt: null }`. Um novo `PUT` recria o rascunho.
- O rascunho do servidor só é removido por `DELETE`, por expiração do TTL ou em
  cascata quando a conta é excluída.

## Relação com a Solicitação

- Ao retomar, o rascunho do servidor tem precedência sobre o cache local do
  dispositivo; o cache local cobre ausência de rascunho no servidor ou falha de
  leitura.
- O formulário reaplica campos travados pelo perfil e a identidade da sessão
  sobre o rascunho carregado.

Contrato HTTP em `src/docs/paths/requests.ts`; persistência em
[`docs/database/requests-persistence.md`](../database/requests-persistence.md).
