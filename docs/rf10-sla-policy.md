# RF10 — Criar Política de SLA parametrizável

Índice e plano de implementação da RF10. O planejamento foi entregue na
[#278](https://github.com/NEO-Kaizen/backend/issues/278). A fundação (schema,
RBAC, auditoria, migration de dados de fábrica e `GET /sla-policy`) foi entregue na
[#293](https://github.com/NEO-Kaizen/backend/issues/293), a gestão de versões na
[#294](https://github.com/NEO-Kaizen/backend/issues/294) e a configuração de
calendário, feriados e gatilhos na
[#295](https://github.com/NEO-Kaizen/backend/issues/295).

## Requisito

| Campo              | Valor                                                                                                                                                                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Identificador      | RF10                                                                                                                                                                                                                                                                        |
| Nome               | Criar Política de SLA parametrizável                                                                                                                                                                                                                                        |
| Sprint             | Sprint 2                                                                                                                                                                                                                                                                    |
| Descrição          | Os administradores devem configurar e gerenciar políticas de SLA, definindo prazos de atendimento, calendário de dias úteis, critérios de priorização manual e alertas de consumo do prazo, permitindo adequar o controle de atendimento às regras operacionais do negócio. |
| Critério de aceite | Administrador consegue criar e editar políticas de SLA.                                                                                                                                                                                                                     |

Fonte: [planilha de requisitos do MAAT](https://docs.google.com/spreadsheets/d/1ZILTbOGyNFHWMsg5YRztKshh8i3-evjW9STRYfnouKw/edit?gid=2120042472#gid=2120042472), que substitui o antigo `docs/produto/requests.md` (obsoleto).

## Fontes e não fontes

- **Regras de negócio e comportamento esperado:** Política de SLA v2.2 (anexa,
  "em revisão — proposta para validação"), adotada como base neste plano.
- **Formato e convenções do backend:** `CODING_STANDARDS.md`, `AGENTS.md`,
  `src/docs/` e `docs/rbac.md`.
- **Não usadas:** `docs/produto/requests.md` (obsoleto), a issue #254 (apagada),
  a branch `docs/254-sla-policy-specification` e seu conteúdo
  (RN-SLA-01…18, ADRs 0010–0013, `docs/database/sla-persistence.md` antigo).
- Nenhuma alteração foi feita no repositório de Produto.

## Convergência v1.0 → v2.2

A versão 1.0 de `politicas-sla.md` (mergeada em 04/12/2026) já trazia a matriz
de metas (4h de primeira ação; triagem 8/16/24/40h; mapeamento 24/40/56/80h;
homologação 8/16/24/40h; desenvolvimento manual) e os limiares 70/90/100. A v2.2
simplifica a redação e formaliza pontos antes indefinidos. Este plano adota v2.2.

Pontos que a v2.2 acrescenta ou torna explícitos e que devem ser observados na
implementação:

- Grade normativa dos 17 Status com `stageKey`, destino de distribuição e modo;
  Status core imutáveis e customizáveis nunca terminais.
- Etapas opcionalmente habilitadas por versão (`slaEnabled`, por etapa, não por
  contexto) e distinção entre etapa disponível e etapa medida.
- Override manual de meta (§5.5): precedência sobre a matriz, sem alterar etapa
  ou modo do Status, com registro de valor anterior, novo, autor e justificativa.
- Prioridade alterada recalcula o ciclo ativo retroativamente, sem reiniciar o
  relógio; em desenvolvimento o prazo manual não muda.
- Resultado de negócio fica no resultado da etapa, não no nome do Status;
  espera, pausa e decisão são conceitos distintos, com `slaState` derivado.
- Regras de saída de espera, reabertura, pulo de fluxo e bypass administrativo.

O anexo v2.2 está marcado como "em revisão". Antes da implementação do motor,
validar com Produto as pendências listadas ao fim deste documento. A regra de
grandfathering foi fechada na ADR 0017 (congelamento na versão de criação); as
demais pendências continuam em validação.

## Decisões fechadas no planejamento

| #   | Decisão                                                                                                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Entrega somente no backend; sem código e sem alterações no repositório de Produto.                                                                                                                                                                       |
| 2   | RF10 cobre configuração/gestão da política; motor de SLA fica fora.                                                                                                                                                                                      |
| 3   | Política global única e versionada; versões imutáveis, ativação explícita, vigência e data de corte; solicitações grandfathered; reabertura na versão vigente.                                                                                           |
| 4   | Vocabulário canônico em `GLOSSARY.md`: `Etapa de SLA`, `Política de SLA`, `Ciclo de SLA`, `Consumo`, `Calendário oficial`, `Pausa de SLA`, `Espera`, `Previsão de conclusão`, `Gatilho de consumo`; "Trecho" e "Alerta de SLA" viram sinônimos a evitar. |
| 5   | Matriz por etapa/prioridade com os dois contextos de `assignment`; `slaEnabled` por etapa; calendário e feriados na versão, com datas concretas e sem recorrência; desenvolvimento 40/4/160h.                                                            |
| 6   | Gatilhos 70/90/100 configuráveis por etapa, um disparo por ciclo, Notificação interna, sem escalonamento.                                                                                                                                                |
| 7   | Priorização manual é regra de fronteira (autor + justificativa), sem endpoint novo e fora do payload versionado.                                                                                                                                         |
| 8   | Chaves RBAC `sla_policy:read` e `sla_policy:manage`; demais `sla:*` pendentes de fatias futuras.                                                                                                                                                         |
| 9   | Contrato com cinco rotas, sem `PATCH` em versão; as cinco estão implementadas em `src/docs/`.                                                                                                                                                            |
| 10  | ADRs 0014–0017 registram versionamento, calendário, gatilhos e grandfathering.                                                                                                                                                                           |

## Artefatos deste plano

| Artefato                                                                                                               | Conteúdo                                               |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [`rules/sla.md`](rules/sla.md)                                                                                         | Regras de negócio RN-SLA-01…25 e fronteiras do escopo  |
| [`database/sla-persistence.md`](database/sla-persistence.md)                                                           | Persistência implementada: schema, factory e auditoria |
| [`contracts/rf10-sla-policy.md`](contracts/rf10-sla-policy.md)                                                         | Contrato HTTP das cinco rotas; demais propostas        |
| [`adr/0014-versao-imutavel-da-politica-de-sla.md`](adr/0014-versao-imutavel-da-politica-de-sla.md)                     | Versão imutável, ativação e grandfathering             |
| [`adr/0015-calendario-e-feriados-versionados.md`](adr/0015-calendario-e-feriados-versionados.md)                       | Calendário e feriados na versão, datas concretas       |
| [`adr/0016-gatilhos-de-consumo-como-notificacoes.md`](adr/0016-gatilhos-de-consumo-como-notificacoes.md)               | Gatilhos como Notificação interna                      |
| [`adr/0017-estado-da-versao-de-fabrica-e-grandfathering.md`](adr/0017-estado-da-versao-de-fabrica-e-grandfathering.md) | Versão de fábrica ativa e congelamento na criação      |
| `GLOSSARY.md`                                                                                                          | Termos canônicos do domínio de SLA                     |
| [`rules/README.md`](rules/README.md)                                                                                   | Índice das regras atualizado                           |

## Plano de implementação futura

1. **Fundação** (#293, concluído): migrations de schema, extensão do CHECK de
   `entity_type` de `audit_history`, catálogo de auditoria, chaves RBAC no
   catálogo, seeds de perfis e versão de fábrica.
2. **Leitura e escrita da política** (#293/#294/#295, concluído): módulo
   `src/modules/sla/` nos padrões
   `<módulo>.{router,controller,service,repository,schema,validation}.ts`, DTOs
   em `src/modules/DTOs/sla/`, lock advisory para serializar escrita, `recordAudit`
   no mesmo commit e invalidação de cache após o commit. Calendário, feriados e
   gatilhos são blocos da versão, auditados por bloco contra a versão vigente.
3. **Contrato** (#293/#294/#295, concluído para as cinco rotas): migração para
   `src/docs/paths/` e `src/docs/schemas/`, geração de `docs/openapi.json` com
   `npm run docs:openapi` e checagem com `npm run docs:openapi:check` no mesmo PR.
4. **Integração com o motor** (outra história): vincular solicitação à versão,
   implementar relógio injetável, ciclos, pausa, espera, cálculo em horas úteis e
   disparo de Notificações; atualizar `overdue`, `sla` e `slaAlertWindowMs` do
   dashboard, que hoje são `null`.
5. **Acompanhamento**: RF01/RF03/RF13/RF14/RF15/RF20/RF22/RF29 passam a consumir
   as mesmas regras; nenhuma tela ou exportação pode divergir da fila.

## Estratégia de testes

- **Unit**: validações de matriz, limites de desenvolvimento, limiares e regras
  de versão; cálculo de horas úteis com relógio injetável quando o motor existir.
- **`db`**: persistência de versões, unicidade da versão ativa, ativação,
  auditoria append-only e seeds idempotentes.
- **Integração**: RBAC (`sla_policy:read`/`manage`), contrato e códigos de erro.
- **Gate**: `npm run check` e `npm test` não são alterados nesta etapa de
  planejamento e devem continuar passando.

## Critérios de aceite

- Administrador consegue criar e editar políticas de SLA (critério da planilha),
  entendido como: criar versão e ativar versão — edição direta é substituída por
  nova versão (RN-SLA-05).
- Política vigente é legível por quem tem `sla_policy:read`; escrita exige
  `sla_policy:manage`.
- Toda alteração gera versão nova, auditada, com justificativa.
- Matriz, calendário, feriados, parâmetros de desenvolvimento e gatilhos seguem
  os defaults e validações das regras.
- Solicitações existentes não são recalculadas por mudança de versão.

## Pendências para validação com Produto

1. Aprovação da v2.2 (documento está "em revisão") e confirmação da v1.0 como
   histórico.
2. Lista, origem e responsável pela manutenção dos feriados.
3. Fórmula da previsão de conclusão e tratamento sem prazo de desenvolvimento.
4. Definição fechada de "primeira ação interna substantiva".
5. Defaults/mín/máx de desenvolvimento definitivos (aqui 40/4/160).
6. Limite operacional de "sem próximo passo" e aging de espera.
7. Visibilidade de Gestor/Visualizador sobre SLA, espera e decisão.
8. Regra para solicitações em andamento: decidida na ADR 0017 (congelamento na versão de criação); revisar se a v2.2 optar por próximo evento de etapa ou data de corte.
9. Exibição de "pausado — vencido" e "sem SLA ativo".
10. Canal de notificação além da plataforma.

## Rastreabilidade

| Requisito | Relação com a política                                                |
| --------- | --------------------------------------------------------------------- |
| RF01/RF03 | Distinção entre prazo desejado vencido, SLA vencido, espera e decisão |
| RF04/RF05 | Triagem e prioridade existente, sem calculadora paralela              |
| RF06/RF07 | Distribuição e mapeamento; previsão separada da data da reunião       |
| RF09      | Previsão de conclusão visível ao solicitante                          |
| RF10      | Política parametrizável, versionada e auditada                        |
| RF12      | Eventos de auditoria da configuração                                  |
| RF13      | Tempo por Status continua separado do SLA                             |
| RF14      | Pausa e retomada dependem do motor (fora desta entrega)               |
