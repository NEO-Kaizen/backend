# RF25 — Marcar solicitação como duplicada

Plano de implementação da issue
[#304](https://github.com/NEO-Kaizen/backend/issues/304). **Esta entrega é de
planejamento**: o código, as migrations e o contrato HTTP serão implementados em
PR próprio, seguindo as decisões abaixo.

As regras de negócio ficam em `docs/rules/duplicate-marking.md`; a persistência
em `docs/database/duplicate-marking-persistence.md`; o contrato HTTP em
`src/docs/`; a decisão de modelagem em ADR.

## Requisito

| Campo              | Valor                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Identificador      | RF25                                                                                                                                        |
| Nome               | Marcar solicitação como duplicada                                                                                                           |
| Descrição          | Vincular uma Solicitação duplicada à Solicitação principal e alterar o Status da duplicada para `Duplicada` (19).                           |
| Critério de aceite | A operação registra o vínculo, troca o Status, exige `request:status_change` + Custódia, grava Auditoria e expõe a referência nas leituras. |

Fonte: issue [#304](https://github.com/NEO-Kaizen/backend/issues/304) e
`GLOSSARY.md` (termos **Duplicidade**, **Marcação de duplicidade**,
**Solicitação duplicada** e **Solicitação principal**).

## Contexto atual

- O RF16 apenas alerta sobre características em comum; não cria vínculo nem
  altera Status (`docs/rules/duplicate-detection.md`).
- O Status `Duplicada` (19) já existe no catálogo canônico, mas ainda não é
  formalmente reservado ao RF25. No banco limpo ele fica:
  - `is_terminal = true`, `is_final = true`, `closes_request = true`;
  - `visibility = INTERNAL` (`is_public = false`);
  - `is_duplicate_corpus_eligible = false`;
  - `triage_mode = conclusion_only` e `mapping_mode = none` — ou seja, a
    Triagem ainda pode escolhê-lo como saída.
- Não existe tabela de vínculo entre Solicitações. O card de `requests` usa
  `request_id BIGINT`; o protocolo é o identificador externo.
- A troca de Status passa por `applyStatusTransition`, que grava
  `concluded_at`, republica/suprime a projeção do RF16 e é protegida pelo
  trigger `enforce_request_status_audit` (exige exatamente um evento de
  Auditoria compatível na mesma transação).
- `recordAudit` já aceita `new_value` JSON e deriva `status_id` pelo campo
  `status`; o catálogo de Auditoria é tipado em `src/shared/audit/`.

## Decisões fechadas

| #   | Decisão                                                                                                                                  |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A operação é `POST /requests/{protocol}/mark-duplicate`, com o protocolo da principal no corpo.                                          |
| 2   | A leitura interna (`GET /requests/{protocol}/internal`) expõe os dois sentidos do vínculo.                                               |
| 3   | O Acompanhamento (`GET /requests/{protocol}/tracking`) expõe `duplicateOfProtocol` na Solicitação duplicada. O detalhe público não muda. |
| 4   | O Status 19 não é alvo de Triagem, Mapeamento nem `PATCH /status`; somente a Marcação o define.                                          |
| 5   | Solicitação duplicada em Status terminal (16, 17 ou 19) é recusada; sair de 16/17 continua exigindo a reabertura formal.                 |
| 6   | A Auditoria usa a ação dedicada `request.mark_duplicate`, com a principal no `new_value` JSON.                                           |
| 7   | O vínculo é um-para-muitos, de um nível só: cada duplicada tem uma principal; a principal pode ter várias duplicadas; não há cadeia.     |
| 8   | Desmarcar, reverter, unir conteúdo/Conversa/Anexos/Pendências e interface de Frontend ficam fora do escopo.                              |

## Modelo de domínio

**Invariantes**

1. Uma Solicitação é duplicada de no máximo uma principal.
2. Uma principal pode ter N duplicadas.
3. Uma duplicada não pode ser principal de outra Solicitação (sem cadeia).
4. Uma principal não pode ser ela mesma duplicada (sem cadeia).
5. Uma Solicitação não pode ser principal de si mesma.
6. A Marcação só vale para duplicada não terminal.
7. A duplicada passa ao Status 19 na mesma transação do vínculo e da Auditoria.
8. O vínculo é imutável nesta fatia: não há desmarcação.

**Status `Duplicada` (19)**

- Terminal, interno (`is_public = false`) e fora do corpus do RF16
  (`is_duplicate_corpus_eligible = false`).
- Não é saída de Triagem nem alvo de Mapeamento (`triage_mode = none`,
  `mapping_mode = none`).
- `PATCH /requests/{protocol}/status` recusa o id 19 com
  `409 rf25_use_mark_duplicate`; a única via é a Marcação.
- O nome é configurável (o Status não é core). A operação resolve o id 19 e usa
  o nome vigente no banco; não decide regra por nome.

## Persistência

### Tabela `request_duplicates`

Migration nova, depois de `20261126120200_enable_completed_status_in_duplicate_corpus.js`.

| Campo                  | Tipo        | Obrigatório | Restrição / Default                           | Finalidade                            |
| ---------------------- | ----------- | ----------- | --------------------------------------------- | ------------------------------------- |
| `duplicate_request_id` | BIGINT      | Sim         | PK, FK `requests.request_id` (RESTRICT)       | Solicitação duplicada (uma por linha) |
| `primary_request_id`   | BIGINT      | Sim         | FK `requests.request_id` (RESTRICT); indexado | Solicitação principal                 |
| `created_at`           | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                   | Momento da Marcação                   |
| `created_by`           | INTEGER     | Não         | FK `users.user_id` (SET NULL)                 | Ator que marcou a duplicidade         |

- `CHECK duplicate_request_id <> primary_request_id`
  (`chk_request_duplicates_not_self`).
- A PK em `duplicate_request_id` garante uma principal por duplicada.
- Índice `idx_request_duplicates_primary` em `primary_request_id` para a
  leitura reversa.
- Trigger `prevent_duplicate_chain` (BEFORE INSERT/UPDATE): recusa inserir uma
  linha cuja principal já seja duplicada ou cuja duplicada já seja principal.
  A validação de serviço repete a regra com mensagem de domínio; o trigger é a
  garantia de banco.
- Trigger de imutabilidade (opcional, recomendado): recusa UPDATE e DELETE em
  `request_duplicates`, preservando o histórico da Marcação.

`requests` **não** ganha coluna nova: o vínculo fica na tabela dedicada.

### Migration do Status 19

Migration idempotente que, para o `status_id = 19`:

- cria a linha se ela não existir (banco fora da cadeia canônica), com nome
  `Duplicada`, `order_number = 19`, `is_active = true`, `is_terminal = true`,
  `is_final = true`, `closes_request = true`, `visibility = INTERNAL`,
  `is_public = false`, `is_triage_exit = true`, `is_core = false`,
  `is_restricted = false`, `tone = neutral`, `triage_mode = none`,
  `mapping_mode = none` e `is_duplicate_corpus_eligible = false`;
- atualiza a linha existente apenas nas flags do RF25
  (`is_terminal`, `is_final`, `closes_request`, `triage_mode = none`,
  `mapping_mode = none`, `is_duplicate_corpus_eligible = false`);
- **não** renomeia um Status 19 já customizado em produção;
- `down` restaura `triage_mode = conclusion_only` e não apaga o Status (há FK
  em `requests.status_id`).

### Auditoria

- Adicionar `mark_duplicate` ao catálogo `request` em
  `src/shared/audit/auditCatalog.ts`.
- Incluir `request.mark_duplicate` em `requestStatusTransitionActions`
  (`src/shared/audit/statusTransition.ts`) para que o tempo por Status e a
  reconstrução da linha do tempo o reconheçam.
- Atualizar a função `enforce_request_status_audit` em migration nova:
  - aceitar `request.mark_duplicate` na lista de ações de transição;
  - quando `NEW.status_id = 19`, exigir um evento `request.mark_duplicate` na
    mesma transação (defesa extra contra `PATCH /status` direto).
- O evento grava:
  - `entity_type = 'request'`, `entity_id = protocolo da duplicada`;
  - `action_type = 'request.mark_duplicate'`;
  - `previous_value = <status anterior>`;
  - `new_value = {"status":"<nome vigente do 19>","primaryProtocol":"<principal>"}`;
  - `note = null`, `ip_address`, `change_origin = internal` (ou `admin` quando
    houver origem administrativa).

## Contrato HTTP

### `POST /requests/{protocol}/mark-duplicate`

- **Autenticação:** cookie de sessão (`authMiddleware`).
- **Permissão de rota:** `request:status_change`.
- **Custódia:** resolvida no service, a mesma do `PATCH /status`
  (`assigned` no Responsável da triagem ou do mapeamento; `all` para
  Administrador/Admin Root).
- **Payload** (`additionalProperties: false`):

```json
{ "primaryProtocol": "MAAT-8K3P-9X2M" }
```

- **Resposta 200:**

```json
{
  "protocol": "MAAT-AAAA-1111",
  "status": "Duplicada",
  "primaryProtocol": "MAAT-8K3P-9X2M"
}
```

- **Erros:**

| Código | `code`                          | Quando                                                             |
| ------ | ------------------------------- | ------------------------------------------------------------------ |
| 400    | —                               | Payload inválido, protocolo vazio ou chave desconhecida.           |
| 401    | —                               | Sem sessão ou token inválido.                                      |
| 403    | —                               | Sem `request:status_change` ou sem Custódia da duplicada.          |
| 404    | `request_not_found`             | Protocolo da duplicada ou da principal inexistente.                |
| 409    | `rf25_duplicate_terminal`       | Duplicada em Status terminal (16, 17 ou 19).                       |
| 409    | `rf25_already_duplicate`        | Já existe vínculo para a duplicada.                                |
| 409    | `rf25_primary_is_duplicate`     | A principal já é duplicada de outra Solicitação.                   |
| 409    | `rf25_duplicate_has_duplicates` | A duplicada já é principal de outra Solicitação (formaria cadeia). |
| 409    | `rf25_status_unavailable`       | O Status 19 está ausente, inativo ou com flags incompatíveis.      |
| 409    | `rf25_concurrent_change`        | A linha mudou entre a leitura e a gravação.                        |
| 422    | `rf25_self_duplicate`           | A principal é a própria duplicada.                                 |

O `404` da principal é uniforme: não revela se o protocolo existe fora da
Custódia do ator. A resposta nunca inclui dados internos da principal além do
protocolo.

### Leituras

`GET /requests/{protocol}/internal` (`InternalRequestDetail`):

```json
{
  "duplicateOfProtocol": "MAAT-8K3P-9X2M",
  "duplicateProtocols": ["MAAT-BBBB-2222", "MAAT-CCCC-3333"]
}
```

- `duplicateOfProtocol`: `string | null` — preenchido quando a Solicitação é
  duplicada.
- `duplicateProtocols`: `string[]` — protocolos das duplicadas quando a
  Solicitação é principal; vazio caso contrário. Ordenado por `created_at`.

`GET /requests/{protocol}/tracking` (`PublicRequestDetails` e
`RequesterRequestDetails`):

- `duplicateOfProtocol: string | null` — a Solicitação duplicada informa sua
  principal ao respectivo Solicitante.
- A lista reversa **não** entra no Acompanhamento: expor protocolos de outras
  Solicitações ao Solicitante da principal ampliaria a superfície de PII. A
  referência de volta é atendida pela leitura interna.

`GET /requests/{protocol}` (detalhe público) não muda.

## Fluxo da operação

1. Controller valida `protocol` e `primaryProtocol` com Zod e chama o service.
2. Service carrega a duplicada com `findRequestStatusContext` e aplica
   `requireRequestCustody` com `request:status_change`.
3. Carrega a principal pelo protocolo. Se não existir, `404`.
4. Valida, antes da transação:
   - principal ≠ duplicada (`422 rf25_self_duplicate`);
   - duplicada não terminal (`409 rf25_duplicate_terminal`);
   - principal não é duplicada (`409 rf25_primary_is_duplicate`);
   - duplicada não é principal de ninguém (`409 rf25_duplicate_has_duplicates`);
   - duplicada ainda não tem vínculo (`409 rf25_already_duplicate`).
5. Resolve o Status 19 por id e valida `is_active`, `is_terminal`,
   `is_duplicate_corpus_eligible = false`, `is_restricted = false`
   (`409 rf25_status_unavailable`).
6. Abre transação:
   - bloqueia as duas linhas de `requests` (`FOR NO KEY UPDATE`) e revalida
     Status, `closure_ref` e `reopen_ref` (concorrência);
   - revalida as invariantes 1–6 dentro da transação;
   - insere `request_duplicates` (`created_by = actor.id`);
   - chama `applyStatusTransition` com o Status 19 (nome lido do catálogo,
     `isPublic: false`) e o `expectedStatusId` da duplicada;
   - chama `recordAudit` com `request.mark_duplicate` e o `new_value` JSON;
   - devolve o protocolo da duplicada, o nome vigente do Status 19 e o
     protocolo da principal.
7. Após o commit, não há notificação: o Status 19 é interno. A projeção do RF16
   é suprimida por `terminal_status` na mesma transação.

Se qualquer etapa falhar, rollback desfaz vínculo, Status e Auditoria juntos.

## Implementação por camadas

1. **Migrations**
   - `..._create_request_duplicates.js`: tabela, FKs, CHECK, índice e triggers
     de cadeia/imutabilidade.
   - `..._configure_duplicate_status_and_audit.js`: flags do Status 19 e
     atualização de `enforce_request_status_audit`.
2. **Domínio compartilhado**
   - `src/shared/types/status.ts`: constante nomeada do Status 19 (sem incluir
     em `CORE_STATUS_IDS`, pois ele não é core).
   - `src/shared/audit/auditCatalog.ts` e
     `src/shared/audit/statusTransition.ts`: ação `request.mark_duplicate`.
3. **Repository**
   - `src/modules/requests/requests.repository.ts` (ou
     `requestDuplicates.repository.ts`): locks por protocolo, leitura do
     vínculo nos dois sentidos, inserção e checagens de cadeia.
4. **Service**
   - `src/modules/requests/duplicateMarking.service.ts`: orquestra validações,
     transação, `applyStatusTransition` e `recordAudit`.
   - `updateRequestStatus`: recusa o id 19 com `409 rf25_use_mark_duplicate`.
   - `findInternalByProtocol` e `getTracking`: incluir as referências.
5. **Controller/Router**
   - Handler fino `postMarkDuplicate` em `requests.controller.ts`.
   - Rota `POST /:protocol/mark-duplicate` com `authMiddleware` +
     `requirePermission("request:status_change")`, declarada antes de
     `/:protocol`.
   - Schema Zod `markDuplicateSchema` em `requests.schema.ts`.
6. **DTOs**
   - `RequestInternalDetail.dto.ts`: `duplicateOfProtocol` e
     `duplicateProtocols`.
   - `RequestTracking.dto.ts`: `duplicateOfProtocol`.
7. **Contrato OpenAPI**
   - `src/docs/paths/requests.ts`: nova rota.
   - `src/docs/schemas/request.ts` + `index.ts`: `MarkDuplicatePayload`,
     `MarkDuplicateResponse`, campos novos nos DTOs.
   - Gerar `docs/openapi.json` com `npm run docs:openapi` e validar com
     `npm run docs:openapi:check`.
8. **Documentação**
   - `docs/rules/duplicate-marking.md`: regras, autorização, erros, leituras e
     fronteira com o RF16.
   - `docs/rules/README.md`: índice.
   - `docs/database/duplicate-marking-persistence.md`: tabela, constraints,
     triggers e migrations.
   - `docs/database/requests-persistence.md`: referência à nova tabela e ao
     Status 19.
   - `docs/adr/0017-vinculo-de-duplicidade-sem-cadeia.md`: vínculo
     um-para-muitos, um nível, sem desmarcação; alternativa de coluna
     auto-referenciada em `requests` rejeitada.
   - `docs/rules/duplicate-detection.md`: nota de que o Status 19 agora é
     definido pelo RF25 e deixa de ser saída de Triagem.
9. **Testes** (ver seção própria).

## Estratégia de testes

- **Unit**
  - validações de autoduplicidade, terminal, principal duplicada, cadeia,
    vínculo existente e Status 19 indisponível;
  - montagem do `new_value` de Auditoria e do DTO de resposta.
- **Integration** (repositories mockados na fronteira)
  - sucesso: vínculo + Status + Auditoria;
  - falha em qualquer etapa: rollback completo;
  - RBAC: sem `request:status_change` → 403; sem Custódia → 404 uniforme;
  - recusas de domínio com os códigos da tabela.
- **DB** (PostgreSQL real, `npm run test:db:up`)
  - migrations: flags do Status 19, criação idempotente, `down` reversível;
  - constraints: PK, self-check, FKs, índice;
  - trigger de cadeia: A→B, B→C recusado; B→A e C→B concorrentes serializam
    pelo lock;
  - trigger de Auditoria: `request.mark_duplicate` aceito; `PATCH /status` para
    19 recusado; transação sem Auditoria falha;
  - leitura interna nos dois sentidos e tracking na duplicada;
  - projeção do RF16 suprimida com `terminal_status`;
  - `POST /requests/{protocol}/mark-duplicate` via HTTP real.
- **E2E**
  - contrato e erros principais, se o project já cobrir rotas de Solicitação.
- **Gate**
  - `npm run check`, `npm test`, `npm run docs:openapi`,
    `npm run docs:openapi:check`.

## Evidências esperadas

- Requisição/resposta da Marcação com protocolo da duplicada, da principal e
  Status resultante.
- Leitura interna da principal com `duplicateProtocols` e da duplicada com
  `duplicateOfProtocol`.
- Acompanhamento da duplicada com `duplicateOfProtocol`.
- Recusas: protocolo inexistente, autoduplicidade, duplicada terminal, principal
  já duplicada e cadeia.
- Linha de `request_duplicates` e evento `request.mark_duplicate` na Auditoria.
- Projeção do RF16 suprimida.
- Saída de `npm run docs:openapi:check`, typecheck, lint e testes.

## Critérios de aceite mapeados

- [ ] Marcar uma Solicitação informando o protocolo da principal.
- [ ] Vínculo persistido + Status `Duplicada` (19) na mesma transação.
- [ ] Principal referencia de volta as duplicadas na leitura interna.
- [ ] Duplicada informa a principal na leitura interna e no Acompanhamento.
- [ ] Recusa protocolo inexistente, autoduplicidade, principal já duplicada,
      duplicada terminal e cadeia, sem gravar vínculo nem Status.
- [ ] Auditoria `request.mark_duplicate` na mesma transação.
- [ ] Status 19 terminal, interno e inelegível ao corpus.
- [ ] `request:status_change` + Custódia aplicados.
- [ ] OpenAPI atualizado; `docs:openapi` e `docs:openapi:check` passam.
- [ ] Typecheck, lint e testes passam.

## Riscos e pontos de atenção

- **Mudança de comportamento da Triagem:** hoje o 19 é
  `triage_mode = conclusion_only`. A migration o torna `none`; o Frontend deve
  parar de oferecer `Duplicada` como saída de Triagem. O tipo histórico
  `TriageResult` permanece para leitura de registros antigos.
- **Status não-core:** o Administrador pode renomear, desativar ou alterar
  flags do 19. A operação resolve por id e valida as flags; se o catálogo estiver
  incompatível, responde `409 rf25_status_unavailable` em vez de gravar um
  estado inválido.
- **Concorrência:** o lock das duas linhas de `requests` na mesma ordem
  (protocolo da duplicada, depois da principal) evita deadlock e serializa
  marcações que compartilham uma das pontas.
- **Privacidade:** a lista reversa fica restrita à leitura interna; o
  Acompanhamento expõe apenas a principal da própria duplicada.
- **Sem desmarcação:** o vínculo é imutável; uma correção futura exigirá uma
  operação administrativa específica fora desta issue.

## Fora de escopo

- Alerta e detecção do RF16.
- Desmarcar duplicidade ou reverter o vínculo.
- Unir conteúdo, Conversa, Anexos ou Pendências.
- Interface de Frontend.
- Administração geral do catálogo de Status além do necessário ao Status 19.
- Reabrir Solicitação concluída/cancelada para marcá-la como duplicada.

## Referências

- Issue [#304](https://github.com/NEO-Kaizen/backend/issues/304)
- `GLOSSARY.md` — Duplicidade, Marcação de duplicidade, Solicitação duplicada,
  Solicitação principal.
- `docs/rules/duplicate-detection.md` — fronteira RF16 × RF25.
- `docs/rules/requests-lifecycle.md` — catálogo, transições e Auditoria.
- `docs/rbac.md` — `request:status_change` e Custódia.
- `docs/database/requests-persistence.md` — `requests` e `statuses`.
- `docs/database/duplicate-detection-persistence.md` — Status 19 e allowlist.
- `src/docs/` — fonte única do contrato HTTP.
