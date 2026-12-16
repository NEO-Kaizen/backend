# Versão imutável da política de SLA

**Status:** aceito — 05/12/2026

A RF10 exige uma política parametrizável cujas metas possam mudar sem reclassificar
solicitações já iniciadas. Decidimos manter **uma política global**, materializada
em versões imutáveis, ativadas explicitamente, com vigência e data de corte. As
solicitações conservam a versão vigente na criação; reabertura usa a vigente.

## Contexto

- A política de produto v2.2 define que novas versões valem para solicitações
  criadas depois e que não se faz backfill retroativo artificial.
- O backend já resolve configuração administrativa por escrita atômica com
  auditoria antes/depois em `portalConfig`, mas não tem versionamento de regra de
  negócio materializado.
- Uma proposta anterior no repositório previa múltiplas políticas com uma
  padrão; ela foi descartada por gerar ambiguidade sobre qual política mede uma
  solicitação.
- A RF10 desta etapa é de planejamento: o motor de SLA ainda não existe, então a
  versão precisa ser identificável de forma independente dele.

## Decisão

- Existe uma única _Política de SLA_. Cada alteração de meta, habilitação de
  etapa, calendário ou gatilho cria uma nova _Versão da política_.
- Versão é imutável. Correção gera outra versão; "restaurar padrões" é a criação
  de versão a partir dos defaults, com justificativa e auditoria.
- Ativação é um ato explícito, separado da criação, e registra autor, momento,
  vigência e data de corte para o grandfathering.
- A versão ativada passa a valer para solicitações criadas depois da vigência.
  Solicitações em andamento não são recalculadas; reabertura adota a versão
  vigente na reabertura.
- Alteração de calendário com vigência futura preserva consumo acumulado e não
  reinicia ciclos.

## Alternativas consideradas

- **Edição in-place com auditoria**: mais simples e suficiente para configurações
  do portal, mas não permite reconstruir qual meta mediu uma solicitação antiga
  sem depender de diffs de auditoria.
- **Múltiplas políticas com uma padrão**: permitiria segmentação, mas cria duas
  decisões sobrepostas (qual política escolher e quando trocar) sem requisito de
  negócio que as justifique no MVP.
- **Política fixa no código**: reduz parametrização, mas contraria a RF10 e
  exigiria deploy para ajustar prazos operacionais.

## Consequências

- Leitura da política vigente é uma consulta frequente; a implementação deverá
  cachear ou resolver a versão no início de cada medição.
- Toda alteração passa a ter dois passos (criar e ativar), e a ativação precisa
  de guarda de unicidade para evitar duas versões vigentes.
- O histórico de versões cresce; ele é a fonte para auditoria e para o motor
  quando este existir.
- A data de corte precisa ser registrada na ativação para que a futura
  implementação do motor não classifique retroativamente solicitações antigas.

## Adendo — reativação de versão substituída, 13/12/2026

- A imutabilidade decidida acima é do **conteúdo** da versão (metas,
  habilitação, calendário, feriados, parâmetros e gatilhos nunca mudam).
  O ponteiro de vigência, porém, pode retornar a uma versão `superseded`
  (**reativação**): a versão anterior vigente passa a `superseded` e a
  reativada registra novo autor, momento, vigência e data de corte. Os
  campos `activated_*`/`effective_from`/`cutover_at` da linha refletem a
  ativação mais recente; o histórico completo de ativações permanece nos
  eventos `sla_policy.activate` da auditoria append-only.
- A alternativa considerada foi "restaurar como nova versão" (clonar os
  valores da antiga num número seguinte, preservando a máquina de estados
  atual). Foi preterida: o comportamento esperado na gestão de versões é
  tornar aquela versão vigente de novo, e o grandfathering já protege quem
  foi criado sob as versões intermediárias (RN-SLA-06).
- A ativação aceita justificativa opcional própria, registrada como motivo
  do ato na auditoria; sem ela, vale a justificativa da criação da versão.
