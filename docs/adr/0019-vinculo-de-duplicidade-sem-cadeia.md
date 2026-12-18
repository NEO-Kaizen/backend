# Vínculo de duplicidade sem cadeia

**Status:** aceito — 17/12/2026

O RF25 (issue #304) precisa persistir que uma Solicitação é duplicada de uma
Solicitação principal, sem transformar a principal em duplicada de terceiros. A
decisão é uma tabela dedicada, `request_duplicates`, com vínculo
um-para-muitos de um nível só e imutável nesta fatia.

## Contexto

- `requests` usa `request_id BIGINT` como PK interna e `protocol` como
  identificador externo; não havia coluna de vínculo.
- O vínculo precisa ser consultável nos dois sentidos: a duplicada informa sua
  principal (inclusive no Acompanhamento) e a principal lista suas duplicadas
  (somente na visão interna).
- A Marcação é um evento de domínio com efeitos atômicos: vínculo, Status 19 e
  Auditoria `request.mark_duplicate` na mesma transação.
- Desmarcar/reverter está fora do escopo; o histórico deve permanecer íntegro.

## Decisão

Criar a tabela `request_duplicates`:

- `duplicate_request_id BIGINT PRIMARY KEY` → FK `requests.request_id`
  (`RESTRICT`), garantindo no máximo uma principal por duplicada;
- `primary_request_id BIGINT NOT NULL` → FK `requests.request_id` (`RESTRICT`),
  indexado para a leitura reversa;
- `created_at` (DEFAULT `CURRENT_TIMESTAMP`) e `created_by` (FK `users`,
  `SET NULL`);
- `CHECK duplicate_request_id <> primary_request_id`;
- trigger BEFORE INSERT/UPDATE recusando cadeia (principal já duplicada,
  duplicada já principal ou autoduplicidade);
- trigger BEFORE UPDATE/DELETE recusando mutação.

A leitura reversa fica restrita à visão interna; o Acompanhamento expõe apenas
`duplicateOfProtocol`. O Status 19 é reservado por migration (`DUPLICATE_STATUS_ID`
no código) e só pode ser alcançado por esta operação.

## Alternativas consideradas

- **Coluna auto-referenciada em `requests` (`primary_request_id`)**: simples,
  mas acopla o histórico de duplicidade à linha da Solicitação, permite
  sobrescrita silenciosa, dificulta o índice/constraint de vínculo único e
  concentra regras de cadeia no mesmo registro mutável. A tabela dedicada
  separa o vínculo do estado e permite triggers/constraints próprios.
- **Permitir cadeias (A→B→C)**: obrigaria a resolver a principal transitiva em
  todas as leituras e na Auditoria, com risco de ciclos. O produto desta fatia
  exige um nível só; recusar cadeia no banco evita ambiguidade.
- **Guardar a lista em JSON/array em `requests`**: dificultaria integridade
  referencial, leitura reversa indexada e imutabilidade; não é modelável com
  FKs.
- **Permitir UPDATE/DELETE com auditoria**: abriria desmarcação/reversão sem
  fluxo de produto definido; a imutabilidade preserva o sentido da Marcação.

## Consequências

- `requests` não muda de schema; a tabela nova concentra vínculo e histórico.
- Consultas reversas usam `idx_request_duplicates_primary`; a leitura pública
  não acessa a lista reversa.
- Uma correção futura exigirá operação administrativa específica, fora desta
  issue.
- O Status 19 é terminal e interno; a projeção RF16 é suprimida por
  `terminal_status` e a reabertura continua restrita a 16/17.
- O `down` da migration do Status 19 falha fechado se houver referências
  (ADR 0008).
- **Atualização (18/12/2026, issue #351):** o Status 19 deixou de ser reservado
  exclusivamente ao RF25; a restauração o torna saída de Triagem
  (`triage_mode = conclusion_only`), sem vínculo em `request_duplicates` nesse
  caminho. A Marcação continua sendo a única via com vínculo e
  `request.mark_duplicate`; o trigger aceita `request.triage` ou
  `request.mark_duplicate` ao entrar no 19, e o `down` da migration de
  restauração devolve as flags RF25 sem apagar o Status.
