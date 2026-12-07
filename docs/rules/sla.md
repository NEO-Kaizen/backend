# Política de SLA

Esta regra descreve **o que a política de SLA decide**, no escopo da RF10. O
formato do fio da leitura vigente está em `src/docs/paths/slaPolicy.ts` e no
contrato materializado em `docs/openapi.json`; as demais rotas seguem no
[contrato proposto](../contracts/rf10-sla-policy.md) até as fatias #294/#295.

**Status (06/12/2026):** a fundação da #293 entrega o schema, a migration de
dados de fábrica e `GET /sla-policy`; a #294 entrega criação, listagem, detalhe e
ativação de versões. A configuração de calendário, feriados e gatilhos (#295)
ainda está pendente.

A RF10 configura e gestiona a política. O **motor** de SLA — abertura e
encerramento de ciclos, relógio, pausa, espera, decisão, cálculo de horas úteis e
disparo de notificações em tempo real — fica fora desta regra e de outra entrega.
Quando uma regra abaixo depende do motor, isso está dito explicitamente.

## Escopo e fronteiras

**RN-SLA-01**: _SLA_, _Prazo desejado_, _Previsão de conclusão_, idade da
solicitação e tempo por _Status_ são métricas distintas. Nenhuma substitui outra.
`desired_deadline` não é prazo de SLA e `scheduledFor` não é meta nem previsão.

**RN-SLA-02**: a RF10 cobre apenas a configuração e a gestão da política:
matriz de metas, habilitação de etapa, calendário e feriados, parâmetros de
desenvolvimento, gatilhos de consumo, versionamento, ativação, permissões e
auditoria.

**RN-SLA-03**: a configuração é global. Não há política por categoria, unidade
organizacional ou solicitação. Sobrestar a meta de uma solicitação específica
fica fora desta entrega.

## Versão da política

**RN-SLA-04**: existe uma única _Política de SLA_, com uma _Versão da política_
vigente por vez. A versão semeada de fábrica usa os valores de RN-SLA-11,
RN-SLA-13, RN-SLA-16 e RN-SLA-19.

**RN-SLA-05**: versão é imutável. Toda alteração de meta, habilitação de etapa,
calendário, feriados, parâmetros de desenvolvimento ou gatilhos cria uma nova
versão; corrigir uma versão existente é criar outra versão, nunca editar a
anterior.

**RN-SLA-06**: uma versão só passa a valer quando ativada explicitamente.
A ativação registra autor, momento e vigência, além da data de corte usada pelo
motor para não classificar retroativamente solicitações anteriores. Solicitações
em andamento **congelam a versão vigente na criação** para todo o seu ciclo de
vida; a data de corte separa solicitações criadas antes e depois e não troca a
versão de quem já está aberta. Reabertura usa a versão vigente no momento da
reabertura.

**RN-SLA-07**: alteração de calendário com vigência futura não apaga consumo já
acumulado, não reinicia ciclos e não altera metas das versões anteriores.

**RN-SLA-08**: "restaurar padrões" é a criação de uma versão com os valores de
fábrica da RN-SLA-04, com justificativa e auditoria. Não é uma edição in-place.

**RN-SLA-09**: toda escrita de versão, ativação, calendário, feriado ou gatilho
registra na _Auditoria_ autor, momento, justificativa e valores anterior e novo,
na mesma transação da alteração.

## Etapas e metas

**RN-SLA-10**: o catálogo de _Etapas de SLA_ é fixo:
`assignment`, `triage`, `mapping`, `development` e `homologation`. Etapa não é
_Status_: múltiplos Status podem medir a mesma etapa. `assignment` tem dois
contextos, distinguidos pelo destino da distribuição: triagem (`nextStageId=2`)
e mapeamento (`nextStageId=3`). Criar etapas arbitrárias fica fora do MVP.

**RN-SLA-11**: a matriz define a meta em horas úteis por etapa, contexto e
_Prioridade_. Valores de fábrica:

| Etapa          | Contexto     | Crítica |   Alta |  Média |  Baixa |
| -------------- | ------------ | ------: | -----: | -----: | -----: |
| `assignment`   | → triagem    |      4h |     4h |     4h |     4h |
| `assignment`   | → mapeamento |      4h |     4h |     4h |     4h |
| `triage`       | —            |      8h |    16h |    24h |    40h |
| `mapping`      | —            |     24h |    40h |    56h |    80h |
| `development`  | —            |  Manual | Manual | Manual | Manual |
| `homologation` | —            |      8h |    16h |    24h |    40h |

**RN-SLA-12**: a _Prioridade_ vem do mecanismo existente de 10 _Critérios_,
score normalizado 10–50 e faixas cadastradas. A política não cria calculadora
paralela nem redefine faixas. A matriz exige valores para as quatro prioridades;
solicitações sem score ficam sem classificação de SLA, conforme regra do motor.

**RN-SLA-13**: `development` usa prazo manual por solicitação, com default 40h,
mínimo 4h e máximo 160h na versão da política. A entrada da etapa exige prazo
válido; o responsável atual confirma ou ajusta o default dentro dos limites e o
Administrador pode alterá-lo. A política registra os limites e o autor das
alterações; override manual de meta por solicitação fica fora desta entrega.

**RN-SLA-14**: `slaEnabled` é por etapa, não por contexto, e pertence à versão da
política. Etapa com SLA desabilitado continua no fluxo, mas sem ciclo, meta,
gatilho ou conformidade; o tempo por _Status_ continua existindo. Etapa
desabilitada no catálogo ou fora do caminho da solicitação é `não aplicável`,
fora do denominador de conformidade — classificação feita pelo motor.

**RN-SLA-15**: a versão só é válida se todos os valores forem positivos e
dentro dos limites, `default <= max`, `min <= default`, a matriz contiver as
quatro prioridades e nenhuma etapa com `slaEnabled=false` tiver meta ativa.
Etapa com SLA desabilitado deve omitir suas linhas de meta; etapa habilitada
exige a matriz completa nos dois contextos de `assignment`. Toda criação exige
justificativa.

## Calendário e feriados

**RN-SLA-16**: o _Calendário oficial_ usa o fuso `America/Sao_Paulo`, de segunda
a sexta, das 09h às 12h e das 13h às 18h. O intervalo das 12h às 13h não conta.
Fora do expediente, fins de semana e feriados não consomem. Na #294 o `POST`
persiste a grade informada no payload (desde que íntegra e sem intervalos
duplicados); a gestão dedicada e a validação da grade de fábrica pertencem à #295.

**RN-SLA-17**: feriados nacionais, estaduais e municipais são cadastrados
manualmente como datas concretas, com escopo e descrição. Não há recorrência
automática: um feriado anual precisa ser cadastrado para cada data. Ponto
facultativo conta como dia útil, salvo se cadastrado como feriado.

**RN-SLA-18**: calendário e feriados pertencem à versão da política. Somente
`sla_policy:manage` os consulta e altera. Toda alteração registra autor, momento,
valores anteriores e novo e vigência; a vigência futura segue RN-SLA-07.

## Gatilhos de consumo

**RN-SLA-19**: os limiares padrão são 70%, 90% e 100% do _Consumo_, configuráveis
por etapa na versão da política, com valores inteiros de 1 a 100. Cada etapa
registra seus limiares; o padrão de fábrica é o da RN-SLA-04.

**RN-SLA-20**: um _Gatilho de consumo_ origina uma _Notificação_ interna ao
responsável pelo ciclo, nunca ao solicitante. Sem responsável, a Notificação vai
aos Administradores. Há no máximo um disparo por limiar por _Ciclo de SLA_. Não
há escalonamento automático; escalonamento manual fica fora desta entrega.

**RN-SLA-21**: em _Pausa de SLA_, os limiares são avaliados na retomada. Em
_espera_ ou decisão não há 70/90/100. Um recálculo retroativo que cruze um
limiar emite a Notificação uma única vez. A avaliação em si é do motor.

**RN-SLA-22**: Administradores veem SLA, espera e decisão de todas as
solicitações; Analistas veem apenas as sob sua responsabilidade. O solicitante
vê somente a _Previsão de conclusão_, sem percentual, meta, _Prioridade_, espera
ou situação interna.

## Priorização manual

**RN-SLA-23**: o ajuste manual da _Prioridade_ de uma solicitação exige autor e
justificativa e usa o mecanismo existente de 10 critérios. Ele não muda a matriz
da política, não sobrescreve override de meta e não cria endpoint nesta entrega.
É regra de fronteira entre a RF10 e a priorização existente, não parte do payload
versionado.

## Permissões e auditoria

**RN-SLA-24**: `sla_policy:read` autoriza a leitura da política e das versões;
`sla_policy:manage` autoriza criar versão, ativar, alterar calendário e gerenciar
gatilhos. As demais chaves `sla:*` citadas na política de produto são pendência
de fatias futuras e não entram nesta entrega.

**RN-SLA-25**: a _Auditoria_ da política é append-only e imutável. Além do
conteúdo de cada versão, registra ativação, vigência, data de corte e valores
anteriores e novos de toda alteração.

## Fora de escopo

- Motor de SLA: ciclos, relógio, pausa, espera, decisão, reabertura,
  classificação e cálculo de horas úteis em execução.
- Override manual de meta por solicitação, escalonamento automático, e-mail ou
  mensageria externa.
- Cálculo e exibição da _Previsão de conclusão_ em produção.
- Etapas customizadas e modos de SLA por Status (semântica de `slaMode`).
- Nesta entrega, a configuração de calendário, feriados e gatilhos (#295).
