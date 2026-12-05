# Estado da versão de fábrica e grandfathering da Política de SLA

**Status:** aceito — 05/12/2026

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

### 2. O grandfathering exato permanece com Produto

Esta fatia **não define** a regra operacional exata para solicitações em
andamento — próximo evento de etapa ou data de corte. A decisão permanece com
**Produto**, citando a política v2.2 §9 e a pendência 8.

A RN-SLA-06 já registra o princípio aceito: solicitações em andamento mantêm a
versão vigente na criação e a reabertura usa a versão vigente no momento da
reabertura. O que permanece com Produto é a regra operacional exata — qual evento
marca a transição e como o motor associa a solicitação à versão —, não o
princípio de versionamento.

O registro formal é:

- **Responsável:** Produto — Product Owner da RF10; a Squad 5 é a contraparte
  técnica.
- **Prazo:** antes do início da implementação do motor de SLA, que depende desta
  definição para classificar solicitações já abertas. A data calendário será
  fixada na aprovação da revisão da política v2.2; até lá, o marco de bloqueio é
  a abertura da fatia do motor.
- **O que fica garantido nesta fatia:** a ativação registra `effective_from` e
  `cutover_at`; o backend não altera `requests` e não reaplica a política
  retroativamente. Não há coluna de versão em `requests` nem vínculo persistente
  por solicitação — isso pertence à fatia do motor.

## Alternativas consideradas

- **Versão de fábrica em rascunho:** preservaria a leitura literal da RN-SLA-06
  ("ativação explícita"), mas deixaria `GET /sla-policy` em `404` até a #294, sem
  rota de ativação nesta entrega. A política de fábrica ficaria inutilizável.
- **Definir agora a regra de próximo evento de etapa:** exigiria semântica de
  ciclo e de transição de etapa que ainda não existe. Seria uma regra inventada,
  não implementável nem testável nesta fatia.
- **Criar a versão sob demanda no primeiro GET:** transformaria uma leitura em
  escrita, com corrida entre instâncias e sem autor explícito.

## Consequências

- A migration roda automaticamente no `migrate:latest`; não há passo manual de
  seed. Ela é idempotente e não reativa uma versão que já foi substituída.
- A #294 deve invalidar o cache `sla:active-policy` após o commit de criação e
  ativação; até lá, a leitura é cacheada por `CACHE_TTL_SLA_MS`.
- A pendência de Produto fica rastreável nesta ADR e na issue #293. Quando o
  motor for implementado, a regra escolhida deve virar ADR complementar ou
  atualização da especificação, sem backfill silencioso.
