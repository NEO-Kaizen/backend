# Gatilhos de consumo como notificações internas

**Status:** aceito — 05/12/2026

A política v2.2 fala em "alertas" de 70/90/100% de consumo. Decidimos chamar
isso de _Gatilho de consumo_ e modelá-lo como uma _Notificação_ interna derivada
de um _Evento_, em vez de criar um conceito de "Alerta" no backend.

## Contexto

- O `GLOSSARY.md` define _Alerta de duplicidade_ com sentido próprio (RF16) e
  manda evitar "alerta" como sinônimo de _Notificação_.
- O catálogo de eventos de notificação do backend cobre status, pendência,
  agendamento, designação e Conversa; não cobre consumo de SLA.
- A proposta anterior de SLA no repositório usava limiares 50/80/100; a política
  v2.2 usa 70/90/100, configuráveis por etapa.
- A RF10 desta etapa não implementa o motor, então a decisão precisa valer para
  o contrato e o modelo, não para código de disparo.

## Decisão

- O termo canônico é _Gatilho de consumo_: limiar configurável na versão da
  política, por etapa, com default 70/90/100.
- Um gatilho origina uma _Notificação_ interna ao responsável pelo ciclo; sem
  responsável, aos Administradores. O solicitante nunca a recebe.
- Há no máximo um disparo por limiar por _Ciclo de SLA_. Não há escalonamento
  automático e não há envio externo nesta fatia.
- Em _Pausa de SLA_, os limiares são avaliados na retomada; em espera ou decisão
  não há 70/90/100.
- A tabela de gatilhos pertence à versão da política. Registros de disparo são
  responsabilidade futura do motor e não entram nesta proposta de persistência.

## Alternativas consideradas

- **Manter o nome "Alerta"**: alinha com o texto de produto, mas colide com
  _Alerta de duplicidade_ e com a regra glossarial que evita "alerta".
- **Limiares fixos no código**: menos configuração, mas contraria a RF10 e
  impediria adequar o consumo às regras operacionais.
- **Persistir notificações enviadas agora**: anteciparia trabalho do motor sem
  ciclos para disparar; deixamos essa tabela para a entrega do motor.

## Consequências

- A implementação futura precisará de um evento de domínio novo, com audiência
  e allowlist próprias, e de deduplicação por ciclo/limiar.
- O nome `sla:*` nas chaves RBAC continua reservado para fatias futuras; nesta
  fatia só existem `sla_policy:read` e `sla_policy:manage`.
- Mudanças de limiar geram nova versão da política, mas não disparam notificação
  por si mesmas.
