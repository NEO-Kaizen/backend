# Persistência das Solicitações

## Issues relacionadas

- Issue #23 — BANCO DE DADOS - Modelar persistência das solicitações
- Issue #53 — vínculo opcional da solicitação com `users`
- Issue #130 — revisão do banco de dados e melhorias
- Issue #148 — referência do encerramento para reabertura
- Issue #210 — `requests.concluded_at` para a janela do corpus de duplicidade

## Objetivo

Documentar a estrutura de banco de dados do fluxo de solicitações do NEO:
solicitante, tabelas de referência, solicitação, pendências, anexos,
preferências de horário, mapeamentos, triagens e observações internas, com seus
relacionamentos, restrições, índices e decisões de modelagem.

As regras de negócio que orientam esta modelagem estão em
[`docs/rules/requests-lifecycle.md`](../rules/requests-lifecycle.md); o contrato HTTP está em
[`src/docs/`](../../src/docs/). O inventário completo e os achados da revisão
estão em [`schema-review-130.md`](schema-review-130.md). A fonte de verdade do
schema é o diretório `migrations/`.

## Visão geral do modelo

O domínio de solicitações é composto por estas tabelas:

- `requesters`: dados do solicitante do pedido;
- `categories`: categorias da demanda (referência);
- `statuses`: matriz de status (referência; 18 status canônicos desde o RF25 — ids 1–17 e 19, com o 18 ausente);
- `priorities`: faixas de priorização (referência);
- `details_professional`: responsáveis técnicos (1:1 com `users`);
- `requests`: a solicitação e seus blocos de formulário e fluxo;
- `request_drafts`: rascunho retomável do formulário por conta (RF19);
- `pending_items`: pendências por campo abertas por analistas;
- `attachments`: anexos do pedido e, opcionalmente, de uma pendência;
- `request_time_preferences`: até três horários de preferência para mapeamento;
- `mappings`: esforços de mapeamento de uma solicitação;
- `mapping_participants`: participantes internos ou externos de um mapeamento;
- `triages`: histórico versionado de triagens;
- `request_internal_notes`: observações internas imutáveis;
- `request_internal_note_read_states`: checkpoint de leitura por usuário;
- `request_duplicates`: vínculo um-para-muitos entre Solicitação duplicada e
  principal (RF25 — issue #304; ver
  [`duplicate-marking-persistence.md`](duplicate-marking-persistence.md));
- `request_conversations`: cabeçalho 1:1 da Conversa (estado da resposta);
- `conversation_messages`: Mensagens da Conversa;
- `conversation_message_receipts`: entrega/leitura por Mensagem e destinatário;
- `conversation_read_states`: checkpoint de leitura por participante;
- `conversation_message_references`: Referências `#` de cada Mensagem (campo,
  anexo ou Pendência).

Tabelas fora deste domínio: `profiles`, `users`, `audit_history`,
`prioritization_evaluations`, `criteria`, `system_themes` e `system_settings`.

### Diagrama de relacionamento

```mermaid
erDiagram
    REQUESTERS ||--o{ REQUESTS : registers
    USERS ||--o{ REQUESTS : "authenticated owner (optional)"
    USERS ||--o| REQUEST_DRAFTS : "retomável (RF19)"
    USERS ||--o| REQUESTERS : "account extension (optional)"
    CATEGORIES ||--o{ REQUESTS : classifies
    STATUSES ||--o{ REQUESTS : "current / last public status"
    PRIORITIES ||--o{ REQUESTS : ranks
    DETAILS_PROFESSIONAL ||--o{ REQUESTS : "assigned / mapping assignee"
    REQUESTS ||--o{ PENDING_ITEMS : has
    REQUESTS ||--o{ ATTACHMENTS : has
    REQUESTS ||--o{ REQUEST_TIME_PREFERENCES : has
    PENDING_ITEMS ||--o{ ATTACHMENTS : may_have
    REQUESTS ||--o{ MAPPINGS : has
    DETAILS_PROFESSIONAL ||--o{ MAPPINGS : assigned_to
    STATUSES ||--o{ MAPPINGS : target_status
    MAPPINGS ||--o{ MAPPING_PARTICIPANTS : has
    USERS ||--o{ MAPPING_PARTICIPANTS : "internal participant"
    REQUESTS ||--o{ TRIAGES : has
    STATUSES ||--o{ TRIAGES : exit_status
    USERS ||--o{ TRIAGES : assignee
    REQUESTS ||--o{ REQUEST_INTERNAL_NOTES : has
    USERS ||--o{ REQUEST_INTERNAL_NOTES : authors
    REQUESTS ||--o{ REQUEST_INTERNAL_NOTE_READ_STATES : tracks
    USERS ||--o{ REQUEST_INTERNAL_NOTE_READ_STATES : reads
    REQUESTS ||--o| REQUEST_CONVERSATIONS : has
    REQUEST_CONVERSATIONS ||--o{ CONVERSATION_MESSAGES : contains
    USERS ||--o{ CONVERSATION_MESSAGES : authors
    CONVERSATION_MESSAGES ||--o{ CONVERSATION_MESSAGE_REFERENCES : references
    REQUESTS ||--o| REQUEST_DUPLICATES : "duplicada (1:1)"
    REQUESTS ||--o{ REQUEST_DUPLICATES : "principal (1:N)"
```

`PK` = Primary Key; `FK` = Foreign Key; `UK` = Unique Key.

## Tabela `requesters`

Armazena os dados do solicitante informados no bloco `requester` do formulário.
Opcionalmente estende uma conta de `users` (1:1).

| Campo                | Tipo         | Obrigatório | Restrição / Default                                             | Finalidade                           |
| -------------------- | ------------ | ----------- | --------------------------------------------------------------- | ------------------------------------ |
| `requester_id`       | UUID         | Sim         | PK, `gen_random_uuid()`                                         | Identificador interno do solicitante |
| `full_name`          | VARCHAR(150) | Sim         | NOT NULL                                                        | Nome completo — limite 150           |
| `corporate_email`    | VARCHAR(254) | Sim         | NOT NULL; UK `uk_requesters_email`, UK `uk_requesters_email_ci` | E-mail corporativo — limite 254      |
| `area`               | VARCHAR(100) | Não         | NULL permitido; indexado                                        | Área do solicitante — limite 100     |
| `department`         | VARCHAR(100) | Não         | NULL permitido                                                  | Departamento — limite 100            |
| `manager_name`       | VARCHAR(150) | Não         | NULL permitido                                                  | Gestor responsável — limite 150      |
| `additional_contact` | VARCHAR(100) | Não         | NULL permitido                                                  | Contato adicional — limite 100       |
| `user_id`            | INTEGER      | Não         | FK `users.user_id` (SET NULL); UK `uk_requesters_user`          | Conta correspondente (1:1)           |
| `created_at`         | TIMESTAMPTZ  | Sim         | DEFAULT `CURRENT_TIMESTAMP`                                     | Data e hora de criação               |

- `area` e `manager_name` passaram a ser nuláveis na migration
  `20260921000000_add_requesters_user_id.js` (extensão criada antes da primeira
  solicitação autenticada); o `POST /requests` continua exigindo ambos no
  payload.
- `corporate_email` tem unicidade case-insensitive (`uk_requesters_email_ci`,
  sobre `lower(corporate_email)`); a aplicação normaliza para lowercase antes
  de gravar/consultar. `uk_requesters_email` foi mantido para as buscas exatas
  pela coluna, que não usam o índice de expressão.

## Tabela `categories`

Tabela de referência administrável pelo módulo de configurações.

| Campo           | Tipo        | Obrigatório | Restrição / Default                                                 | Finalidade                 |
| --------------- | ----------- | ----------- | ------------------------------------------------------------------- | -------------------------- |
| `category_id`   | INTEGER     | Sim         | PK, auto increment                                                  | Identificador da categoria |
| `name`          | VARCHAR(80) | Sim         | UK `uk_categories_name`; UK `uk_categories_name_ci` (`lower(name)`) | Nome — limite 80           |
| `description`   | TEXT        | Não         | NULL permitido                                                      | Descrição                  |
| `status`        | ENUM        | Sim         | `active`/`inactive`; DEFAULT `active`                               | Situação do cadastro       |
| `display_order` | INTEGER     | Não         | NULL permitido                                                      | Ordem de exibição          |
| `created_at`    | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                                         | Data e hora de criação     |

- `uk_categories_name_ci` reforça no banco a unicidade case-insensitive.
- índice em `status` (`idx_categories_status`).

## Tabela `statuses`

