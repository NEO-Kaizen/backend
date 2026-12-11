# Priorização e Sugestão de prioridade

A **Calculadora de Priorização** transforma as **Notas de critério** da Triagem
na Priorização da Solicitação. A **Sugestão de prioridade** (RF30) propõe
Notas a partir dos **Sinais de priorização** da Solicitação com regras
determinísticas; ela é automática e **não vinculativa**. Só vira Prioridade
quando o analista aceita, revisa e salva a avaliação pelo fluxo existente.

Termos canônicos: [`GLOSSARY.md`](../../GLOSSARY.md). Decisões de produto:
ADRs [0017](../adr/0017-sugestao-de-prioridade-por-regras-deterministicas.md)
e [0018](../adr/0018-auditoria-da-exibicao-da-sugestao-fora-do-rf30.md). O
formato do fio está na especificação OpenAPI em `src/docs/`.

## Avaliação salva × sugestão

- `PUT /prioritization/{protocol}/score` persiste a decisão humana em
  `prioritization_evaluations`, atualiza o estado da Priorização e grava o
  evento `prioritization.evaluate` na Auditoria.
- `POST /prioritization/{protocol}/suggestion` é **somente leitura**: não grava
  `prioritization_evaluations`, não altera `requests.priority_id`, não muda
  Status e **não cria evento de Auditoria**. A exibição da sugestão não é
  auditada (ADR 0018).
- `Aceitar sugestão` no frontend apenas pré-preenche as Notas e a
  justificativa na Calculadora. O analista revisa e usa `Salvar notas`, que
  chama o `PUT` e mantém a Auditoria de `prioritization.evaluate`.

## Autorização

A sugestão exige a chave `prioritization:write` **e** Custódia do Responsável
da Triagem (`requests.professional_id` → `details_professional.user_id`), a
mesma regra da avaliação salva. Sem sessão a resposta é `401`; sem chave ou sem
Custódia, `403`. Tentativas negadas continuam registrando o evento de segurança
já existente da priorização.

## Calculadora e fonte única

O endpoint reutiliza exatamente a mesma Calculadora da avaliação salva:

1. exige **10 Critérios ativos**; configuração divergente responde `500`;
2. calcula o score pela média ponderada dos pesos vigentes
   (`soma(nota × peso) / soma(pesos) × 10`, arredondado a 1 casa decimal);
3. classifica o score pelas faixas cadastradas em `priorities`.

O cliente nunca envia score nem classificação: o servidor recalcula. O
`maxScore` é 50 (Nota máxima 5 × 10). `rulesVersion` identifica a versão das
regras determinísticas (`rules-v1`).

## Tabela v1 de Critérios e Sinais

Cada Critério combina um Sinal principal (peso 10) e um secundário (peso 5).

| Critério                  | Sinal principal (10)                          | Sinal secundário (5)                   |
| ------------------------- | --------------------------------------------- | -------------------------------------- |
| `impacto_operacional`     | `operationalImpact`                           | `perceivedCriticality`                 |
| `risco_operacional`       | `hasManualControls`                           | `mainRisks` (texto)                    |
| `urgencia`                | `desiredDeadline`                             | `executionFrequency`                   |
| `volumetria`              | `approximateVolume`                           | `peopleInvolved`                       |
| `esforco_manual`          | `estimatedMonthlyEffort`                      | `averageDuration`                      |
| `impacto_cliente`         | `clientImpact` (texto)                        | `operationalImpact`                    |
| `prazo_regulatorio`       | `desiredDeadline`                             | `mainRisks` (texto)                    |
| `areas_impactadas`        | `dependsOnOtherAreas`                         | `otherAreasDetail` (texto)             |
| `alinhamento_estrategico` | `justification` (texto)                       | `requestType`                          |
| `complexidade_estimada`   | `preliminaryComplexity` (rascunho da Triagem) | `processSteps` / `systemsUsed` (texto) |

