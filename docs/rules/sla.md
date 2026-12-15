# Política de SLA

Esta regra descreve **o que a política de SLA decide**, no escopo da RF10. O
formato do fio das cinco rotas está em `src/docs/paths/slaPolicy.ts` e no
contrato materializado em `docs/openapi.json`; a visão geral permanece no
[contrato](../contracts/rf10-sla-policy.md). A regra de negócio vive aqui.

**Status (07/12/2026):** a fundação da #293 entrega o schema, a migration de
dados de fábrica e `GET /sla-policy`; a #294 entrega criação, listagem, detalhe e
ativação de versões; a #295 entrega a configuração de calendário, feriados e
gatilhos, com auditoria por bloco.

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
anterior. A imutabilidade é do **conteúdo**: o ponteiro de vigência pode
retornar a uma versão substituída (**reativação**, adendo ao ADR 0014), que
registra nova ativação — autor, momento, vigência e data de corte — sem tocar
nos blocos da versão.

**RN-SLA-06**: uma versão só passa a valer quando ativada explicitamente.
A ativação registra autor, momento e vigência, além da data de corte usada pelo
motor para não classificar retroativamente solicitações anteriores. Como
recomendação provisória (ADR 0017), solicitações em andamento **congelam a versão
vigente na criação** para todo o seu ciclo de vida; a data de corte separa
solicitações criadas antes e depois e não troca a versão de quem já está aberta.
Reabertura usa a versão vigente no momento da reabertura. A regra exata permanece
pendente de Produto (v2.2 §9, pendência 8) e não é implementada nesta fatia.
Na reativação valem as mesmas garantias: a nova data de corte separa quem foi
criado antes e depois dela, e solicitações criadas sob as versões
intermediárias conservam a versão que as mediu.

**RN-SLA-07**: alteração de calendário com vigência futura não apaga consumo já
acumulado, não reinicia ciclos e não altera metas das versões anteriores.

**RN-SLA-08**: "restaurar padrões" é a criação de uma versão com os valores de
fábrica da RN-SLA-04, com justificativa e auditoria. Não é uma edição in-place.

**RN-SLA-09**: toda escrita de versão, ativação, calendário, feriado ou gatilho
registra na _Auditoria_ autor, momento, justificativa e valores anterior e novo,
na mesma transação da alteração. Na criação de uma versão, os blocos de
calendário, feriados e gatilhos que divergem da versão vigente geram eventos
próprios (`sla_calendar.update`, `sla_holiday.create`/`remove` e
`sla_alert_rule.update`), além de `sla_policy.create`. A ativação aceita
justificativa opcional própria: informada, ela é a registrada no evento
`sla_policy.activate` (em especial o motivo de uma reativação); sem ela, vale
a justificativa da criação da versão que está sendo ativada.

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

**RN-SLA-16**: o _Calendário oficial_ de fábrica usa o fuso
`America/Sao_Paulo`, de segunda a sexta, das 09h às 12h e das 13h às 18h,
totalizando oito horas úteis por dia. O intervalo das 12h às 13h não conta.
Fora do expediente, fins de semana e feriados não consomem. A versão persiste a
grade informada no payload com `timezone`, `intervals` e `holidays`; a grade é
livre (dia da semana 1–7 e horários `HH:mm`), desde que íntegra, com
`startTime < endTime` e sem intervalos duplicados. Os valores de fábrica são
default, não uma restrição de configuração. O `timezone` é um nome IANA
validado e gravado na forma canônica na criação da versão — fuso inválido é
rejeitado com `400` na criação, nunca descoberto na ativação — e a lista de
fusos aceitos é servida por `GET /sla-policy/timezones`, derivada do runtime
(Intl/ICU), sem catálogo próprio no backend.

**RN-SLA-17**: feriados nacionais, estaduais e municipais são cadastrados
manualmente como datas concretas, com nome obrigatório e descrição opcional.
Não há recorrência automática: um feriado anual precisa ser cadastrado para
cada data. Ponto facultativo conta como dia útil, salvo se cadastrado como
feriado. O escopo é classificatório e tem formato fechado por tipo: feriado
nacional tem `scopeValue` nulo; estadual, a UF de duas letras validada;
municipal, o código de 7 dígitos do município na tabela do IBGE (a UI monta
o seletor a partir da tabela do IBGE e envia o código; o backend valida
formato e prefixo de UF). O calendário é **global**: um feriado cadastrado na
versão vale para todas as solicitações, independentemente do escopo — hoje a
solicitação não tem localidade, então não há filtro por abrangência; filtrar
o feriado pela localidade da solicitação é consideração futura do motor,
quando existir campo de localidade/unidade para casar com a UF ou o código
IBGE. Até lá, só se cadastra como feriado o que deve suspender o SLA de todos.

**RN-SLA-18**: calendário e feriados pertencem à versão da política. A leitura
acompanha a versão para quem tem `sla_policy:read`; a alteração exige
`sla_policy:manage`. Toda alteração registra autor, momento, valores anteriores e
novo e vigência; a vigência futura segue RN-SLA-07.

## Gatilhos de consumo

**RN-SLA-19**: os limiares padrão são 70%, 90% e 100% do _Consumo_, configuráveis
por etapa na versão da política, com valores inteiros de 1 a 100. Cada etapa pode
registrar vários limiares, mas não pode repetir o mesmo valor na mesma etapa; o
padrão de fábrica é o da RN-SLA-04.

**RN-SLA-20**: o efeito do _Gatilho de consumo_ segue a política v2.2 §7.1:
70% é indicador visual de atenção, sem _Notificação_; 90% gera uma _Notificação_
interna ao responsável pelo ciclo; 100% gera _Notificação_ interna ao responsável
pelo ciclo e aos Administradores, marcando o vencimento. Sem responsável, a
Notificação de 90%/100% vai aos Administradores. O solicitante nunca a recebe.
Há no máximo um disparo por limiar por _Ciclo de SLA_. Não há escalonamento
automático; escalonamento manual fica fora desta entrega. Nesta fatia os gatilhos
apenas são configurados e auditados; a emissão é do motor.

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
anteriores e novos de toda alteração. Os eventos de bloco usam o identificador da
versão criada e distinguem calendário, feriado e gatilho pelo tipo e pela ação.

## Fora de escopo

- Motor de SLA: ciclos, relógio, pausa, espera, decisão, reabertura,
  classificação e cálculo de horas úteis em execução.
- Filtro de feriado por localidade/unidade da solicitação: depende de um campo
  de localidade na Solicitação, que hoje não existe; o `scope`/`scopeValue`
  do feriado (UF ou código IBGE) já fica gravado em formato fechado para esse
  futuro encaixe (RN-SLA-17).
- Override manual de meta por solicitação, escalonamento automático, e-mail ou
  mensageria externa.
- Cálculo e exibição da _Previsão de conclusão_ em produção.
- Etapas customizadas e modos de SLA por Status (semântica de `slaMode`).
