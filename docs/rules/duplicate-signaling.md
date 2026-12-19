# Sinalização interna de duplicidade (RF33)

A Sinalização interna de duplicidade informa ao Responsável, na Fila e no
detalhe interno, que a Solicitação mais nova de um par suspeito tem até três
Solicitações candidatas anteriores possivelmente duplicadas. Ela **não cria
vínculo nem altera Status**: a Marcação de duplicidade (RF25) continua sendo o
ato formal de vinculação e mudança para o Status 19 (`Duplicada`).

A criação automática acontece no registro de uma Solicitação (issue #360): se a
detecção do RF16 retorna `high`, persiste uma Sinalização `pending` na
Solicitação-fonte com até três candidatas anteriores, sem bloquear a criação.

## Rejeição de candidata e descarte (RF33.2, issue #361)

Permitir que o Responsável trate a Sinalização sem criar vínculo nem alterar
Status:

- **Rejeição da candidata** (`x`): afasta permanentemente uma candidata
  específica da Sinalização daquela Solicitação-fonte. As demais candidatas
  continuam pendentes; se todas forem rejeitadas individualmente, o indicador
  some sem descarte permanente da fonte e uma candidata diferente ainda pode
  gerar nova Sinalização depois.

- **Descarte da Sinalização** (Rejeitar todas): encerra permanentemente a
  Sinalização da Solicitação-fonte, rejeitando candidatas atuais e futuras.

### Regras comuns às duas ações

- Exigem `request:status_change`, a Custódia aplicável à linha-fonte e
  justificativa obrigatória.
- Não criam Permissão nova.
- Registram Auditoria na mesma transação da escrita (rejeição individual ou
  descarte).
- Não criam vínculo formal de duplicidade nem alteram Status (isso é RF25).
- Protocolo inexistente ou fora da Custódia recebe `404 request_not_found`
  (anti-enumeração), com registro de Tentativa (`request.access_denied`) quando
  a linha existe mas está fora do alcance do ator.

### Rejeição individual

- Remove apenas a candidata daquele par fonte–candidata, mantém as demais e
  persiste a rejeição para o par.
- Quando é a última candidata não rejeitada, a Sinalização é removida (sai da
  Fila/detalhe) sem descartar a fonte, permitindo futura Sinalização por
  candidata diferente.
- Não impede futura Sinalização por candidata diferente.
- A rejeição não reaparece em backfill, recálculo ou reativação da flag; a
  candidata rejeitada não é reaberta.

### Descarte total (rejeitar todas)

- Encerra permanentemente a Sinalização da Solicitação-fonte.
- Rejeita candidatas atuais e futuras.
- Impede qualquer nova Sinalização para a fonte, mesmo após edição ou mudança
  material.
- A criação automática pula fontes com `discarded_at` preenchido.

## Caminhos e contratos

- `POST /requests/{protocol}/duplicates/signaling/candidates/{candidateProtocol}/reject`: rejeição individual.
- `POST /requests/{protocol}/duplicates/signaling/discard`: descarte total.
- O detalhe interno (`GET /requests/{protocol}/internal`) expõe `duplicateSignaling` apenas quando há candidatas não rejeitadas e a Sinalização não está descartada; candidatas rejeitadas são filtradas da exposição.

## Fora do escopo

Criação de vínculo formal, mudança para Status 19, desmarcação/reversão da
Marcação RF25, união de conteúdo/Conversa/Anexos/Pendências, interface de
Frontend e Notificações (o Status é interno).
