# Ciclo de vida da solicitação

A solicitação percorre um catálogo de **Status** administrável. Nenhuma regra
pode depender do **nome** de um Status não-core: use as flags. Os ids core são
fixos (`src/shared/types/status.ts`); os valores semeados de referência estão em
[`docs/database/requests-persistence.md`](../database/requests-persistence.md).

## Núcleo do catálogo

**Core** = ids `1, 3, 4, 6, 7, 16, 17`. Não podem ser removidos, renomeados,
rebaixados, desativados nem ter flags/modos alterados. A ordem de exibição é a
posição do array na configuração, não um campo `order`. O Status 19
(`Duplicada`) é não-core, configurável e pode ser usado como saída de Triagem
(`triage_mode = conclusion_only`) e como alvo da Marcação de duplicidade do RF25
([`duplicate-marking.md`](duplicate-marking.md)).

- `isPublic` — o nome pode ser mostrado ao solicitante. Transições para Status
  interno mantêm o último Status público como retrato externo.
- `isTerminal` — encerra a solicitação.
- `isRestricted` — só o Administrador pode definir como destino.
- `triageMode` / `mappingMode` — em que fase o Status pode ser **alvo**:
  - `none`: nunca é alvo daquela fase;
  - `free`: alvo livre pelo agente da fase;
  - `conclusion_only`: alvo apenas na conclusão da fase.

## Pausa de Status

- `is_paused = true` classifica o tempo no Status como pausado, sem somá-lo ao
  tempo ativo; `false` classifica o período como ativo.
- A classificação usa o `status_id` persistido na transição, não o nome atual
  do Status, portanto renomeações não reclassificam períodos já auditados.
- A API expõe essa configuração somente para leitura; ela é definida por
  migration ou seed. O contrato de leitura está descrito na
  [OpenAPI](../openapi.json).

## Criação

Toda solicitação nasce em `Solicitação enviada` (id 1), que também é o primeiro
retrato público. O protocolo é gerado na criação e não é reutilizado.

Antes do envio, o preenchimento pode ser salvo como _Rascunho retomável_ da
conta (ver [`request-draft.md`](request-draft.md)).

## Cancelamento pelo titular

O solicitante autenticado pode cancelar enquanto o status atual for
`Solicitação enviada` (id 1) e ainda não houver avaliação registrada em
`triages`. A titularidade exige vínculo direto entre a solicitação e a conta.
A justificativa é obrigatória e integra a auditoria. O estado passa para
`Cancelado` (id 17), com atualização do retrato público e preservação dos
dados, anexos e histórico.

A confirmação é vinculada ao ciclo que estava vigente quando o titular abriu
o modal. O backend compara a referência sob lock antes de gravar o
cancelamento. A referência é o UUID `requests.reopen_ref`, gerado em cada
reabertura e imune a coincidência de relógio ou de fuso. No ciclo inicial,
clientes anteriores podem omitir a referência. Após uma reabertura, esses
clientes precisam atualizar o acompanhamento e enviar a referência recebida
para cancelar. Referências ausentes nesse ciclo ou de um ciclo anterior geram
conflito e nenhuma auditoria de cancelamento.

## Edição pelo titular antes da triagem

O solicitante autenticado com vínculo direto (`requester_user_id`) pode editar
a própria solicitação enquanto o Status for `Solicitação enviada` (id 1) e não
houver avaliação registrada em `triages`. A presença de analista atribuído não
bloqueia a edição: apenas o Status e a triagem decidem. Solicitações anônimas
ou legadas sem vínculo com a conta não são editáveis e recebem a mesma resposta
de "não encontrada" (anti-enumeração).

A gravação segue o padrão do cancelamento (RF07): a linha é bloqueada por
protocolo e titular e, depois do lock, Status e `triages` são revalidados na
mesma transação. Se a triagem vencer a disputa, a edição é recusada. Quando o
payload não altera nenhum campo, não há `UPDATE` nem auditoria.

Os blocos editáveis são os mesmos da edição interna (`requester` sem
`fullName`/`corporateEmail`, `demand`, `operational`, `complementary`): nome e
e-mail enviados são ignorados. A categoria (`demand.category`) viaja como nome
e é resolvida para `category_id` ativo na gravação; nome inexistente ou inativo
recusa a edição com 400, como no POST. A edição do titular toca também
`last_external_update_at` — a percepção de "Última atualização" do
acompanhamento; a edição interna não toca essa coluna. A auditoria
`request.update` registra, na mesma transação, somente os campos alterados, com
valor anterior e novo e origem `requester`. A rota é exclusiva do titular; a
edição interna do Analista e do Administrador não é alterada.

