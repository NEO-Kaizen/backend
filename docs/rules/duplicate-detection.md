# Alerta de duplicidade (RF16)

O Alerta de duplicidade informa ao Solicitante, ao concluir a aba de Demanda,
que existe possível duplicidade com outra Solicitação. Ele **não vincula
registros nem altera Status**: a Marcação de duplicidade continua sendo o ato
formal do RF25.

A implementação cobre o corpus de Solicitações **abertas com texto tarjado**
(issues #209 e #277) e **concluídas com texto tarjado dentro da janela** (issue
#210), o índice lexical, o `POST /requests/duplicates/check` e a seção do
Acompanhamento em `GET /requests/:protocol/duplicates` (issue #211), além da
administração da flag/janela/allowlists (#212); canário, calibração e carga à
#213. A #305 removeu a faixa média e o bloco inline "Características em comum":
os dois endpoints expõem apenas `high` ou `none`.

Abertas e concluídas formam **um único corpus** de texto tarjado. Os templates
de fallback (`v1-open-template` e `v1-template`) não entram no índice de
similaridade: eles só repetem Categoria/Status/período e não podem, sozinhos,
gerar um alerta (#277).

## Corpus público

O corpus da busca lê **somente** `request_public_projections` e
`system_settings`; ele nunca consulta `requests`. A projeção é a fronteira de
privacidade (RN04). A seção do Acompanhamento (issue #211) lê a Demanda da
própria Solicitação em `requests` apenas para montar os termos da consulta —
os itens devolvidos continuam vindo só da projeção.

### Abertas

Uma Solicitação **aberta** entra no corpus quando:

- o Status é ativo (`statuses.is_active`), não terminal (`is_terminal`) e não
  restrito (`is_restricted`);
- a Categoria tem `categories.is_publicly_listable = true`;
- o Status tem `statuses.is_duplicate_corpus_eligible = true`;
- a Solicitação não declarou `handles_restricted_info = true`.

Não há janela de tempo para abertas: todas as elegíveis entram. A janela de 3
meses existe apenas para concluídas.

### Concluídas

Uma Solicitação **concluída** (Status 16) entra no corpus quando:

- `requests.concluded_at` não é nulo;
- `concluded_at` está dentro da janela configurável (padrão 3 meses, 1..36);
- a Categoria e o Status 16 estão nas allowlists;
- a Solicitação não declarou `handles_restricted_info = true` e o Status não é
  restrito.

O Status 16 é terminal, mas **não** é suprimido por `terminal_status`: ele tem
uma regra própria de janela. Os desfechos 10, 13, 17 e 19 continuam fora da
allowlist. Duplicada, nesta fatia, é o Status `19` (`Duplicada`) com
`is_duplicate_corpus_eligible = false`; o vínculo com a Solicitação principal do
RF25 ainda não existe.

> **Nota de catálogo:** a migration canônica atual mantém os Status 1–17; o id
> 19 ainda não existe no banco desta fatia. A allowlist desliga o 19 quando ele
> existir, mas o default da coluna é `true`: a migration que criar o Status
> `Duplicada` (19) deve inserir com `is_duplicate_corpus_eligible: false`
> explicitamente. O teste `db` simula a linha para provar a regra. Criar o
> Status `Duplicada` no catálogo é trabalho das fatias de Marcação de
> duplicidade (RF25) e de administração (#212).

### Texto tarjado de aberta e de concluída

Aberta publicada e concluída dentro da janela entram com o **mesmo texto
tarjado**:

- `title`: `requests.title`;
- `summary`: `requests.need_description` + `"\n\n"` + `requests.problem_opportunity`;
- `status`: `Em andamento` para aberta e `Concluída` para o Status 16;
- `period`: trimestre de `created_at` no fuso `America/Sao_Paulo`;
- `redaction_version`: `v1-open-regex` para aberta e `v1-regex` para concluída.

Assim, abertas e concluídas formam um único corpus e podem ser comparadas entre
si (#277). O trimestre é calculado pela data local de São Paulo, não por UTC.

Antes de publicar, o título e o resumo passam pelo **gate de PII**: CPF, CNPJ
(numérico e alfanumérico), e-mail, telefone com DDD/`+55` ou celular de 9
dígitos, RG, CEP, placa antiga/Mercosul e sequências de 7+ dígitos. Os padrões
aceitam separadores opcionais e duplos (espaço, ponto, hífen e, no CNPJ,
barra), cobrem o CNPJ alfanumérico (`12.ABC.345/01DE-35`), detectam RG canônico
com dígito verificador e RG de 8 dígitos no formato 2.3.3 mesmo sem rótulo
(`12.345.678`, `12 345 678`, `12-345-678`). Placa antiga com hífen é detectada
em maiúsculas ou minúsculas (`ABC-1234`, `abc-1234`); sem hífen, exige caixa
alta (`ABC1234`). Mercosul é reconhecida em qualquer caixa (`abc1d23`). Placa
com espaço exige caixa alta (`ABC 1234`) ou contexto (`placa abc 1234`) para não
casar anos, valores e unidades; `ano2026` não é tratado como placa. O gate
**não valida dígito verificador** de CPF/CNPJ: um número digitado com erro
continua sendo PII e precisa cair para o template. Como o RG de 8 dígitos usa o
formato 2.3.3, números nesse mesmo formato, como `10.000.000`, também caem para
o template por conservadorismo; valores no formato 1.3.3 (`R$ 1.500.000`,
`2.000.000 de registros`) não casam.

É um gate, não mascaramento parcial: **qualquer match em qualquer um dos dois
campos derruba os dois** para o template do respectivo Status. Título ou resumo
vazio após `trim()` também cai para o template. Os fallbacks são:

- aberta: `v1-open-template`, título `Solicitação de <categoria> em andamento`,
  resumo `Solicitação em andamento da categoria <categoria>, registrada no período <YYYY-Qn>.`
  e status `Em andamento`;
- concluída: `v1-template`, título `Solicitação de <categoria> concluída`,
  resumo `Solicitação concluída da categoria <categoria>, registrada no período <YYYY-Qn>.`
  e status `Concluída`.

`v1-open-regex` e `v1-regex` identificam texto livre aprovado pelo gate. Os
templates identificam o fallback de PII/texto vazio e qualquer linha suprimida
(inativa, restrição, Status restrito, `missing_concluded_at`, `outside_window`,
Categoria/Status inelegível); a linha suprimida nunca guarda texto livre. O
índice de similaridade aceita **somente** `v1-open-regex` e `v1-regex`: nenhum
template entra, nem de aberta nem de concluída (#277). A republicação futura
relê `requests` e regenera o snapshot. Nomes próprios sem contexto ainda podem
passar; por isso a flag nasce desligada e o canário de RN04 é obrigatório.

A projeção guarda `public_concluded_at` (TIMESTAMPTZ) apenas para uso interno da
janela e da varredura; ele **não** entra no DTO.

### Janela de conclusão

`system_settings.duplicate_completed_window_months` define a janela em meses
(INTEGER, padrão 3, CHECK 1..36). A comparação usa o relógio do banco:
`concluded_at >= now() - make_interval(months => ?)`. Singleton ausente ou fora
do intervalo cai para 3 com um aviso único por processo no log.

A varredura da janela roda nos dois sentidos e não depende só da publicação:

- o **poll de 30 s** executa `sweepCompletedWindow()` antes de ler mudanças;
- o **rebuild** do índice executa a mesma varredura antes de listar a projeção;
- `listIndexableProjections` ainda filtra concluídas fora da janela e as
  versões não indexáveis, cobrindo a defasagem entre a mudança da configuração
  e o próximo ciclo.

No sentido de encolhimento, `suppressCompletedOutsideWindow(window)` marca
`publication_status = 'suppressed'`, `suppression_reason = 'outside_window'`,
`suppressed_at = now()`, substitui o texto pelo template (`v1-template`, gerado
a partir das mesmas partes do template em TS) e incrementa
`version`/`updated_at` apenas nas publicadas e listáveis fora da janela.

No sentido de crescimento, a varredura busca linhas
`suppressed`/`outside_window` cuja conclusão voltou a ficar dentro da janela e
republica em lotes de até 50, com uma transação por lote e a janela lida uma
única vez. A publicação relê `requests` e reavalia **todas** as regras —
restrição, Categoria, Status, `concluded_at` e gate de PII —, regenerando o
texto tarjado. Uma linha suprimida por restrição não é republicada só porque a
janela aumentou.

A #212 edita e audita a configuração por
`PATCH /portal-config/duplicates` (`enabled` e `completedWindowMonths`, 1..36) e
pelos PATCHes de Categorias/Status. O Status 16 permanece ligado na allowlist e
o 17 desligado; 10 e 13 nascem desligados, mas podem ser ligados pelo
Administrador (o 19 ainda não existe no catálogo e, quando criado, deve nascer
desligado). Alternar a elegibilidade de uma Categoria ou de um Status — ou
alterar `isActive`/`isTerminal`/`isRestricted` de um Status não-core — reavalia
as projeções afetadas na mesma transação do PATCH, em lotes de até 50: desligar
suprime e religar republica o que for elegível, reusando a mesma precedência de
supressão e o mesmo gate de PII dos eventos da Solicitação.

### Backfill de `concluded_at`

Solicitações concluídas antes da coluna existir têm `concluded_at` nulo. O
backfill lê a Auditoria (`request.status_change`, `request.override_status_admin`
e `request.triage`) em ordem de `occurred_at`/`audit_id` e reproduz a sequência:
entrada no 16 grava o `occurred_at`; saída limpa. Eventos de triagem usam
`exitStatus` do JSON; os eventos do Motor usam o nome do Status.

- `--dry-run` não escreve nada e relata o que faria;
- processa em lotes de 100, com uma transação por lote, uma única leitura de
  Auditoria por `whereIn` e a janela lida uma vez;
- só atualiza `status_id = 16 AND concluded_at IS NULL`, sem tocar
  `updated_at`/`updated_by`;
- republica a projeção na mesma transação do update;
- é idempotente;
- concluídas sem evento de entrada vigente são apenas relatadas, sem data
  inventada e sem criação de projeção;
- candidatas cujo Status deixou de ser 16 entre a leitura e o update entram em
  `skipped`; o relatório fecha com
  `scanned = updated + withoutEvent + skipped`;
- `updated_at` e `last_external_update_at` **nunca** são fallback.

### Republicação operacional

Mudanças no formato do texto público (como a abertura do texto de aberta na
#306) não reavaliam retroativamente as linhas já publicadas. A operação
`npm run duplicates:republish` relê `requests` para as projeções publicadas e
para as Solicitações sem linha (anteriores ao RF16), reaplicando a mesma
precedência de supressão e o mesmo gate de PII da publicação isolada.

- `--dry-run` calcula o relatório e não escreve;
- processa em lotes de 100, com uma transação por lote e a janela lida dentro da
  transação;
- suprimidas ficam fora do universo: já estão ocultas e a próxima publicação
  reavalia as regras;
- é idempotente: uma segunda execução não altera conteúdo nem incrementa
  `version`;
- o relatório não contém título, resumo ou PII — só contagens por
  `redaction_version` e motivo de supressão;
- a evidência da execução no staging vai para a #208/#213, conforme o
  [ADR 0006](../adr/0006-ativacao-em-staging-posterior-ao-merge.md). Veja
  [o runbook](../operations/duplicate-detection-republish.md).

### Supressão

Toda Solicitação gera uma linha de projeção, publicada ou suprimida. O motivo é
determinístico e segue esta precedência:

1. `inactive_status` — Status inativo;
2. `terminal_status` — Status terminal que não é o 16;
3. `restricted_request` — `handles_restricted_info = true`;
4. `restricted_status` — Status restrito;
5. `missing_concluded_at` — Status 16 sem `concluded_at`;
6. `outside_window` — Status 16 com conclusão fora da janela;
7. `ineligible_category` — Categoria fora da allowlist;
8. `ineligible_status` — Status fora da allowlist.

A linha suprimida não entra no índice. O `public_id` é um UUID aleatório gerado
na aplicação, independente do Protocolo; ele permanece o mesmo entre
publicação, supressão e republicação.

A publicação roda na mesma transação da criação, edição, transição de Status,
desfecho da Triagem, pendências/RN-010 e revisão de campos. A atualização do
índice é best-effort: o poll reconcilia a defasagem de 30–60 s.

## Flag e allowlists

- `system_settings.duplicate_detection_enabled` nasce `false`. O seed de
  desenvolvimento (`seeds/requester_request/014_duplicate_detection.js`) liga a
  flag para demonstração. Produção permanece desligada até o canário de RN04 e a
  calibração da issue #213; depois do canário, a flag pode ser ligada em
  staging, mas permanece desligada em produção até o piloto (issue #213).
- `categories.is_publicly_listable` nasce `false` para cadastros novos; a
  migration liga as categorias existentes.
- `statuses.is_duplicate_corpus_eligible` nasce `true`; os desfechos 10, 13, 17
  e 19 são desligados. O 16 foi **ligado** pela migration da issue #210; a #212
  deve preservar essa escolha ao editar a allowlist. Como o default é `true`,
  um Status novo nasce elegível: a migration que criar o 19 (RF25) deve
  desligá-lo explicitamente.

Alterar allowlists, janela e flag pelo Administrador é escopo da issue #212.

## Índice e defasagem

O motor inicial é o **MiniSearch in-process**, atrás da interface
`SimilarityIndex` (`search`, `upsert`, `remove`, `rebuild`, `maintain`). A decisão está no
[ADR 0004](../adr/0004-deteccao-de-duplicidade-lexical-in-process.md); a
projeção está no
[ADR 0005](../adr/0005-projecao-publica-para-deteccao-de-duplicidade.md).

- Só entram projeções com `redaction_version` em `v1-open-regex` e `v1-regex`
  (texto aprovado de aberta/concluída). `v1-open-template` e `v1-template`
  ficam fora do índice; o poll também remove do índice uma projeção que passou
  a ser template ou foi suprimida.
- Campos indexados: título (boost 3), resumo (1,2), Categoria (0,15) e período
  (0,15). O Status é apenas armazenado para o DTO.
- Fuzzy e prefix ficam desligados na v1; a combinação é `OR`.
- A consulta usa título, Categoria, processo, descrição, problema, resultado
  esperado e justificativa; stopwords saem, plurais são reduzidos, sinônimos
  são canonicalizados, os termos são deduplicados por stem e limitados a 12,
  priorizando título/Categoria/processo. O token vai ao motor normalizado e
  **sem stem**, e o `processTerm` roda uma única vez — isso mantém a consulta
  idempotente e corrige `Outros` (`outros` não vira `outro` antes do motor).
- **Match de conteúdo:** um hit só conta se ao menos um termo casar em título
  ou resumo sem ser o nome literal da Categoria do próprio documento.
  Categoria e período servem para ranking/desempate; match só neles é
  descartado. O nome da Categoria repetido no título (caso Q9/C07) não sustenta
  o alerta.
- O índice é reconstruído a partir da projeção no boot, **fora do caminho da
  requisição**. Enquanto não estiver pronto, a busca degrada para vazio.
- O adaptador MiniSearch constrói com `autoVacuum: false` e executa o vacuum em
  uma única batch no fim de cada poll (`maintain`). O auto-vacuum assíncrono do
  MiniSearch 7.2.0 lança quando o índice muda entre lotes
  ([lucaong/minisearch#316](https://github.com/lucaong/minisearch/issues/316)) e,
  sem handler de rejeição, derrubaria o processo.
- Um poll de 30 s lê somente a projeção, com sobreposição de 5 min em
  `updated_at` para cobrir commits atrasados. Antes de ler, ele executa a
  varredura da janela. Falha de build/poll/varredura não derruba o servidor e
  não loga texto de consulta. Falha transitória de poll mantém o último snapshot
  bom, com a defasagem limitada pelo próximo poll; a busca degrada para vazio
  apenas quando a flag está desligada ou o índice nunca foi construído.
- Flag desligada limpa o índice e não o constrói.

## Regra de confiança

O **piso** usa a similaridade bruta normalizada para `score / (score + 1)`,
porque o valor absoluto do BM25 não é portável entre motores. A faixa é
decidida **somente pelo piso**: topo forte é `high`, inclusive quando há outro
candidato empatado. Pares idênticos e famílias de duplicatas não são mais
rebaixados para uma faixa intermediária (#305).

A **margem** não participa da faixa. Ela compara os scores brutos do topo e de
cada candidato para limitar os itens exibidos no modal: além do topo, só entra
quem também passa o piso e fica a no máximo `margem` de distância do topo
(`bruto(item) >= bruto(topo) / margem`). Normalizar antes da margem satura os
dois perto de 1 e destrói a proximidade entre candidatos fortes.

```text
alta    = normalizado(topo) >= piso
nenhuma = resto
itens   = topo + hits com normalizado >= piso && bruto(hit) >= bruto(topo) / margem
```

A configuração foi recalibrada na issue #305 com objetivo high-only, sobre a
amostra realista do staging de 2026-12-04 em
`scripts/duplicates/calibration-dataset.json` e a varredura de piso/margem em
`npm run duplicates:calibrate`; a versão adotada é `calibrated-v3`, com
`piso = 0,982` e `margem = 1,30`, documentada em
`docs/operations/duplicate-detection-calibration.md`. A faixa varrida foi piso
`0,200`–`0,999` e margem `1,10`–`1,30`. Em empate de objetivo, a calibração
prefere o piso com maior folga até o score observado mais próximo, para não
colar em uma única paráfrase da amostra. A amostra é pequena e deve ser
ampliada com o corpus real antes do piloto; a recalibração é pré-requisito para
ligar a flag em produção. Não existe limiar absoluto universal de 0,80.

- **Alta:** "Possível duplicidade", até **3** itens.
- **Nenhuma:** sem itens.

## Regras de resposta

Rotas, parâmetros, payloads, respostas e códigos de erro são definidos pela
especificação em `src/docs/` (servida em `GET /api-docs`); este documento só
registra as regras de negócio.

`POST /requests/duplicates/check`:

- o texto da consulta não é ecoado, auditado nem logado;
- o item expõe exatamente `publicId`, `title`, `summary`, `category`, `status` e
  `period`, sem Protocolo, medida de Similaridade, total, contagem, Notas internas, Triagem,
  Prioridade, Responsável, Anexos ou PII de terceiros;
- a faixa de confiança (`high` ou `none`) aplica o piso da configuração
  `calibrated-v3`; a margem limita os itens de `high` a 3;
- flag desligada, índice indisponível ou falha de busca degradam para `none`
  com lista vazia; o limite de requisições por IP segue a especificação.

`GET /requests/:protocol/duplicates` (issue #211):

- exige a mesma credencial e a mesma autorização do Acompanhamento — sessão do
  Solicitante com Posse (com sessão, a permissão `request:track` gate a
  operação) ou identidade pública no modo `PUBLIC` — e recusa perfis internos
  com o mesmo erro do Acompanhamento;
- usa o mesmo corpus, índice, regra de confiança e DTO do alerta, com no máximo
  3 itens;
- exclui a própria Solicitação pelo `public_id` da projeção publicada; se ela
  não estiver publicada, responde com lista vazia;
- a seção do Acompanhamento só é renderizada quando há `high`; o frontend a
  apresenta como seção recolhível, no mesmo padrão das demais seções;
- flag desligada ou índice indisponível também degradam para lista vazia.

## Privacidade

- A busca só lê a projeção pública; a base interna fica fora do caminho.
- O `public_id` não é derivado do Protocolo.
- O texto de aberta e de concluída passa pelo mesmo gate de PII; qualquer
  suspeita derruba os dois campos para o template do respectivo Status, sem
  mascaramento parcial. Abertas e concluídas só entram no índice com texto
  aprovado (`v1-open-regex`/`v1-regex`); templates ficam fora.
- O canário de RN04 (issue #213) deve provar que termo raro, chave proibida e
  PII não aparecem no DTO, no índice ou no log.

## Ativação controlada (issue #213)

### Canário de RN04

O canário cria uma Solicitação restrita com um termo raro e PII em campo
interno, publica o corpus e executa a busca com o termo raro e com a PII. O
teste `tests/db/duplicates.canary.test.ts` falha se o termo raro, uma chave
proibida do DTO ou o valor de PII aparecer no DTO, no índice ou no log. A
projeção da restrita fica suprimida com motivo `restricted_request` e a busca
degrada para `none` com lista vazia.

### Calibração

A calibração é offline e reproduzível:

- conjunto rotulado em `scripts/duplicates/calibration-dataset.json`;
- varredura pura em `src/modules/duplicates/calibration.ts`;
- script operacional `npm run duplicates:calibrate`, que monta o índice
  MiniSearch real, executa as consultas rotuladas e grava
  `docs/operations/duplicate-detection-calibration.md`.

A configuração adotada é `calibrated-v3` (`piso = 0,982`, `margem = 1,30`),
registrada em `DUPLICATE_CONFIDENCE_CONFIG`. O relatório registra a
precisão/recall de `high` e as consultas sem relação que caíram em `none`. A
amostra é realista, mas pequena; ampliá-la com o corpus real e recalibrar é
pré-requisito para ligar a flag em produção.

### Carga

O teste de carga `npm run duplicates:load` constrói 50 mil projeções sintéticas,
reconstrói o índice e executa 5 clientes concorrentes com 200 consultas cada,
medindo p95 e memória. O resultado fica em
`docs/operations/duplicate-detection-load.md`. Ele **não** roda no CI
(`npm run verify`), por decisão do issue pai #208.

Resultado da última execução: p95 de 421,68 ms (critério ≤ 800 ms), RSS de
340,83 MB após o rebuild e 866,70 MB ao final das consultas.

### Rollout

1. Canário de RN04 verde e calibração registrada.
2. Ligar a flag em **staging** (`duplicate_detection_enabled = true`) e rodar o
   canário contra o corpus real.
3. **Produção permanece desligada** até o piloto; a ligação em produção exige
   recalibração com amostra rotulada do corpus real e aprovação do piloto.
4. A janela de concluídas começa em 3 meses e pode ser ajustada pelo
   Administrador (1..36) conforme o piloto.

O passo 2 é uma operação no ambiente deployado, fora deste repositório: fica
posterior ao merge, com a evidência anexada à #213 quando executado, conforme
ADR 0006. Produção permanece desligada até o piloto.

### Riscos conhecidos

- O piso `0,982` é alto e conservador: ele elimina o ruído de termos genéricos
  na amostra, mas pode reduzir o recall de paráfrases mais distantes e de
  corpora pequenos, em que o IDF do BM25 é menor. A amostra é pequena e o piso
  deve ser revisto com o corpus real antes do piloto.
- A margem compara scores brutos porque a normalização saturava a proximidade
  entre candidatos fortes. Ela não decide mais a faixa: topo forte sem
  isolamento suficiente continua `high`, mas itens distantes do topo ficam fora
  do modal. O piso é o único gate de confiança e deve ser revisto com o corpus
  real.
- A memória do índice in-process para 50 mil documentos fica próxima de 0,9 GB
  em cenários de carga; o ADR 0004 já prevê migração para um motor externo se a
  escala crescer.
- O gate de PII é conservador mas não valida dígito verificador de CPF/CNPJ e
  não detecta nomes próprios sem contexto; por isso a flag nasce desligada e o
  canário é obrigatório.
- O conjunto rotulado da calibração é uma amostra realista, porém pequena, do
  staging; as métricas são indicativas do mecanismo, não da qualidade final.
- A defasagem do índice é de 30–60 s; alertas podem não refletir Solicitações
  recém-criadas.

## Sinalização de duplicidade (RF33, issue #360)

Ao criar uma Solicitação, o backend recalcula a detecção do RF16 contra o
corpus vigente. Quando a confiança é `high`, persiste uma Sinalização pendente
na Solicitação mais nova com até três candidatas anteriores, expondo apenas
Protocolo, título tarjado e Status público atual — nunca Similaridade, texto
bruto nem dados do Solicitante.

- A Sinalização só é criada quando `checkDuplicates` retorna `confidence: "high"` e há itens. Flag desligada, índice indisponível, falha na detecção ou resultado sem `high` não bloqueiam a criação nem geram Sinalização.
- A fonte é sempre a Solicitação mais nova: exclui a própria Solicitação, filtra candidatas anteriores por `created_at` (e, em empate, `request_id` maior é mais novo) e limita a três candidatas.
- A Sinalização persiste com status `pending`; a resolução por Marcação RF25 ou rejeição total das candidatas (status `resolved`) fica para issues #361–#363.
- A criação automática gera Auditoria com ator de sistema (`userId: null`, `change_origin: system`), sem texto bruto nem Similaridade.
- A Fila expõe `hasDuplicateSignaling`; o detalhe interno expõe `duplicateSignaling` com as candidatas.

Os dados das candidatas vêm da projeção pública `request_public_projections` (`public_title` e `public_status`) e de `requests.protocol`, nunca de `requests.title` nem de `statuses.name` (Status interno).
