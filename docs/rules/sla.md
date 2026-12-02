# SLA parametrizável (RF10 — Fatia A)

Este documento registra **o que o domínio decide** sobre o compromisso de prazo da equipe. O formato HTTP (rotas, payloads, respostas, enums e códigos de erro) vive exclusivamente na especificação OpenAPI em [`src/docs/`](../../src/docs/). Os termos seguem o [`GLOSSARY.md`](../../GLOSSARY.md).

## Escopo desta versão

- **Dentro**: cadastro, edição, ativação e desativação de Política de SLA; calendário de dias úteis e feriados; matriz de prazos; mapeamento Status ↔ Trecho; configuração de alertas; auditoria.
- **Fora**: substituição manual de prioridade, escalonamento automático, `Em desenvolvimento` como Trecho de SLA, SLA para o Solicitante e qualquer penalidade contratual.
- A expressão "critérios de priorização manual" do DLR significa os **dez critérios já avaliados manualmente pelo analista** na priorização automática. Não criamos override manual de prioridade nesta versão: a prioridade continua sendo o resultado do cálculo existente (notas × pesos → faixa). Por isso a RN-SLA-11 (recálculo de alvo por substituição manual) não se aplica e fica reservada para uma versão futura.

## Política

- **RN-SLA-01** — O Prazo desejado e a Previsão de conclusão nunca são SLA nem base de atraso.
- **RN-SLA-02** — O Prazo-alvo é definido por Trecho de SLA e Prioridade, em horas úteis do calendário da política.
- **RN-SLA-13** — Existe exatamente uma política padrão ativa; ela não pode ser desativada nem excluída enquanto for a padrão.
- **RN-SLA-14** — Uma política em uso por relógios ou histórico não é excluída; é desativada.
- **RN-SLA-16** — O mapeamento Status ↔ Trecho usa `status_id` e só aceita Status ativos. Status novo entra como "sem etapa" até ser mapeado.

## Calendário

- O calendário pertence à política e pode ser reaproveitado por outras políticas; seu fuso é o do portal.
- Feriados e exceções são cadastrados pelo Administrador; o sistema não embute lista de feriados.
- Toda política ativa tem pelo menos um dia útil e pelo menos uma hora útil por dia ativo.
- A jornada tem início, fim e intervalos dentro dela, sem sobreposição; feriado não tem data duplicada.

## Matriz de prazos

- Cada célula é um número inteiro de minutos, exibido em horas úteis; célula vazia significa "sem SLA para essa combinação".
- Se a Prioridade vigente não tiver célula no Trecho, vale a coluna "Sem prioridade"; se ela também estiver vazia, o Trecho **não tem SLA** e o Relógio não corre.
- A matriz acompanha as faixas de `priorities` existentes: criar ou remover faixas reflete na tela. Uma faixa ativa sem célula em Trecho que tenha SLA gera aviso de validação.
- Não é permitido salvar política ativa com a matriz inteira vazia.

## Relógio

- **RN-SLA-03** — O Relógio corre apenas em Status mapeados ao Trecho e fora de Pausa.
- **RN-SLA-07** — Status terminais encerram o Ciclo de SLA.
- **RN-SLA-10** — Ao iniciar um Trecho, o Relógio congela política, versão e prazo-alvo; editar a política não altera relógios em curso (ADR-0012).
- O consumo é materializado no Relógio e recomputado do zero a partir das transições de Status e das pausas na mesma transação; um job atua apenas como reconciliação, não como fonte de atraso na leitura.
- O cálculo usa relógio injetável (ADR-0013), minutos inteiros e o fuso do calendário.
- Prazo final projetado é uma projeção a partir do consumo atual, sensível a novas pausas; não é um instante fixo.

## Pausa

- **RN-SLA-04** — A Pausa preserva o consumo; a retomada continua do valor preservado.
- **RN-SLA-05** — Estar em `pendente_de_informacoes` pausa automaticamente. A retomada ocorre quando todos os itens do lote estão ao menos `responded`, e o Relógio retoma o Trecho de origem mesmo que o fluxo volte ao Status anterior.
- **RN-SLA-06** — A pausa por terceiro ou fornecedor é manual, exige motivo e é auditada (RF14).
- **RN-SLA-17** — Pausas sobrepostas (solicitante e terceiro) contam uma só vez; o Relógio só volta a correr quando todas terminarem.
- A pausa é uma entidade com motivo, não um Status do catálogo (ADR-0011).

## Alertas

- **RN-SLA-09** — Cada limiar dispara no máximo uma vez por Trecho e por Ciclo; pausa e retomada não reabrem limiar já disparado.
- Os limiares padrão são 50 %, 80 % e 100 %, configuráveis entre 1 e 100 sem repetição; o destinatário é o Responsável e, opcionalmente, o Visualizador; o canal é notificação no sistema, com e-mail opcional.
- 100 % significa prazo estourado e alimenta `overdue`. Falha no envio de e-mail não bloqueia o fluxo.
- Todo alerta emitido é registrado com origem automática, solicitação, Trecho e limiar.

## Visibilidade e auditoria

- **RN-SLA-15** — Solicitante e painel público não veem alvo, consumo, alertas nem notas de SLA. O painel público pode mostrar a Previsão de conclusão, que continua sendo previsão.
- **RN-SLA-12** — Toda criação, edição, ativação, desativação, definição como padrão, pausa e retomada geram registro imutável de auditoria com valores anterior e novo.

## Ciclo e métricas

- **RN-SLA-18** — Reabertura inicia novo Ciclo e preserva o anterior; solicitação marcada como duplicada encerra o Relógio sem contar como cumprida nem descumprida.
- Cumprimento (%) = Trechos encerrados dentro do alvo ÷ Trechos encerrados com SLA, no período.
- `overdue` passa a significar estouro de SLA (consumo acima do alvo), e não mais Prazo desejado vencido. A mudança de semântica exige atualização do contrato em `src/docs/` no PR que implementar a Fatia A.

## Decisões registradas

- ADR-0010 — histórico de transições de status em tabela própria.
- ADR-0011 — pausa como entidade com motivo, sem Status novo.
- ADR-0012 — snapshot da política no início do Trecho.
- ADR-0013 — relógio injetável para cálculos de prazo.