O PATCH aceita `application/json` e `multipart/form-data`. No multipart, a
parte `payload` contém o JSON e cada arquivo novo usa uma parte `attachments`.
`schedulePreferences`, se omitido, preserva os horários; se enviado, substitui
as preferências existentes e precisa conter de 1 a 3 horários distintos,
válidos no formato `AAAA-MM-DDTHH:MM`. Os anexos seguem os limites da criação:
até 5 anexos ativos no total por solicitação (incluindo anexos de pendências),
até 10 MB por arquivo, formatos PDF, DOCX, XLSX, PNG ou JPG/JPEG.
`removeAttachmentIds`, quando enviado, remove logicamente ao salvar apenas
anexos ativos da própria solicitação; anexos de Pendência, Conversa, outro
protocolo ou já removidos são recusados. A contagem ignora linhas com
`removed_at`. A elegibilidade, titularidade e limite total são verificados
antes da gravação dos arquivos; a elegibilidade e o limite são revalidados na
transação final. Falha na gravação de dados remove os arquivos recém-gravados;
falhas nessa limpeza também são propagadas. Horários, anexos, campos editáveis
e auditoria persistem na mesma transação. A auditoria inclui as preferências
anteriores/novas quando alteradas, os nomes dos anexos adicionados e os IDs e
nomes dos removidos. Sem alterações nos campos/horários e sem operações de
anexo, retorna `updated: false` sem auditoria.

## Triagem

- Cada triagem é um registro novo; nunca há duas simultâneas. A vigente é a
  última.
- O destino precisa ser ativo, não restrito e ter modo de conclusão. Hoje o
  código aceita apenas `conclusion_only`.
- `changeCategory: "Sim"` troca a categoria da solicitação pelo nome ativo
  informado.
- Status de destino público exige retorno ao solicitante.

> O catálogo marca alguns Status como `free`. Aceitá-los na conclusão é uma
> decisão pendente; ver [`README.md`](README.md).

## Mapeamento

- Rascunho mantém o Status atual. A validação de modalidade vale também para
  rascunho: remoto exige link, presencial exige local.
- Mapeamento já concluído é imutável.
- Concluir exige destino ativo, não restrito e com modo de mapeamento de
  conclusão. Destino restrito é bloqueado para todos, inclusive Administrador.
- Destino **Mapeamento agendado** (id 6): exige reunião completa (modalidade,
  data, duração e link/local). Justificativa e retorno público são ignorados
  nesse destino; a reunião é mantida.
- Qualquer outro destino: exige justificativa interna e, se público, retorno ao
  solicitante. Reunião, participantes e designado são limpos.
- Ao criar sem executor, o mapeamento herda o responsável de triagem.
- Concluir sempre atualiza a data de atualização externa, inclusive no destino
  interno 6.

### Agendamento de reunião (RF06 / issue #263)

- A conclusão para **Mapeamento agendado** (id 6) registra um agendamento com
  ciclo próprio (`SCHEDULED`, `CONFIRMED`, `CANCELLED`, `RESCHEDULED`),
  independente do Status corrente da solicitação.
- No máximo um agendamento vigente (`SCHEDULED`/`CONFIRMED`) por solicitação no
  ciclo atual. As mutações serializam pelo lock da linha de `requests`.
- Criar agendamento (`POST /mapping/appointments`) reutiliza a conclusão para o
  Status 6 e recusa com `409` quando já existe agendamento vigente; nesse caso o
  caminho é o reagendamento. O `PUT /mapping` legado continua aceitando concluir
  para o Status 6 e, se havia agendamento vigente, trata a nova conclusão como
  reagendamento implícito.
- Confirmar é idempotente: um agendamento já `CONFIRMED` devolve o estado atual
  sem duplicar histórico nem auditoria. Só `SCHEDULED` pode ser confirmado.
- Cancelar exige motivo e só vale para agendamento vigente. Limpa
  `requests.meeting_scheduled_for`/`meeting_link` e **não** altera o Status da
  solicitação.
- Reagendar marca o agendamento vigente como `RESCHEDULED` e cria um novo
  agendamento `SCHEDULED` (novo `mapping_id`, `rescheduled_from_id` ligando os
  dois). Campos ausentes herdam o agendamento anterior; a reunião resultante
  precisa continuar completa. O novo registro emite `mapping.complete` e a
  Notificação de Agendamento.
- O histórico é append-only (`mapping_appointment_events`) e cobre criação,
  confirmação, cancelamento e reagendamento, com ator, motivo e data/hora.
  `appointments` é exposto do mais recente para o mais antigo; `history` em ordem
  cronológica.