Armazena o catálogo de Status do Motor v4. Apenas parte dos Status é pública
(`is_public = true`); os 18 valores semeados (ids 1–17 e 19, com o id 18
ausente) são a referência base, não uma lista fechada. A semântica das flags e
modos (`is_core`, `is_public`,
`is_terminal`, `is_restricted`, `is_paused`, `triage_mode`, `mapping_mode`)
está em [`Pausa de Status`](../rules/requests-lifecycle.md#pausa-de-status) e
nas regras de [ciclo de vida](../rules/requests-lifecycle.md);
esta seção descreve apenas o schema. O default de `is_active` passou a `true`
na revisão #130 (`20260929000000_database_review_integrity_tuning.js`).

| Campo                          | Tipo         | Obrigatório | Restrição / Default                   | Finalidade                                             |
| ------------------------------ | ------------ | ----------- | ------------------------------------- | ------------------------------------------------------ |
| `status_id`                    | INTEGER      | Sim         | PK, auto increment                    | Identificador                                          |
| `order_number`                 | INTEGER      | Sim         | UK `uk_statuses_order` (DEFERRABLE)   | Ordem de exibição                                      |
| `name`                         | VARCHAR(100) | Sim         | UK `uk_statuses_name`                 | Nome                                                   |
| `description`                  | TEXT         | Não         | NULL permitido                        | Descrição                                              |
| `tone`                         | ENUM         | Sim         | `status_tone`; DEFAULT `info`         | Tom visual                                             |
| `is_active`                    | BOOLEAN      | Sim         | DEFAULT TRUE (revisão #130)           | Status disponível para uso                             |
| `is_core`                      | BOOLEAN      | Sim         | DEFAULT FALSE                         | Status central do fluxo                                |
| `is_restricted`                | BOOLEAN      | Sim         | DEFAULT FALSE                         | Exige administrador para transição                     |
| `is_terminal`                  | BOOLEAN      | Sim         | DEFAULT FALSE                         | Encerra a solicitação                                  |
| `triage_mode`                  | ENUM         | Sim         | `status_triage_mode`; DEFAULT `none`  | Como o status se relaciona à triagem                   |
| `mapping_mode`                 | ENUM         | Sim         | `status_mapping_mode`; DEFAULT `none` | Como se relaciona ao mapeamento                        |
| `is_public`                    | BOOLEAN      | Sim         | DEFAULT FALSE                         | Visível ao solicitante                                 |
| `is_paused`                    | BOOLEAN      | Sim         | DEFAULT FALSE                         | Indica se o Status pausa a contagem ativa              |
| `is_duplicate_corpus_eligible` | BOOLEAN      | Sim         | DEFAULT TRUE                          | Status alimenta o corpus público de duplicidade (RF16) |

### Restrições

- `order_number` e `name` são únicos e obrigatórios; `order_number` é
  `DEFERRABLE INITIALLY DEFERRED` para permitir a renumeração atômica do
  `PATCH /portal-config/statuses`.
- Status core (`1, 3, 4, 6, 7, 16, 17`) não podem ser removidos, renomeados,
  desativados nem ter flags/modos alterados;
- o `CHECK` de `entity_type` da auditoria é independente deste catálogo.
- O enum `status_tone` usa `error | success | info | warning | neutral`;
  `status_triage_mode`/`status_mapping_mode` usam
  `none | free | conclusion_only`.
- As colunas legadas `is_final`, `is_triage_exit`, `closes_request` e
  `visibility` foram removidas pelo motor v4.

Valores semeados (referência, não invariante):

| id  | Nome                        | Core | Público | Terminal | triageMode      | mappingMode     | Restrito |
| --- | --------------------------- | ---- | ------- | -------- | --------------- | --------------- | -------- |
| 1   | Solicitação enviada         | sim  | sim     | não      | none            | none            | não      |
| 2   | Aguardando triagem          | não  | sim     | não      | none            | none            | não      |
| 3   | Em triagem                  | sim  | sim     | não      | free            | none            | não      |
| 4   | Pendente de informações     | sim  | sim     | não      | free            | free            | não      |
| 5   | Aguardando mapeamento       | não  | sim     | não      | conclusion_only | none            | não      |
| 6   | Mapeamento agendado         | sim  | não     | não      | none            | conclusion_only | não      |
| 7   | Em mapeamento               | sim  | sim     | não      | none            | free            | não      |
| 8   | Em análise de viabilidade   | não  | não     | não      | free            | free            | não      |
| 9   | Elegível                    | não  | não     | não      | conclusion_only | conclusion_only | não      |
| 10  | Não elegível                | não  | não     | não      | conclusion_only | conclusion_only | não      |
| 11  | Priorizado                  | não  | não     | não      | none            | none            | sim      |
| 12  | Backlog                     | não  | não     | não      | conclusion_only | conclusion_only | não      |
| 13  | Direcionado para outra área | não  | não     | não      | conclusion_only | conclusion_only | não      |
| 14  | Em desenvolvimento          | não  | não     | não      | free            | none            | não      |
| 15  | Em homologação              | não  | não     | não      | free            | none            | não      |
| 16  | Concluído                   | sim  | sim     | sim      | conclusion_only | conclusion_only | não      |
| 17  | Cancelado                   | sim  | sim     | sim      | conclusion_only | conclusion_only | não      |
| 19  | Duplicada                   | não  | não     | sim      | conclusion_only | none            | não      |

O id 19 (`Duplicada`) é criado pela migration do RF25
(`20261215120000_create_duplicate_status`) e restaurado como saída de Triagem
pela migration `20261218120000_restore_duplicate_triage_exit`: terminal,
interno, não restrito, inelegível ao corpus
(`is_duplicate_corpus_eligible = false`), com `triage_mode = conclusion_only` e
`mapping_mode = none`. O nome pode ser alterado pelo Administrador; a Triagem e
a Marcação resolvem o id e usam o nome vigente, sem depender do literal. A
tabela `request_duplicates` guarda o vínculo da Marcação; ver
[`duplicate-marking-persistence.md`](duplicate-marking-persistence.md).

As regras de transição estão em
[`docs/rules/requests-lifecycle.md`](../rules/requests-lifecycle.md).

## Tabela `priorities`

Faixas de priorização e peso usado no cálculo do score (RN-007/RN-008).

| Campo            | Tipo         | Obrigatório | Restrição / Default         | Finalidade                          |
| ---------------- | ------------ | ----------- | --------------------------- | ----------------------------------- |
| `priority_id`    | INTEGER      | Sim         | PK, auto increment          | Identificador da faixa              |
| `level`          | VARCHAR(50)  | Sim         | UK `uk_priorities_level`    | `Baixa`, `Média`, `Alta`, `Crítica` |
| `min_score`      | DECIMAL(4,1) | Sim         | CHECK 10..50                | Limite inferior                     |
| `max_score`      | DECIMAL(4,1) | Sim         | CHECK 10..50; `min <= max`  | Limite superior                     |
| `default_weight` | DECIMAL(3,2) | Sim         | NOT NULL                    | Peso padrão                         |
| `color_code`     | VARCHAR(50)  | Não         | NULL permitido              | Cor associada                       |
| `description`    | TEXT         | Não         | NULL permitido              | Descrição                           |
| `created_at`     | TIMESTAMPTZ  | Sim         | DEFAULT `CURRENT_TIMESTAMP` | Data e hora de criação              |

## Tabela `details_professional`

Responsáveis técnicos atribuíveis (1:1 com `users`). Criada como
`professionals` e renomeada pela migration
`20260917013250_rename_professionals_to_details_professional.js`; nome e e-mail
vêm de `users`, nunca desta tabela.

| Campo                   | Tipo         | Obrigatório | Restrição / Default                         | Finalidade                    |
| ----------------------- | ------------ | ----------- | ------------------------------------------- | ----------------------------- |
| `professional_id`       | UUID         | Sim         | PK, `gen_random_uuid()`                     | Identificador do responsável  |
| `user_id`               | INTEGER      | Sim         | NOT NULL; UK; FK `users.user_id` (RESTRICT) | Usuário correspondente        |
| `job_title`             | VARCHAR(100) | Não         | NULL permitido                              | Cargo/função                  |
| `specialties`           | TEXT         | Não         | NULL permitido                              | Especialidades                |
| `attended_category_ids` | TEXT         | Não         | NULL permitido                              | Categorias atendidas          |
| `status`                | ENUM         | Sim         | `active`/`inactive`; DEFAULT `active`       | Está na rotação de atribuição |
| `capacity`              | INTEGER      | Sim         | DEFAULT 5                                   | Capacidade de atendimento     |
| `notes`                 | TEXT         | Não         | NULL permitido                              | Observações internas          |

| Campo                   | Tipo         | Obrigatório | Restrição / Default                     | Finalidade                        |
| ----------------------- | ------------ | ----------- | --------------------------------------- | --------------------------------- |
| `professional_id`       | UUID         | Sim         | Primary Key, `gen_random_uuid()`        | Identificador do responsável      |
| `user_id`               | INTEGER      | Sim         | NOT NULL; UNIQUE; FK `users.user_id`    | Usuário do sistema correspondente |
| `job_title`             | VARCHAR(100) | Não         | NULL permitido                          | Cargo/função (não é o perfil)     |
| `specialties`           | TEXT         | Não         | NULL permitido                          | Especialidades                    |
| `attended_category_ids` | TEXT         | Não         | NULL permitido                          | Categorias atendidas              |
| `status`                | ENUM         | Sim         | `active` / `inactive`; DEFAULT `active` | Está na rotação de atribuição     |
| `capacity`              | INTEGER      | Sim         | DEFAULT 5                               | Capacidade de atendimento         |
| `notes`                 | TEXT         | Não         | NULL permitido                          | Observações internas              |

### Restrições

- `user_id` referencia `users.user_id` com `ON DELETE RESTRICT` e é `UNIQUE`
  (`uk_details_professional_user`) — garante o 1:1;
- `status` usa o tipo nativo `professional_status` com valor padrão `active`.
  É independente de `users.is_active`: um analista em licença fica `inactive`
  aqui e continua logando;
- índice em `status` (`idx_details_professional_status`).

Elegibilidade para atribuição (ver `docs/rules/assignment.md` e `docs/rbac.md`):
`details_professional.status = 'active'`, `users.is_active`, Perfil ativo e
flag de Atribuibilidade mais as chaves de trabalho exigidas para a etapa.

## Tabela `requests`

Cada linha é uma solicitação, identificada pelo protocolo público e pelo
`request_id` interno sequencial.

### Identificação e blocos do formulário

| Campo                          | Tipo          | Obrigatório | Restrição / Default                   | Finalidade                      |
| ------------------------------ | ------------- | ----------- | ------------------------------------- | ------------------------------- |
| `request_id`                   | BIGINT        | Sim         | PK, `nextval('requests_request_seq')` | Identificador interno           |
| `protocol`                     | VARCHAR(25)   | Sim         | UK `uk_requests_protocol`             | Protocolo público FPE/Feistel   |
| `requester_id`                 | UUID          | Sim         | FK `requesters` (RESTRICT)            | Solicitante                     |
| `title`                        | VARCHAR(150)  | Sim         | NOT NULL                              | Título                          |
| `request_type`                 | VARCHAR(80)   | Sim         | NOT NULL                              | Tipo de solicitação             |
| `process_name`                 | VARCHAR(150)  | Sim         | NOT NULL                              | Nome do processo                |
| `need_description`             | VARCHAR(4000) | Sim         | NOT NULL                              | Descrição da necessidade        |
| `problem_opportunity`          | VARCHAR(4000) | Sim         | NOT NULL                              | Problema/oportunidade           |
| `expected_result`              | VARCHAR(4000) | Sim         | NOT NULL                              | Resultado esperado              |
| `justification`                | VARCHAR(4000) | Sim         | NOT NULL                              | Justificativa                   |
| `process_description`          | VARCHAR(4000) | Sim         | NOT NULL                              | Descrição do processo atual     |
| `process_steps`                | VARCHAR(4000) | Sim         | NOT NULL                              | Etapas do processo              |
| `systems_used`                 | VARCHAR(255)  | Sim         | NOT NULL                              | Sistemas utilizados             |
| `execution_frequency`          | VARCHAR(50)   | Sim         | NOT NULL                              | Frequência                      |
| `approximate_volume`           | VARCHAR(100)  | Sim         | NOT NULL                              | Volumetria                      |
| `people_involved`              | INTEGER       | Sim         | CHECK `> 0`                           | Pessoas envolvidas              |
| `average_duration`             | VARCHAR(60)   | Sim         | NOT NULL                              | Tempo médio                     |
| `estimated_monthly_effort`     | DECIMAL(10,2) | Sim         | CHECK `>= 0`                          | Esforço mensal em horas         |
| `has_manual_controls`          | BOOLEAN       | Sim         | NOT NULL                              | Existem controles manuais       |
| `manual_controls_detail`       | VARCHAR(1000) | Não         | NULL permitido                        | Detalhe dos controles           |
| `main_risks`                   | VARCHAR(2000) | Sim         | NOT NULL                              | Riscos                          |
| `client_impact`                | VARCHAR(2000) | Sim         | NOT NULL                              | Impacto no cliente              |
| `operational_impact`           | ENUM          | Sim         | `Baixo`/`Médio`/`Alto`/`Crítico`      | Impacto operacional             |
| `desired_deadline`             | DATE          | Sim         | NOT NULL                              | Prazo desejado                  |
| `perceived_criticality`        | ENUM          | Sim         | `Baixa`/`Média`/`Alta`/`Crítica`      | Criticidade percebida           |
| `has_process_documentation`    | BOOLEAN       | Não         | NULL permitido                        | Existe documentação do processo |
| `process_documentation_detail` | VARCHAR(1000) | Não         | NULL permitido                        | Detalhe                         |
| `has_similar_solution`         | BOOLEAN       | Não         | NULL permitido                        | Existe solução semelhante       |
| `similar_solution_detail`      | VARCHAR(1000) | Não         | NULL permitido                        | Detalhe                         |
| `depends_on_other_areas`       | BOOLEAN       | Não         | NULL permitido                        | Depende de outras áreas         |
| `other_areas_detail`           | VARCHAR(1000) | Não         | NULL permitido                        | Detalhe                         |
| `handles_restricted_info`      | BOOLEAN       | Não         | NULL permitido                        | Trata informações restritas     |
| `restricted_info_detail`       | VARCHAR(1000) | Não         | NULL permitido                        | Detalhe                         |
| `additional_notes`             | VARCHAR(2000) | Não         | NULL permitido                        | Observações adicionais          |

### Colunas de fluxo, triagem e acompanhamento

`requests.closure_ref` é um UUID anulável que identifica o encerramento
corrente. O trigger gera um UUID ao inserir ou mover um pedido para
`Concluído` (16) ou `Cancelado` (17), inclusive na troca entre esses estados.
Edições comuns preservam o UUID. A saída desses estados limpa a referência.
A migration preenche a referência dos pedidos legados em 16 ou 17 e mantém
suas datas e auditorias existentes.

`requests.last_reopened_at` é o marco anulável do ciclo reaberto, gravado sob
bloqueio com o relógio do PostgreSQL. As consultas operacionais de pendências,
mapeamento e prioridade usam esse marco e conservam os registros anteriores.
A identidade do ciclo é `requests.reopen_ref`, um UUID anulável gerado na mesma
transação da reabertura: é ele que o acompanhamento devolve como
`cancelCycleRef` e que a autorização de cancelamento compara. O UUID não
depende de relógio, fuso ou representação textual; dois ciclos nunca
compartilham a mesma referência. Edições comuns preservam o UUID e apenas uma
nova reabertura o substitui. O evento `request.reopen` pode arquivar em
`audit_history.previous_meeting` uma projeção legada sem mapeamento
correspondente, antes de limpar a reunião vigente.

| Campo                     | Tipo         | Obrigatório | Restrição / Default                            | Finalidade                                                   |
| ------------------------- | ------------ | ----------- | ---------------------------------------------- | ------------------------------------------------------------ |
| `category_id`             | INTEGER      | Sim         | FK `categories` (RESTRICT)                     | Categoria                                                    |
| `status_id`               | INTEGER      | Sim         | FK `statuses` (RESTRICT)                       | Status atual                                                 |
| `last_public_status_id`   | INTEGER      | Não         | FK `statuses` (RESTRICT); indexado             | Último status público (painel do solicitante)                |
| `priority_id`             | INTEGER      | Não         | FK `priorities` (RESTRICT)                     | Prioridade                                                   |
| `professional_id`         | UUID         | Não         | FK `details_professional` (SET NULL)           | Responsável técnico                                          |
| `mapping_professional_id` | UUID         | Não         | FK `details_professional` (SET NULL); indexado | Designado para executar o mapeamento                         |
| `requester_user_id`       | INTEGER      | Não         | FK `users` (SET NULL); indexado                | Conta autenticada que criou (NULL no modo público)           |
| `screening_result`        | VARCHAR(50)  | Não         | CHECK `ck_requests_screening_result`           | Resultado da triagem: `elegivel`/`nao_elegivel`              |
| `internal_notes`          | TEXT         | Não         | NULL permitido                                 | Notas internas (campo texto legado, em uso)                  |
| `next_steps`              | TEXT         | Não         | NULL permitido                                 | Próximos passos                                              |
| `last_technical_message`  | TEXT         | Não         | NULL permitido                                 | Última mensagem pública do responsável                       |
| `estimated_completion`    | DATE         | Não         | NULL permitido                                 | Previsão de conclusão                                        |
| `meeting_scheduled_for`   | TIMESTAMPTZ  | Não         | NULL permitido                                 | Data/hora da reunião de mapeamento                           |
| `meeting_link`            | TEXT         | Não         | NULL permitido                                 | Link da reunião                                              |
| `created_by`              | VARCHAR(254) | Sim         | NOT NULL                                       | Usuário/e-mail de criação                                    |
| `created_at`              | TIMESTAMPTZ  | Sim         | DEFAULT `CURRENT_TIMESTAMP`                    | Criação                                                      |
| `updated_by`              | VARCHAR(254) | Não         | NULL permitido                                 | Usuário/e-mail da última atualização                         |
| `updated_at`              | TIMESTAMPTZ  | Não         | NULL permitido                                 | Última atualização                                           |
| `last_external_update_at` | TIMESTAMPTZ  | Não         | NULL permitido                                 | Última atualização visível ao solicitante                    |
| `concluded_at`            | TIMESTAMPTZ  | Não         | NULL permitido                                 | Entrada no Status 16; preservado ao reaplicar, limpo ao sair |

- Índices: `idx_requests_created_at`, `_status`, `_category`, `_priority`,
  `_professional`, `_requester`, `_requester_user`, `_mapping_professional`,
  `_last_public_status`, `_desired_deadline`.
- `people_involved > 0` (`ck_requests_people_involved`);
  `estimated_monthly_effort >= 0` (`ck_requests_estimated_monthly_effort`).
- `screening_result` aceita apenas `elegivel`, `nao_elegivel` ou `NULL`
  (`ck_requests_screening_result`).

### Respostas "Sim/Não (+ detalhamento)"

Os campos derivados de `YesNoDetail` são persistidos como um par: uma flag
booleana e uma coluna de detalhe (`VARCHAR(1000)`). A string de detalhe só é
preenchida quando a resposta é afirmativa; a obrigatoriedade do detalhe é
responsabilidade da aplicação.

## Tabela `pending_items`

Armazena pendências por campo/observação. As regras de ciclo de vida estão em
[`docs/rules/pending-items.md`](../rules/pending-items.md).

| Campo                | Tipo         | Obrigatório | Restrição / Default                                      | Finalidade                        |
| -------------------- | ------------ | ----------- | -------------------------------------------------------- | --------------------------------- |
| `pending_item_id`    | UUID         | Sim         | PK, `gen_random_uuid()`                                  | Identificador                     |
| `request_id`         | BIGINT       | Sim         | FK `requests` (CASCADE)                                  | Solicitação                       |
| `batch_id`           | UUID         | Sim         | DEFAULT `gen_random_uuid()`; indexado                    | Agrupa pendências criadas juntas  |
| `type`               | ENUM         | Sim         | `field_edit`/`observation`                               | Tipo                              |
| `field_key`          | VARCHAR(100) | Não         | NULL permitido                                           | Chave do campo alvo               |
| `field_label`        | VARCHAR(255) | Não         | NULL permitido                                           | Rótulo do campo                   |
| `current_value`      | JSONB        | Não         | NULL permitido                                           | Valor atual do campo              |
| `comment`            | TEXT         | Sim         | NOT NULL                                                 | Observação da pendência           |
| `status`             | ENUM         | Sim         | `requested`/`responded`/`validated`; DEFAULT `requested` | Situação                          |
| `corrected_value`    | JSONB        | Não         | NULL permitido                                           | Valor corrigido pelo solicitante  |
| `response_text`      | TEXT         | Não         | NULL permitido                                           | Resposta textual                  |
| `responded_at`       | TIMESTAMPTZ  | Não         | NULL permitido                                           | Respondida em                     |
| `validated_at`       | TIMESTAMPTZ  | Não         | NULL permitido                                           | Validada em                       |
| `request_attachment` | BOOLEAN      | Sim         | DEFAULT FALSE                                            | Exige anexo do solicitante        |
| `deadline`           | DATE         | Não         | NULL permitido                                           | Prazo                             |
| `created_by`         | VARCHAR(254) | Sim         | NOT NULL                                                 | Usuário/e-mail de criação         |
| `created_at`         | TIMESTAMPTZ  | Sim         | DEFAULT `CURRENT_TIMESTAMP`                              | Criação                           |
| `description`        | TEXT         | Sim         | NOT NULL                                                 | **Legado** — espelho de `comment` |

- `request_id` referencia `requests.request_id` com `ON DELETE CASCADE`;
- `type` usa o tipo nativo `pending_item_type`;
- `status` usa o tipo nativo `pending_item_status` com valor padrão
  `requested`;
- `batch_id` + `request_attachment` são uniformes no lote;
- Índices: `idx_pending_items_status`, `_request_status`, `_batch`. O índice
  simples `idx_pending_items_request` foi removido na revisão #130 (prefixo já
  coberto por `_request_status`).
- As colunas `requested_fields`, `requires_attachment`,
  `expected_attachment_type`, `resolution`, `resolved_by` e `resolved_at`
  foram removidas pela revisão do banco (substituídas pelo contrato 03).
- A coluna `is_visible_to_requester` foi removida (toda pendência é para o
  solicitante).

## Tabela `attachments`

Metadados dos anexos derivados no servidor.

| Campo                     | Tipo          | Obrigatório | Restrição / Default                  | Finalidade                 |
| ------------------------- | ------------- | ----------- | ------------------------------------ | -------------------------- |
| `attachment_id`           | UUID          | Sim         | PK, `gen_random_uuid()`              | Identificador do anexo     |
| `request_id`              | BIGINT        | Sim         | FK `requests` (CASCADE)              | Solicitação associada      |
| `pending_item_id`         | UUID          | Não         | FK `pending_items` (SET NULL)        | Pendência associada        |
| `conversation_message_id` | BIGINT        | Não         | FK `conversation_messages` (CASCADE) | Mensagem da Conversa       |
| `file_name`               | VARCHAR(255)  | Sim         | NOT NULL                             | Nome original              |
| `file_path`               | VARCHAR(1000) | Sim         | NOT NULL                             | Chave no diretório privado |
| `content_type`            | VARCHAR(100)  | Sim         | CHECK de formato                     | MIME do anexo              |
| `size_bytes`              | BIGINT        | Sim         | CHECK 1..30MB                        | Tamanho em bytes           |
| `content_hash`            | VARCHAR(64)   | Não         | NULL permitido                       | SHA-256 do binário         |
| `uploaded_by`             | VARCHAR(254)  | Não         | NULL permitido                       | Usuário/e-mail do envio    |
| `uploaded_at`             | TIMESTAMPTZ   | Sim         | DEFAULT `CURRENT_TIMESTAMP`          | Data e hora do envio       |
| `removed_at`              | TIMESTAMPTZ   | Não         | NULL permitido                       | Remoção lógica do anexo    |

- As origens são mutuamente exclusivas (`ck_attachments_single_origin`):
  solicitação (`request_id` apenas), Pendência (`pending_item_id`) ou
  Mensagem da Conversa (`conversation_message_id`). `request_id` existe em
  todas para a contagem global e a autorização por protocolo.
- `content_type` cobre a allowlist da Conversa: PDF, DOC, DOCX, ODT, RTF, XLS,
  XLSX, CSV, ODS, PPT, PPTX, PNG, JPG/JPEG, WEBP e GIF
  (`ck_attachments_content_type`). Solicitação e Pendência continuam aceitando
  só PDF, DOCX, XLSX, PNG e JPG pela validação da aplicação.
- `size_bytes` aceita até 30MB (`ck_attachments_size_bytes`); a aplicação
  impõe 10MB para documento, 30MB para imagem da Conversa e mantém 10MB para
  solicitação e Pendência. A Mensagem aceita 5 anexos e 50MB no total; a
  solicitação aceita 50 anexos ativos somando as três origens.
- `removed_at` marca o anexo substituído ou de Mensagem removida. A linha e os
  bytes permanecem no armazenamento privado para a Auditoria (#262), mas o
  anexo sai da Conversa, das listagens públicas e do limite global.
- `content_hash` é o SHA-256 hexadecimal do binário. Ele é calculado apenas
  nos uploads da Conversa e usado no snapshot canônico da Auditoria. A migration
  `20261206120000_add_conversation_audit_protocol_and_hash` também preenche o
  hash dos anexos de Mensagem existentes quando o arquivo está disponível.
- A aplicação valida a assinatura do conteúdo além de extensão + MIME: PDF,
  PNG, JPEG, GIF e WEBP pela assinatura do formato; OOXML/ODF pelo container
  ZIP; DOC/XLS/PPT pelo container OLE2; RTF pelo cabeçalho e CSV como texto
  UTF-8 ou Windows-1252 sem NUL. Um arquivo renomeado não atravessa a allowlist.
- O `down` da migration `20261205150000_add_conversation_message_attachments`
  é fail-closed, alinhado ao ADR 0008: se houver anexo de Mensagem ou Mensagem
  só-anexo, recusa o rollback e orienta exportar/remover os dados antes; não
  apaga linhas, bytes nem Auditoria automaticamente.
- `file_path` é uma chave relativa a `ATTACHMENT_DIR` (default
  `UPLOAD_DIR/private`), nunca uma URL pública. A rota estática `/uploads`
  serve apenas `portal/` e `avatars/`; o binário só sai pela rota autorizada
  `GET /requests/:protocol/attachments/:attachmentId` (solicitação/Pendência)
  ou `GET /requests/:protocol/conversation/attachments/:attachmentId`
  (Conversa). Anexos da Conversa respondem 404 na rota da solicitação.
- Índice `idx_attachments_conversation_message` atende a listagem por Mensagem.
- A migration `20261203120000_private_attachment_storage` move os arquivos
  existentes para o diretório privado e normaliza `file_path`. O `up` registra
  o caminho original de cada linha em um manifesto oculto dentro do
  `ATTACHMENT_DIR`; o `down` usa esse manifesto para restaurar o caminho e o
  arquivo exatos (basename, `/uploads/...` ou absoluto). Linhas criadas após o
  `up` voltam ao formato de basename do armazenamento anterior.
- Índices: `_pending_item`, `_uploaded_at` e `_request_uploaded` (novo, para a
  listagem ordenada por envio). O antigo `idx_attachments_request` foi removido
  por ser redundante com `_request_uploaded`. A coluna `is_restricted` e seu
  índice ocioso foram removidos pela revisão do banco.

## Tabela `request_time_preferences`

Até três opções de data/hora declaradas pelo solicitante para o mapeamento.

| Campo                        | Tipo        | Obrigatório | Restrição / Default         | Finalidade                 |
| ---------------------------- | ----------- | ----------- | --------------------------- | -------------------------- |
| `request_time_preference_id` | INTEGER     | Sim         | PK, auto increment          | Identificador              |
| `request_id`                 | BIGINT      | Sim         | FK `requests` (CASCADE)     | Solicitação associada      |
| `scheduled_for`              | TIMESTAMP   | Sim         | NOT NULL                    | Data e hora (sem timezone) |
| `created_at`                 | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP` | Criação                    |

- `(request_id, scheduled_for)` é único (`uk_request_time_preferences_slot`).
- `scheduled_for` é `timestamp` sem timezone por decisão explícita do helper
  (`src/shared/utils/date.ts`); a troca para `timestamptz` exige mudança
  coordenada no código.
- O limite de três opções é validado pela aplicação.

## Tabela `mappings`

Esforços de mapeamento de uma solicitação (1:N). No máximo um esforço aberto por
solicitação.

| Campo                    | Tipo          | Obrigatório | Restrição / Default                            | Finalidade                     |
| ------------------------ | ------------- | ----------- | ---------------------------------------------- | ------------------------------ |
| `mapping_id`             | UUID          | Sim         | PK, `gen_random_uuid()`                        | Identificador exposto na API   |
| `request_id`             | BIGINT        | Sim         | FK `requests` (CASCADE)                        | Solicitação                    |
| `professional_id`        | UUID          | Não         | FK `details_professional` (SET NULL); indexado | Designado a executar           |
| `scheduled_for`          | TIMESTAMPTZ   | Não         | NULL permitido                                 | Data/hora agendada             |
| `duration_minutes`       | INTEGER       | Não         | CHECK 15..480                                  | Duração                        |
| `modality`               | ENUM          | Não         | `mapping_modality` (`REMOTE`/`IN_PERSON`)      | Modalidade                     |
| `meeting_link`           | VARCHAR(500)  | Não         | NULL permitido                                 | Link                           |
| `location`               | VARCHAR(500)  | Não         | NULL permitido                                 | Local                          |
| `notes`                  | VARCHAR(2000) | Não         | NULL permitido                                 | Observações                    |
| `is_concluded`           | BOOLEAN       | Sim         | DEFAULT FALSE                                  | Esforço concluído              |
| `concluded_at`           | TIMESTAMPTZ   | Não         | NULL permitido                                 | Concluído em                   |
| `target_status_id`       | INTEGER       | Não         | FK `statuses` (RESTRICT); indexado             | Status de destino na conclusão |
| `justification`          | TEXT          | Não         | NULL permitido                                 | Justificativa da conclusão     |
| `last_technical_message` | TEXT          | Não         | NULL permitido                                 | Última mensagem pública        |
| `created_by`             | VARCHAR(254)  | Sim         | NOT NULL                                       | Criado por                     |
| `created_at`             | TIMESTAMPTZ   | Sim         | DEFAULT `CURRENT_TIMESTAMP`                    | Criação                        |
| `updated_by`             | VARCHAR(254)  | Não         | NULL permitido                                 | Atualizado por                 |
| `updated_at`             | TIMESTAMPTZ   | Não         | NULL permitido                                 | Última atualização             |
| `appointment_status`     | ENUM          | Não         | `mapping_appointment_status`                   | Ciclo do agendamento (RF06)    |
| `confirmed_at`           | TIMESTAMPTZ   | Não         | NULL permitido                                 | Confirmação                    |
| `cancelled_at`           | TIMESTAMPTZ   | Não         | NULL permitido                                 | Cancelamento                   |
| `cancellation_reason`    | VARCHAR(2000) | Não         | NULL permitido                                 | Motivo do cancelamento         |
| `rescheduled_at`         | TIMESTAMPTZ   | Não         | NULL permitido                                 | Reagendamento                  |
| `reschedule_reason`      | VARCHAR(2000) | Não         | NULL permitido                                 | Motivo do reagendamento        |
| `rescheduled_from_id`    | UUID          | Não         | FK `mappings` (SET NULL)                       | Agendamento substituído        |

- `duration_minutes` usa `ck_mappings_duration_minutes` (15 a 480).
- Índices: `_request_concluded`, `_professional`, `_target_status`,
  `_request_created` (novo) e `idx_mappings_request_appointment_status`
  (`request_id`, `appointment_status`). O índice simples `idx_mappings_request`
  foi removido na revisão #130 (prefixo já coberto por `_request_concluded`).
- **Invariante:** `uk_mappings_one_open_per_request` — índice único parcial em
  `request_id` `WHERE is_concluded = false`.
- **CHECK** `ck_mappings_concluded_at`: `concluded_at` é preenchido se e somente
  se `is_concluded` for `true`.
- **CHECKs do agendamento (RF06/#263):** `ck_mappings_appointment_concluded`
  (agendamento só existe em conclusão para o Status 6 com reunião completa:
  `scheduled_for`, `duration_minutes` e `modality`); `ck_mappings_appointment_confirmed`;
  `ck_mappings_appointment_cancelled` (cancelado exige `cancelled_at` e
  `cancellation_reason`); e `ck_mappings_appointment_rescheduled` (reagendado
  exige `rescheduled_at`).
- A unicidade de um agendamento vigente (`SCHEDULED`/`CONFIRMED`) por ciclo é
  garantida na camada de serviço, sob lock de `requests`: a reabertura preserva
  agendamentos antigos como histórico e eles não podem bloquear o novo ciclo.

## Tabela `mapping_appointment_events`

Histórico append-only das ações do agendamento de reunião (RF06/#263), exposto
em `GET /queue/requests/:protocol/mapping/appointments`.

| Campo           | Tipo          | Obrigatório | Restrição / Default                | Finalidade                                      |
| --------------- | ------------- | ----------- | ---------------------------------- | ----------------------------------------------- |
| `event_id`      | UUID          | Sim         | PK, `gen_random_uuid()`            | Identificador do evento                         |
| `mapping_id`    | UUID          | Sim         | FK `mappings` (CASCADE)            | Agendamento                                     |
| `action`        | ENUM          | Sim         | `mapping_appointment_event_action` | `CREATED`/`CONFIRMED`/`CANCELLED`/`RESCHEDULED` |
| `scheduled_for` | TIMESTAMPTZ   | Não         | NULL permitido                     | Data/hora no momento da ação                    |
| `reason`        | VARCHAR(2000) | Não         | NULL permitido                     | Motivo (cancelamento/reagendamento)             |
| `actor_user_id` | INTEGER       | Não         | FK `users` (SET NULL)              | Ator da ação                                    |
| `created_at`    | TIMESTAMPTZ   | Sim         | DEFAULT `CURRENT_TIMESTAMP`        | Quando ocorreu                                  |

- Índice `idx_mapping_appointment_events_mapping` (`mapping_id`, `created_at`).
- Escrita apenas por inserção; correções viram novos eventos.

## Tabela `mapping_participants`

Participantes de um mapeamento: internos (vinculados a `users.user_id`) ou
externos (nome/e-mail informados no payload).

| Campo            | Tipo         | Obrigatório | Restrição / Default             | Finalidade                          |
| ---------------- | ------------ | ----------- | ------------------------------- | ----------------------------------- |
| `participant_id` | UUID         | Sim         | PK, `gen_random_uuid()`         | Identificador                       |
| `mapping_id`     | UUID         | Sim         | FK `mappings` (CASCADE)         | Mapeamento                          |
| `user_id`        | INTEGER      | Não         | FK `users` (RESTRICT); indexado | Participante interno                |
| `name`           | VARCHAR(255) | Não         | NULL permitido                  | Nome (interno herdado ou externo)   |
| `email`          | VARCHAR(255) | Não         | NULL permitido                  | E-mail (interno herdado ou externo) |
| `created_at`     | TIMESTAMPTZ  | Sim         | DEFAULT `CURRENT_TIMESTAMP`     | Criação                             |

- `uk_mapping_participants_user` → único (`mapping_id`, `user_id`).
- `uk_mapping_participants_email` → único (`mapping_id`, `lower(email)`).
- `idx_mapping_participants_user`. O índice `idx_mapping_participants_mapping`
  foi removido na revisão #130 (prefixo já coberto pelas duas UKs).
- **CHECK** `ck_mapping_participants_internal_or_external`:
  `user_id IS NOT NULL OR (name IS NOT NULL AND email IS NOT NULL)`.
- A FK com `ON DELETE RESTRICT` impede que a remoção de um usuário transforme
  um participante interno em aparente participante externo.

## Tabela `triages`

Histórico versionado de triagens (append). O snapshot fica normalizado em
colunas; a proveniência (`occurred_at`/ator/origem) vem do `audit_history`
(`entity_type = 'request'`, `action_type = 'request.triage'`).

| Campo                                 | Tipo          | Obrigatório | Restrição / Default                | Finalidade                      |
| ------------------------------------- | ------------- | ----------- | ---------------------------------- | ------------------------------- |
| `triage_id`                           | UUID          | Sim         | PK (fornecido pela aplicação)      | Identificador                   |
| `request_id`                          | BIGINT        | Sim         | FK `requests` (CASCADE)            | Solicitação                     |
| `adherent_to_scope`                   | VARCHAR(3)    | Sim         | CHECK `Sim`/`Não`/`''`             | Aderente ao escopo              |
| `adherent_justification`              | TEXT          | Sim         | DEFAULT `''`                       | Justificativa                   |
| `change_category`                     | VARCHAR(3)    | Sim         | CHECK `Sim`/`Não`/`''`             | Muda de categoria               |
| `new_category`                        | VARCHAR(40)   | Sim         | DEFAULT `''`                       | Nova categoria                  |
| `preliminary_complexity`              | TEXT          | Sim         | DEFAULT `''`                       | Complexidade preliminar         |
| `perceived_risks`                     | TEXT          | Sim         | DEFAULT `''`                       | Riscos percebidos               |
| `suggested_responsible`               | VARCHAR(150)  | Sim         | DEFAULT `''`                       | Responsável sugerido            |
| `suggested_responsible_justification` | TEXT          | Sim         | DEFAULT `''`                       | Justificativa do responsável    |
| `exit_status`                         | INTEGER       | Sim         | FK `statuses` (RESTRICT); indexado | Status de saída                 |
| `result`                              | VARCHAR(1000) | Sim         | NOT NULL                           | Resultado                       |
| `conclusion_justification`            | TEXT          | Sim         | NOT NULL                           | Justificativa da conclusão      |
| `assignee_user_id`                    | INTEGER       | Não         | FK `users` (SET NULL); indexado    | Designado (v4)                  |
| `assignee_name`                       | TEXT          | Não         | NULL permitido                     | Snapshot do nome do designado   |
| `assignee_email`                      | TEXT          | Não         | NULL permitido                     | Snapshot do e-mail do designado |
| `last_technical_message`              | TEXT          | Não         | NULL permitido                     | Última mensagem pública         |

- Índices: `idx_triages_request_triage` (`request_id`, `triage_id`),
  `_exit_status`, `_assignee_user`.

## Tabelas de observações internas

### `request_internal_notes`

Observações internas imutáveis, uma linha por nota.

| Campo                             | Tipo        | Obrigatório | Restrição / Default                                | Finalidade                        |
| --------------------------------- | ----------- | ----------- | -------------------------------------------------- | --------------------------------- |
| `internal_note_id`                | BIGSERIAL   | Sim         | PK                                                 | Identificador                     |
| `request_id`                      | BIGINT      | Sim         | FK `requests` (RESTRICT)                           | Solicitação                       |
| `author_user_id`                  | INTEGER     | Sim         | FK `users` (RESTRICT); indexado                    | Autor                             |
| `author_profile_id_at_creation`   | INTEGER     | Não         | FK `profiles` (RESTRICT); NULL em notas históricas | Perfil do autor na criação (id)   |
| `author_profile_name_at_creation` | VARCHAR(60) | Sim         | congelado                                          | Perfil do autor na criação (nome) |
| `content`                         | TEXT        | Sim         | CHECK 1..4000 (após `btrim`)                       | Conteúdo                          |
| `created_at`                      | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                        | Criação                           |

- UK `uk_request_internal_notes_request_note` (`request_id`,
  `internal_note_id`) — alvo da FK composta do checkpoint.
- `idx_request_internal_notes_timeline` (`request_id`, `created_at`,
  `internal_note_id`) e `idx_request_internal_notes_author`.

### `request_internal_note_read_states`

Checkpoint de leitura por usuário (uma linha por solicitação/usuário).

| Campo               | Tipo        | Obrigatório | Restrição / Default                          | Finalidade         |
| ------------------- | ----------- | ----------- | -------------------------------------------- | ------------------ |
| `request_id`        | BIGINT      | Sim         | PK composta; FK composta → notes             | Solicitação        |
| `user_id`           | INTEGER     | Sim         | PK composta; FK `users` (RESTRICT); indexado | Usuário            |
| `last_read_note_id` | BIGINT      | Sim         | FK composta → notes; indexado                | Última nota lida   |
| `read_at`           | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                  | Momento da leitura |

- PK `pk_request_internal_note_read_states` (`request_id`, `user_id`).
- FK `fk_internal_note_read_states_request_note` (`request_id`,
  `last_read_note_id`) → `request_internal_notes` (RESTRICT).

## Tabelas da Conversa (RF21)

A Conversa é única por solicitação (1:1) e nasce bloqueada e vazia. O banco
cria a linha de cabeçalho para toda solicitação — backfill das existentes e
trigger `trg_requests_create_conversation` para as novas —, de modo que a
ausência da Conversa é uma inconsistência, não um estado válido.

### `request_conversations`

| Campo                          | Tipo        | Obrigatório | Restrição / Default         | Finalidade                        |
| ------------------------------ | ----------- | ----------- | --------------------------- | --------------------------------- |
| `conversation_id`              | BIGSERIAL   | Sim         | PK                          | Identificador                     |
| `request_id`                   | BIGINT      | Sim         | FK `requests` (CASCADE); UK | Solicitação (1:1)                 |
| `response_locked`              | BOOLEAN     | Sim         | DEFAULT `TRUE`              | Resposta do Solicitante bloqueada |
| `response_unlocked_at`         | TIMESTAMPTZ | Não         | NULL permitido              | Momento da última liberação       |
| `response_unlocked_by_user_id` | INTEGER     | Não         | FK `users` (SET NULL)       | Ator da última liberação          |
| `created_at`                   | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP` | Criação                           |
| `updated_at`                   | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP` | Última alteração do cabeçalho     |

- UK `uk_request_conversations_request` (`request_id`) garante a relação 1:1.
- `response_unlocked_at` e `response_unlocked_by_user_id` guardam a última
  liberação; o bloqueio muda apenas `response_locked` e preserva esses campos.
- Cada liberação/bloqueio grava `conversation.unlock`/`conversation.lock` na
  mesma transação, com ator, momento e estado anterior/novo (ADR 0011).
- Os eventos `conversation` e `conversation_message` gravam
  `audit_history.request_protocol` (indexado) para a consulta por solicitação.
  O download do anexo original usa
  `GET /audit-history/:id/attachments/:attachmentId`, com `audit:read` +
  Custódia, e valida o UUID no snapshot do evento.
- `ON DELETE CASCADE` acompanha a remoção da solicitação (as Mensagens também
  caem), sem apagar a Auditoria, que guarda o evento e o snapshot.

### `conversation_messages`

| Campo                | Tipo        | Obrigatório | Restrição / Default                                              | Finalidade           |
| -------------------- | ----------- | ----------- | ---------------------------------------------------------------- | -------------------- |
| `message_id`         | BIGSERIAL   | Sim         | PK                                                               | Identificador        |
| `conversation_id`    | BIGINT      | Sim         | FK `request_conversations` (CASCADE)                             | Conversa             |
| `author_user_id`     | INTEGER     | Não         | FK `users` (RESTRICT); nulo no autor anônimo                     | Autor da Mensagem    |
| `author_kind`        | ENUM        | Sim         | `responsible`/`requester`/`system`                               | Lado do autor        |
| `content`            | TEXT        | Sim         | CHECK 0..2000 (após `btrim`)                                     | Texto simples        |
| `created_at`         | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                                      | Criação              |
| `edited_at`          | TIMESTAMPTZ | Não         | NULL permitido                                                   | Última edição        |
| `deleted_at`         | TIMESTAMPTZ | Não         | NULL permitido                                                   | Remoção lógica       |
| `deleted_by_user_id` | INTEGER     | Não         | FK `users` (SET NULL)                                            | Quem removeu         |
| `deleted_by_kind`    | ENUM        | Não         | Tipo de `author_kind`; aplicação grava `requester`/`responsible` | Lado de quem removeu |

- `author_kind = 'system'` identifica o marcador de liberação/bloqueio da
  resposta: `content` é “Resposta liberada”/“Resposta bloqueada”,
  `author_user_id` é o ator e `created_at` é o momento. O marcador entra na
  timeline paginada e não emite `conversation_message.create`; o evento do gate
  fica em `conversation.unlock`/`conversation.lock`.
- O autor anônimo (Solicitante sem conta, #253) tem `author_user_id` nulo e
  `author_kind = 'requester'`; o CHECK
  `ck_conversation_messages_anonymous_author` exige o vínculo para os demais
  lados. A projeção resolve o nome pelo snapshot do Solicitante e devolve
  `author.id = anonymous`. O rollback dessa migration é fail-closed com
  Mensagens anônimas (ADR 0008).
- `idx_conversation_messages_history` (`conversation_id`, `message_id`) atende a
  paginação por cursor. Não há índice dedicado a `deleted_at`: o tombstone é
  lido na mesma página por `message_id` e filtrado na projeção.
- A edição marca `edited_at` e grava `conversation_message.edit` com o snapshot
  anterior e o novo. A exclusão lógica preenche `deleted_at`,
  `deleted_by_user_id` e `deleted_by_kind`; a projeção devolve `content: null`
  e o marcador, enquanto o texto original fica em `conversation_message.delete`
  ou `conversation_message.moderate` (ADR 0011). A linha não é apagada.
- `deleted_by_kind` reutiliza o enum de `author_kind`, que também aceita
  `system`; a aplicação grava apenas `requester`/`responsible`. A moderação
  interna, inclusive do Administrador, grava `responsible` com o
  `deleted_by_user_id` real de quem removeu; o lado do autor original continua
  em `author_kind`.
- A janela de 15 minutos conta de `created_at` e é comparada no PostgreSQL com
  `now()`, não com o relógio da aplicação; a moderação do
  Responsável/Administrador não tem janela e vale no Status terminal.
- `content` vazio representa Mensagem só de anexo; a aplicação exige ao menos
  um anexo ativo nesse caso. Anexos vinculados por
  `attachments.conversation_message_id` entram na issue #249.

### `conversation_message_references`

| Campo            | Tipo         | Obrigatório | Restrição / Default                   | Finalidade             |
| ---------------- | ------------ | ----------- | ------------------------------------- | ---------------------- |
| `reference_id`   | BIGSERIAL    | Sim         | PK                                    | Identificador          |
| `message_id`     | BIGINT       | Sim         | FK `conversation_messages` (CASCADE)  | Mensagem da Referência |
| `reference_type` | VARCHAR(20)  | Sim         | CHECK `field`/`attachment`/`pendency` | Tipo do alvo           |
| `target_id`      | VARCHAR(255) | Sim         | —                                     | Identidade do alvo     |
| `created_at`     | TIMESTAMPTZ  | Sim         | DEFAULT `CURRENT_TIMESTAMP`           | Criação                |

- UK `uk_conversation_message_references_target` (`message_id`,
  `reference_type`, `target_id`) impede a Referência duplicada na mesma
  Mensagem. O índice por alvo não existe porque a leitura atual busca por
  `message_id` (atendido pelo prefixo da UK); uma consulta por alvo, se surgir na
  Auditoria (#262), pode criar o índice próprio.
- A tabela guarda apenas a identidade (`reference_type` + `target_id`), sem nome
  nem valor: a projeção resolve o valor atual no catálogo do acompanhamento. O
  alvo removido continua vinculado e vira “Indisponível” na leitura.
- `field` usa as chaves do catálogo de campos mais `request.protocol`,
  `request.status` e `request.meeting`; `attachment` usa o UUID de anexo da
  solicitação ou de Pendência; `pendency` usa o UUID de `pending_items` do ciclo
  corrente. Dados internos e alvos de outra solicitação não entram no catálogo.
- O snapshot de `conversation_message.create/edit` inclui as Referências como
  identidade, sem congelar o valor do alvo (ADR 0011).
- O `down` é fail-closed: com Referências gravadas, recusa apagar as linhas e
  orienta removê-las antes (ADR 0008).

### `conversation_read_states`

| Campo                  | Tipo        | Obrigatório | Restrição / Default                  | Finalidade                |
| ---------------------- | ----------- | ----------- | ------------------------------------ | ------------------------- |
| `conversation_id`      | BIGINT      | Sim         | FK `request_conversations` (CASCADE) | Conversa                  |
| `user_id`              | INTEGER     | Sim         | FK `users` (RESTRICT)                | Participante autenticado  |
| `last_read_message_id` | BIGINT      | Sim         | FK `conversation_messages` (CASCADE) | Checkpoint de leitura     |
| `read_at`              | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`          | Momento da última leitura |

- PK `pk_conversation_read_states` (`conversation_id`, `user_id`): uma linha por
  participante autenticado. Só o Solicitante e o Responsável corrente têm
  checkpoint; outros leitores internos não geram estado. O anônimo não tem
  linha.
- O checkpoint só avança (`GREATEST`): reler Mensagens antigas não retrocede o
  marcador. A leitura também marca as Notificações da Conversa como lidas.
- Leitura e entrega não entram na Auditoria.

### `conversation_message_receipts`

| Campo               | Tipo        | Obrigatório | Restrição / Default                  | Finalidade         |
| ------------------- | ----------- | ----------- | ------------------------------------ | ------------------ |
| `receipt_id`        | BIGSERIAL   | Sim         | PK                                   | Identificador      |
| `message_id`        | BIGINT      | Sim         | FK `conversation_messages` (CASCADE) | Mensagem           |
| `recipient_user_id` | INTEGER     | Sim         | FK `users` (RESTRICT)                | Destinatário atual |
| `delivered_at`      | TIMESTAMPTZ | Não         | NULL até a entrega                   | Entrega            |
| `read_at`           | TIMESTAMPTZ | Não         | NULL até a leitura                   | Leitura            |
| `created_at`        | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`          | Criação            |
| `updated_at`        | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`          | Última atualização |

- UK `uk_conversation_message_receipts_message_recipient` (`message_id`,
  `recipient_user_id`) mantém um recibo por Mensagem e destinatário.
- O destinatário é o Responsável corrente ou o Solicitante, resolvido no
  contexto da Conversa. Mensagens do próprio participante, marcadores de sistema
  e Mensagens removidas não geram recibo. Outros leitores internos não geram
  confirmação.
- Abrir a página mais recente preenche `delivered_at` e `read_at` de todas as
  Mensagens do lado oposto até o checkpoint efetivo, inclusive as que ficaram
  fora da página por causa do `limit`; `PUT /read` avança o checkpoint de forma
  explícita e idempotente. O checkpoint antigo não marca Mensagem posterior. O
  recibo é projetado de volta ao remetente na leitura da Conversa.

## Protocolo

O identificador público de rastreio é o **protocolo**, uma coluna de texto
(`protocol VARCHAR(25)`, `UNIQUE`, `NOT NULL`). Ele é **não enumerável** e
derivado do `request_id` interno por FPE/Feistel (ex.: `MAAT-8K3P-9X2M`),
conforme as regras em [`docs/rules/requests-lifecycle.md`](../rules/requests-lifecycle.md).

- `request_id` é gerado pela sequence `requests_request_seq`;
- a aplicação pré-aloca o `request_id` com `nextval`, calcula o código FPE e o
  grava no mesmo `INSERT`;
- a constraint `UNIQUE` do protocolo atua como rede de segurança contra
  colisões;
- buracos na sequence são aceitáveis (o `request_id` é interno).

## Decisões de modelagem

- **Solicitante em tabela própria:** `requesters` evita repetir dados do
  solicitante e permite acompanhamento por e-mail; `corporate_email` é único
  (case-sensitive; a aplicação normaliza).
- **Vínculo com a conta autenticada:** `requests.requester_user_id` (anulável,
  `ON DELETE SET NULL`) referencia a conta; o snapshot público continua em
  `requesters`. A coincidência de e-mail entre conta e snapshot é invariante da
  aplicação, não do banco.
- **`created_by` com o e-mail do solicitante:** no `POST /requests` público não
  há usuário autenticado; a coluna guarda o e-mail normalizado do solicitante
  (por isso foi alargada para `VARCHAR(254)`).
- **Vínculo com a conta autenticada (`requester_user_id`):** a solicitação criada
  por usuário autenticado referencia `users.user_id` (coluna anulável, issue #53).
  O snapshot público dos dados continua em `requesters`; a conta é a propriedade
  verificável. Qualquer Perfil autenticado pode solicitar (`Solicitante`,
  `Analista`, `Visualizador`, `Administrador`) — não há restrição de Perfil no banco. A
  coincidência de e-mail entre conta e snapshot é invariante da aplicação, não do
  banco. Não há `UNIQUE`: um usuário pode possuir múltiplas solicitações.
- **Exclusão de usuário:** `requester_user_id` usa `ON DELETE SET NULL` — apagar
  a conta preserva a solicitação e a rastreabilidade (`requesters` + `created_by`
  continuam), mesmo padrão de `professional_id` e `system_settings.updated_by`.
- **Categorias, status e prioridades como referência:** normalizam os domínios
  `category`, `status` e `priority` e viabilizam o CRUD de configurações.
- **`request_id` sequencial + protocolo FPE:** o identificador interno é
  sequencial e o protocolo público é não enumerável, atendendo à proteção
  contra varredura sequencial (IDOR).
- **Obrigatoriedade e limites espelhados no banco:** os campos obrigatórios do
  contrato são `NOT NULL` e os limites de caracteres são refletidos em
  `VARCHAR`, conforme os blocos descritos em [`docs/rules/requests-lifecycle.md`](../rules/requests-lifecycle.md).
- **`YesNoDetail` como flag + detalhe:** a resposta "Sim/Não (+ detalhamento)"
  vira duas colunas; o detalhe é a própria resposta positiva.
- **Preferências de horário em tabela filha:** `schedulePreferences` é uma lista;
  cada horário vira uma linha, com `ON DELETE CASCADE`.
- **Prioridade nula até a triagem:** `priority_id` é nullable até o processo de
  priorização preencher o nível.
- **Triagem versionada:** `triages` guarda o snapshot imutável; o estado atual
  não é sobrescrito.
- **Mapeamento com histórico:** `mappings` é 1:N por solicitação, com no máximo
  um aberto (índice único parcial).
- **Participantes internos/externos:** `mapping_participants.user_id` é
  opcional; externos exigem nome e e-mail (CHECK). Desde a revisão #130 a FK
  interna usa `ON DELETE RESTRICT` para não perder a proveniência do participante.
- **Observações internas imutáveis:** `request_internal_notes` não é editada;
  correções viram novas notas. O checkpoint de leitura é por usuário.
- **Auditoria append-only:** `audit_history` tem trigger que impede UPDATE/DELETE
  (`20260923000001_add_audit_history_append_only_guard.js`). As FKs dos snapshots
  de Status usam `ON DELETE SET NULL`; a trigger permite somente essa nulificação
  automática dos IDs quando um Status é removido. Os valores textuais do evento
  permanecem no histórico (`20261201150000_fix_status_audit_constraints.js`).
  A migration `20261206120000_add_conversation_audit_protocol_and_hash` faz um
  backfill one-time de `request_protocol` com o trigger desligado apenas na
  própria transação, exceção registrada em
  [`docs/rules/audit-trail.md`](../rules/audit-trail.md).
- **Exclusão de anexos:** `attachments.request_id` usa `ON DELETE CASCADE`
  (anexo não existe sem o pedido), enquanto a referência a `pending_items` usa
  `ON DELETE SET NULL`.
- **Ambiente:** o banco de desenvolvimento usa PostgreSQL 18 em Docker
  (`postgres:18-alpine`, conforme o `README.md`). O schema utiliza `gen_random_uuid()`
  e enums nativos, disponíveis na versão.

## Tabela `request_drafts`

Rascunho retomável do formulário de Solicitação por conta autenticada (RF19).
Criada pela migration `20261219180000_create_request_drafts.js`. Regras de
domínio em [`docs/rules/request-draft.md`](../rules/request-draft.md).

| Campo              | Tipo        | Obrigatório | Restrição / Default                                          | Finalidade                                      |
| ------------------ | ----------- | ----------- | ------------------------------------------------------------ | ----------------------------------------------- |
| `request_draft_id` | INTEGER     | Sim         | PK, auto increment                                           | Identificador interno do rascunho               |
| `user_id`          | INTEGER     | Sim         | UK `uk_request_drafts_user_id`; FK `users.user_id` (CASCADE) | Conta dona do rascunho (1 rascunho por usuário) |
| `draft`            | JSONB       | Sim         | NOT NULL; estrutura validada na aplicação                    | Estado do formulário (`RequestDraftPayload`)    |
| `created_at`       | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                                  | Criação do registro                             |
| `updated_at`       | TIMESTAMPTZ | Sim         | DEFAULT `CURRENT_TIMESTAMP`                                  | Última gravação; base do TTL de 7 dias          |

- `user_id` é único (`uk_request_drafts_user_id`): um rascunho por usuário,
  atualizado por upsert (`ON CONFLICT (user_id)`).
- A FK usa `ON DELETE CASCADE`: excluir a conta remove o rascunho.
- A identidade (`fullName`, `corporateEmail`) é reescrita no JSONB a partir da
  conta na leitura e na gravação (`GET`/`PUT`); não há coluna própria para ela.
- Rascunho com mais de 7 dias sem renovação de `updated_at` é removido na
  leitura (`GET /requests/draft`).

## Fora do escopo

Não fazem parte desta Issue:

- geração do protocolo FPE/Feistel (issue própria);
- validação de payload, limites e partes `multipart/form-data`;
- endpoints de cadastro, listagem, consulta e edição de solicitações;
- tabelas e regras de triagem, priorização, fila, auditoria e a modelagem
  completa do mapeamento (duração, modalidade, local, participantes,
  confirmação); a migration `202609100014` adiciona apenas os campos mínimos
  de reunião (`meeting_scheduled_for`, `meeting_link`) exigidos pelo painel
  público de acompanhamento;
- implementação automática de `updated_at`;
- normalização de `attended_category_ids`;
- padronização do vocabulário de `TriageResult` nos campos de triagem.

## Migrations

A estrutura é controlada por migrations do Knex, em três diretórios:
`migrations/` (autenticação, configuração e auditoria),
`migrations/requester_request/` (domínio de solicitações) e
`migrations/users/`. O `knexfile.js` carrega os três e ordena por timestamp. A
lista abaixo é o núcleo inicial; migrations posteriores de status, pendências,
anexos e auditoria vivem em `migrations/requester_request/` e prevalecem sobre
esta fotografia. Ordem do núcleo:

Marcos relevantes do domínio:

1. `202609100001`–`202609100014`: modelagem inicial (requesters, referências,
   requests, pendências, anexos e preferências).
2. `20260916120000`: vínculo opcional `requests.requester_user_id` (issue #53).
3. `20260917013250`: rename `professionals` → `details_professional`.
4. `20260918000000`: `mappings` e `mapping_participants`.
5. `20260921000000`: `requesters.user_id` (1:1 com `users`).
6. `20260921000002`: contrato de pendências 03 (`batch_id`, `comment`, ciclo
   `requested/responded/validated`).
7. `20260922000000`: remove `is_visible_to_requester`.
8. `20260923000000`: `triages`.
9. `20260924000000` + `20260926000000`: motor de status v4 (status 1–17).
10. `20260927000000`: revisão do banco (índices de FK, invariantes de mapeamento
    e `audit_history.occurred_at` como `timestamptz`).
11. `20260928000000`: limpeza de legados, unicidade case-insensitive de e-mails,
    CHECK de conclusão de mapeamento e índice de timeline de auditoria.
12. `20260929000000`: defaults alinhados à aplicação, `varchar(254)` nas colunas
    de e-mail, índices redundantes removidos, índices de consulta, CHECKs de
    domínio e FK de participante interno com `RESTRICT`.
13. `20261203120000`: ciclo de vida do agendamento de reunião (RF06/#263) —
    colunas e CHECKs em `mappings`, tabela `mapping_appointment_events` e
    backfill dos mapeamentos legados concluídos para o Status 6.
14. `20261215120000`–`20261215122000`: Marcação de duplicidade (RF25/#304) —
    Status 19 `Duplicada` com flags do RF25, tabela `request_duplicates` com
    triggers de cadeia/imutabilidade e `enforce_request_status_audit` exigindo
    `request.mark_duplicate` no Status 19.
15. `20261218120000`: restauração do Status 19 como saída de Triagem (#351) —
    `triage_mode = conclusion_only`, ajuste do trigger para aceitar
    `request.triage` ou `request.mark_duplicate` ao entrar no 19 e `down`
    reversível às flags do RF25 sem apagar o Status.

### Execução

```bash
npm run migrate:latest
npm run migrate:rollback
npm run migrate:make -- migration-name
```

## Validações

- `npm run migrate:latest` em banco novo — 58 migrations;
- `npm run seed:run` — 11 seeds;
- rollback/reaplicação das três migrations da revisão;
- `npm run typecheck`, `npm run lint` e Prettier nos arquivos alterados.

O detalhamento dos achados e das melhorias da revisão está em
[`schema-review-130.md`](schema-review-130.md).