Na entrega B2 (issue #323) os **Sinais de texto** são avaliados por listas
fechadas de palavras e contagem de itens:

- `mainRisks` e `clientImpact` (risco e cliente): texto vazio → Nota 3 com
  `isDefault: true`; texto não vazio parte da Nota 3 e sobe 1 ponto por grupo
  distinto da lista fechada, limitado a 5, com `isDefault: false`.
- `justification` (estratégico): mesma regra de grupos de palavras.
- `preliminaryComplexity` (rascunho da Triagem, enviado no corpo da
  requisição): usada quando presente; ausente ou vazia → Nota 3 com
  `isDefault: true`. Quando presente, segue a regra de grupos de complexidade.
- `otherAreasDetail`, `processSteps` e `systemsUsed`: contam áreas, etapas e
  sistemas distintos separados por vírgula, ponto, nova linha ou bullet. Vazio
  → Nota 3 padrão; 1 item → 4; 2 ou mais → 5.

## Fórmula da Nota de critério v1

Com os dois Sinais disponíveis:

```text
nota = clamp(round((10 × sinalPrincipal + 5 × sinalSecundário) / 15), 1, 5)
```

- Se apenas um Sinal tiver evidência, vale a Nota desse Sinal (os pesos não
  diluem a evidência restante).
- Se nenhum Sinal tiver evidência, a Nota é 3 e o Critério recebe
  `isDefault: true`.
- Sinal ausente ou inválido vira Nota 3 daquele Sinal, com `isDefault: true`.
- Toda Nota é arredondada e limitada ao intervalo 1–5.

`notes` devolve o mapa `criterion_id → nota`. `criteria[]` preserva a ordem de
`display_order`, com `id`, `name`, `weight`, `note`, `isDefault` e
`sources[]` (`field`, `weight`, `score`, `isDefault`). `sources[]` nunca expõe
o texto bruto da Solicitação nem PII.

## Conversões dos Sinais estruturados

| Sinal                                        | Conversão                                                                                                         |
| -------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `operationalImpact` / `perceivedCriticality` | Baixo/Baixa = 1; Médio/Média = 2; Alto/Alta = 4; Crítico/Crítica = 5; ausente/inválido = 3 (padrão).              |
| `hasManualControls`                          | `false` (sem controles manuais) = 5; `true` = 2; ausente = 3 (padrão).                                            |
| `desiredDeadline`                            | Vencido ou ≤7 dias = 5; ≤30 = 4; ≤90 = 3; ≤180 = 2; >180 = 1; ausente/inválida = 3 (padrão). Data corrente em SP. |
| `executionFrequency`                         | Diária = 5; Semanal = 4; Por Demanda = 3; Mensal = 2; desconhecida/ausente = 3 (padrão).                          |
| `approximateVolume`                          | ≤10 = 1; ≤100 = 2; ≤500 = 3; ≤1.000 = 4; >1.000 = 5; sem número = 3 (padrão).                                     |
| `peopleInvolved`                             | 1 = 1; 2–5 = 2; 6–10 = 3; 11–20 = 4; >20 = 5; ausente/inválido = 3 (padrão).                                      |
| `estimatedMonthlyEffort`                     | <10h = 1; 10–40h = 2; 41–80h = 3; 81–160h = 4; >160h = 5; ausente/inválido = 3 (padrão).                          |
| `averageDuration`                            | ≤15min = 1; ≤60 = 2; ≤240 = 3; ≤480 = 4; >480 = 5; não parseável = 3 (padrão).                                    |
| `dependsOnOtherAreas`                        | `true` (depende) = 5; `false` = 1; ausente = 3 (padrão).                                                          |
| `requestType`                                | Melhoria = 4; Automação = 3; Manutenção = 2; desconhecido/ausente = 3 (padrão).                                   |

## Conversões dos Sinais de texto

Os Sinais de texto usam listas fechadas de grupos de palavras (acentos e caixa
são ignorados). Texto vazio → Nota 3 com `isDefault: true`; texto não vazio
parte da Nota 3 e sobe 1 ponto por grupo distinto, limitado a 5, com
`isDefault: false`.

| Sinal                   | Lista fechada de grupos (exemplos)                                           | Regra                                         |
| ----------------------- | ---------------------------------------------------------------------------- | --------------------------------------------- |
| `mainRisks`             | operacional, compliance/regulatório, segurança, financeiro, jurídico         | 0 grupos → 3; 1 → 4; 2+ → 5 (texto não vazio) |
| `clientImpact`          | cliente interno, cliente externo, reputação, receita, SLA/atendimento        | idêntica à acima                              |
| `justification`         | inovação, transformação digital, competitividade, expansão, redução de custo | idêntica à acima                              |
| `preliminaryComplexity` | baixa, média, alta/crítica                                                   | idêntica à acima (vem do corpo `triageDraft`) |
| `otherAreasDetail`      | áreas listadas (separadas por vírgula/ponto/nova linha)                      | vazio → 3 padrão; 1 item → 4; 2+ → 5          |
| `processSteps`          | etapas do processo                                                           | idêntica à acima                              |
| `systemsUsed`           | sistemas listados                                                            | idêntica à acima                              |

**Decisões de v1 registradas nesta entrega:**

- `mainRisks` / `clientImpact` / `justification`: apenas grupos reconhecidos contam; texto sem grupo reconhecido fica na Nota 3 com `isDefault: false` (há evidência de texto, sem grupo classificado).
- `preliminaryComplexity`: vem do rascunho da Triagem no corpo da requisição (`triageDraft.preliminaryComplexity`, limite de 4.000 caracteres), não da coluna do banco.
- `otherAreasDetail` / `processSteps` / `systemsUsed`: contagem de itens distintos, não correspondência de palavras.

- `dependsOnOtherAreas`: a spec #321 não define valores para este sinal; `true=5; false=1` é a decisão v1 (depender de outras áreas amplia o impacto; não depender reduz), registrada aqui para rastreabilidade.
- `executionFrequency`: além dos valores da lista fechada da spec #321 (`Diária`, `Semanal`, `Por Demanda`, `Mensal`), o conversor aceita variações sem acento e formas adverbiais (`diario`, `diariamente`, `semanalmente`, `sob demanda`, `mensalmente`) porque os dados reais da base usam essas formas. Valores fora da lista seguem a regra de default (Nota 3, `isDefault: true`).
- `averageDuration`: aceita durações compostas (`"1h30min"` → 90 min → Nota 3) somando todos os pares número+unidade encontrados no texto.

O rascunho aceito no corpo (`triageDraft.preliminaryComplexity`) influencia a
Nota de `complexidade_estimada` (peso 10) desde o B2 (issue #323); ausente ou
vazio, o Critério fica com Nota 3 padrão e `isDefault: true`.

## Justificativa fixa

A sugestão devolve uma justificativa fixa de 637 caracteres, gerada da mesma
tabela de regras e somente leitura:

```text
impacto_operacional = operationalImpact (10) + perceivedCriticality (5); risco_operacional = hasManualControls (10) + mainRisks (5); urgencia = desiredDeadline (10) + executionFrequency (5); volumetria = approximateVolume (10) + peopleInvolved (5); esforco_manual = estimatedMonthlyEffort (10) + averageDuration (5); impacto_cliente = clientImpact (10) + operationalImpact (5); prazo_regulatorio = desiredDeadline (10) + mainRisks (5); areas_impactadas = dependsOnOtherAreas (10) + otherAreasDetail (5); alinhamento_estrategico = justification (10) + requestType (5); complexidade_estimada = preliminaryComplexity (10) + processSteps (5)
```

Ao aceitar a sugestão, esse texto pré-preenche a justificativa da Calculadora.
O limite de 1.000 caracteres do `PUT` é entregue no B3 (issue #324), junto com
o registro da justificativa no `note` de `prioritization.evaluate`.

## Evolução das regras

`rules-v1` é um ponto de partida explicável. Alterar campos, pesos, listas ou
faixas exige uma nova versão (`rules-v2`), novos testes e atualização deste
documento — nunca uma segunda fonte de verdade no handler ou no frontend.
