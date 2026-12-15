# Calendário e feriados versionados com datas concretas

**Status:** aceito — 05/12/2026

O consumo de SLA conta apenas horas úteis. Decidimos que o _Calendário oficial_
e seus feriados fazem parte da _Versão da política_, com datas concretas e escopo
nacional, estadual ou municipal, sem recorrência automática.

## Contexto

- A política v2.2 define `America/Sao_Paulo`, segunda a sexta, 09h–12h e 13h–18h,
  com 8h úteis por dia, e feriados cadastrados manualmente.
- O backend não tem hoje calendário, dias úteis ou feriados em nenhuma regra ou
  contrato; datas de domínio são ISO-8601 UTC, o que torna explícita a necessidade
  de declarar o fuso da medição.
- Já existe a decisão de versão imutável com ativação própria (ADR 0014).

## Decisão

- Calendário é um dado da versão da política: fuso, dias da semana e intervalos
  de expediente. Alterar calendário cria nova versão, com a vigência da ativação.
- Feriados são datas concretas com escopo e descrição, cadastrados manualmente
  por quem tem `sla_policy:manage`. Não há regra de recorrência anual.
- Ponto facultativo é dia útil, salvo se expressamente cadastrado como feriado.
- Vigência futura não apaga consumo anterior, não reinicia ciclos e não altera
  metas de versões passadas.

## Alternativas consideradas

- **Calendário global com vigência independente da política**: evitaria
  duplicação entre versões, mas criaria duas linhas de tempo a conciliar na
  medição de uma solicitação.
- **Recorrência anual automática**: reduz cadastro, mas muda o consumo de um
  ano para o seguinte sem uma alteração explícita e auditável da política.
- **Integração com agendas externas**: fora do escopo da política e do RF31;
  exigiria conector e tratamento de falha antes de qualquer medição.

## Consequências

- Feriados anuais precisam ser cadastrados a cada ano. Isso é uma tarefa
  operacional explícita e auditável.
- A implementação do motor deverá calcular consumo em minutos dentro do
  expediente do fuso declarado, não em dias corridos.
- Um feriado cadastrado com vigência futura não altera consumo já registrado.
- A ausência de feriados cadastrados é o estado de fábrica; dias úteis seguem a
  grade padrão.

## Adendo — ajustes RF10 (#284), 13/12/2026

- O feriado ganha `name` obrigatório e `description` passa a ser opcional;
  nome e descrição são atributos, não parte da identidade do feriado.
- O escopo continua existindo, com formato fechado por tipo: nacional sem
  valor, estadual com a UF validada e municipal com o código de 7 dígitos do
  município na tabela do IBGE (fonte externa do seletor da UI; o backend
  valida formato e prefixo de UF, sem embutir a tabela de municípios).
- A aplicação segue **global**: feriado cadastrado suspende o consumo de
  todas as solicitações, sem filtro por localidade. Dar localidade à
  solicitação mudaria o escopo desta entrega; o filtro por localidade/unidade
  fica como consideração futura do motor, para quando existir campo de
  localidade na Solicitação — o formato fechado de UF/IBGE já gravado é o que
  torna esse encaixe possível sem migration nos feriados.
- O fuso do calendário passa a ser validado como nome IANA na criação da
  versão (com canonicalização) e a lista aceita é servida por
  `GET /sla-policy/timezones`, derivada do Intl/ICU do runtime. Biblioteca de
  cálculo de expediente em fuso, se o motor precisar, é decisão própria
  da fatia do motor: aqui a stdlib resolve a validação sem nova dependência.
