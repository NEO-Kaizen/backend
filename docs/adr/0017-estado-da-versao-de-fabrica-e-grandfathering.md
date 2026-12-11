# Estado da versão de fábrica e grandfathering da Política de SLA

**Status:** aceito (regra provisória; pendente de confirmação de Produto) — 06/12/2026

A fundação da RF10 (issue #293) precisava fechar duas pendências que a
especificação #284 deixou registradas: o estado da versão criada pela migration
de dados de fábrica e a regra de grandfathering para solicitações em andamento. As decisões
abaixo não mudam o repositório de Produto e não antecipam o motor de SLA.

## Contexto

- A [política de SLA v2.2](https://github.com/NEO-Kaizen/backend/issues/284)
  está marcada como "em revisão"; a pendência 8 (§9) trata exatamente da data de
  corte e da regra para solicitações em andamento.
- O ADR 0014 fixou versão imutável com ativação explícita, vigência e data de
  corte. O ADR 0015 fixou calendário e feriados versionados. O ADR 0016 fixou os
  gatilhos como configuração de consumo.
- A fatia #293 entrega apenas a fundação e a leitura da versão vigente. Não há
  motor, ciclo, vínculo persistente entre solicitação e versão nem rota de
  ativação — esta última pertence à #294.

## Decisão

### 1. A versão de fábrica nasce ativa

A migration de dados `20261205120200_seed_default_sla_policy.js` cria a
**versão 1 em estado `active`**, com:

- `created_by` e `activated_by` iguais ao sentinela `seed`;
- `activated_at` e `cutover_at` no instante da execução;
- `effective_from` como a data corrente em `America/Sao_Paulo`.

A migration é auto-contida, como toda migration: os defaults são o snapshot de
fábrica daquele ponto do tempo e não importam `src/` (o artefato de produção não
inclui `src/`). Como `sla_targets.priority_id` referencia `priorities` e o seed
de prioridades roda depois das migrations, a migration garante as quatro
prioridades canônicas com `onConflict(...).ignore()` antes de inserir as metas.

A ativação da versão de fábrica é um **bootstrap de sistema**, não uma ativação
administrativa: ela existe para que a política default esteja disponível sem
depender de uma rota que só será entregue na #294. O bootstrap é auditado com
dois eventos de sistema, `sla_policy.create` e `sla_policy.activate`, autor nulo
e origem `system`. O `down` remove a versão e esses dois eventos com o bypass
controlado do trigger append-only. A partir da segunda versão, toda ativação
continua sendo um ato explícito e auditado (ADR 0014).

Consequência para o contrato: `GET /sla-policy` responde `200` depois da
migration. O `404` com `sla_policy_no_active_version` permanece reservado ao
estado excepcional em que não existe versão ativa — antes da migration em um
ambiente novo, após remoção controlada dos dados ou durante uma futura janela
sem versão vigente. O endpoint não cria uma versão implícita para evitar o
`404`.

### 2. O grandfathering congela a versão na criação

Decisão provisória: **opção A — congelamento na criação**. A solicitação usa a
versão vigente no momento da criação para todo o seu ciclo de vida; a reabertura
usa a versão vigente no momento da reabertura. A `cutover_at` separa solicitações
criadas antes e depois da ativação, mas **não troca a versão** de quem já está
aberta.

Consequências operacionais:

- Congela a **versão inteira** no escopo da solicitação: metas, calendário,
  `slaEnabled`, limiares e parâmetros de desenvolvimento. Não há troca de meta,
  calendário ou limiar no meio do ciclo.
- Solicitações criadas antes da primeira versão ativa ficam **sem SLA** até uma
  reabertura; não há backfill retroativo para a versão de fábrica.
- A reabertura cria um novo ciclo com a versão vigente naquele momento; o
  histórico e o consumo do ciclo anterior permanecem sob a versão antiga.
- Solicitações sem prioridade/score permanecem **sem classificação de SLA** até
  serem priorizadas. A mudança de prioridade segue a regra do motor (recalcula o
  ciclo ativo sem reiniciar o relógio) e usa a versão congelada.
- O vínculo persistente entre solicitação e versão continua fora desta fatia:
  a #293 registra a regra, mas não adiciona coluna em `requests` nem vínculo por
  ciclo. O motor deverá persistir ou derivar esse vínculo.

**Data da decisão:** 06/12/2026. Esta é uma recomendação provisória: a #284
mantém como pendência de Produto a regra exata para solicitações em andamento
(política v2.2 §9, pendência 8), e esta fatia não implementa motor nem vínculo
por solicitação. Se Produto aprovar, na revisão da v2.2, a opção B (próximo
evento de etapa) ou C (data de corte), esta ADR é substituída e a
RN-SLA-06/ADR 0014 precisam ser revisados; até lá, não há troca de versão para
solicitações em andamento.

## Alternativas consideradas

- **Versão de fábrica em rascunho:** preservaria a leitura literal da RN-SLA-06
  ("ativação explícita"), mas deixaria `GET /sla-policy` em `404` até a #294, sem
  rota de ativação nesta entrega. A política de fábrica ficaria inutilizável.
- **Adotar próximo evento de etapa (B) ou data de corte (C):** faria a nova
  versão alcançar solicitações em andamento. B muda a próxima etapa e preserva a
  corrente; C muda no `cutover_at`, inclusive no meio do ciclo. Ficam rejeitadas
  por enquanto em favor da previsibilidade da opção A; se Produto as escolher na
  v2.2, exigem ADR substituta e revisão da RN-SLA-06/ADR 0014.
- **Criar a versão sob demanda no primeiro GET:** transformaria uma leitura em
  escrita, com corrida entre instâncias e sem autor explícito.

## Consequências

- A migration roda automaticamente no `migrate:latest`; não há passo manual de
  seed. Ela é idempotente e não reativa uma versão que já foi substituída.
- A #294 deve invalidar o cache `sla:active-policy` após o commit de criação e
  ativação; até lá, a leitura é cacheada por `CACHE_TTL_SLA_MS`.
- A regra A é a recomendação corrente para o motor a partir de 06/12/2026,
  enquanto Produto não decidir a pendência 8 da v2.2. Se Produto aprovar B ou C,
  a mudança exige ADR substituta e revisão da RN-SLA-06/ADR 0014, sem backfill
  silencioso.
- Solicitações criadas antes da primeira versão ativa entram como "sem SLA" até
  a reabertura; não há backfill retroativo para a versão de fábrica.