- Escrita exige `mapping:write` + Custódia do mapeamento corrente; designar no
  agendamento exige também `request:assign`. Leitura exige `mapping:read` +
  Custódia do Responsável da triagem ou do mapeamento corrente.
- A reabertura arquiva o ciclo anterior: agendamentos e histórico de antes de
  `requests.last_reopened_at` permanecem persistidos, mas ficam fora da listagem
  e das mutações do ciclo atual.

## Troca direta de status

- Exige status de destino e justificativa interna.
- Destino igual ao atual é inválido; destino inativo também.
- Administrador tem bypass de perfil/restrição. Os demais precisam ser o
  Analista responsável (triagem **ou** mapeamento) e só podem ir para Status com
  `triageMode = free` **ou** `mappingMode = free`, nunca restrito.
- Perfil sem `request:status_change` não altera o Status, mesmo com leitura.
- Status público exige retorno ao solicitante para qualquer ator; o bypass do
  Administrador **não** dispensa campos obrigatórios.
- A auditoria do Administrador usa `request.override_status_admin`; na Linha do
  tempo interna o evento é normalizado para `request.status_change`.
- O Status 19 (`Duplicada`) não é alvo desta rota
  (`409 rf25_use_mark_duplicate`); a Solicitação em 19 é imutável por ela
  (`409 rf25_duplicate_immutable`). Para alcançá-lo, use a conclusão da Triagem
  (quando o 19 estiver elegível no catálogo) ou a Marcação de duplicidade.

## Marcação de duplicidade (RF25)

- `POST /requests/{protocol}/mark-duplicate` vincula a duplicada à principal e
  move a duplicada para o Status 19 na mesma transação do vínculo e da Auditoria
  `request.mark_duplicate`.
- Exige `request:status_change` + Custódia da duplicada e da principal;
  protocolo inexistente ou fora da Custódia responde o mesmo `404
request_not_found`.
- O vínculo é um-para-muitos, de um nível só, e imutável nesta fatia.
- Duplicada terminal (16, 17, 19), principal já duplicada, duplicada já
  principal, vínculo prévio e Status 19 indisponível são recusados sem gravar
  vínculo, Status ou Auditoria.
- Regras completas e códigos em [`duplicate-marking.md`](duplicate-marking.md).

## Restrição e status terminal

- `isRestricted` (hoje `Priorizado`): a triagem bloqueia Analista e permite
  Administrador; o mapeamento bloqueia todos; a troca direta bloqueia
  não-Administrador como **destino**, mas não impede um responsável de **sair**
  de um Status restrito para um destino `free`.
- Status terminal não recebe gravações de pendências nem mapeamentos. A
  persistência de pendências verifica a flag terminal depois do bloqueio.
- A Conversa em Status terminal é somente leitura, exceto a moderação do
  Responsável; ver [`conversations.md`](conversations.md).
- No `PATCH /status`, `Concluído` e `Cancelado` só podem transitar entre si.
  Uma saída direta ou por outro terminal recebe 409. A reabertura formal
  volta ao status inicial, limpa `requests.concluded_at` e remove as custódias
  e projeções vigentes.
- O Status 19 (`Duplicada`) é terminal e não é reaberto pela RF02: a reabertura
  permanece restrita a 16/17. A Triagem aceita o 19 quando configurado com
  `triage_mode = conclusion_only`; o Mapeamento continua recusando-o
  (`mapping_mode = none`).
- Após a reabertura, pendências e mapeamentos anteriores permanecem no histórico
  e ficam fora das operações do ciclo atual. A avaliação de prioridade anterior
  também fica fora da projeção vigente, e a projeção de duplicidade volta ao
  template de aberta.
- A RF02 exige sessão de Solicitante, vínculo direto, justificativa e a
  referência do encerramento corrente. A capacidade aparece no acompanhamento
  autenticado. O retorno ao fluxo ativo e o evento `request.reopen` ocorrem na
  mesma transação. Quando há reunião legada arquivada nesse evento, seu snapshot
  está disponível no detalhe autorizado de auditoria.

## Regras transversais

- As três entradas do Motor (triagem, mapeamento e troca direta) rodam em
  transação com auditoria.
- A notificação do solicitante só é emitida na troca direta de status, quando o
  destino é público e não restrito. Triagem e mapeamento não notificam.
- Mudanças diretas de status fora do Motor (RN-010, pendências) atualizam apenas
  o estado atual, sem notificação e sem atualizar o retrato público.
- O retorno ao solicitante é **snapshot da transição**: fica na auditoria e
  nunca é concatenado à justificativa interna.
- O estado atual e o retrato público são conceitos distintos; o solicitante só
  vê o último Status público atualizado pelo Motor.
