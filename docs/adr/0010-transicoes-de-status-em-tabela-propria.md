# Histórico de transições de status em tabela própria

**Status**: aceito — 01/12/2026

O Relógio de SLA, o tempo por status (RF13) e o relatório de gargalos (RF15) precisam saber quando cada Status começou e terminou, e o repositório não tem tabela de histórico. Decidimos gravar as transições em `status_transitions`, alimentada pelo mesmo evento que escreve a auditoria, em vez de reconstruí-las de `audit_history`. A auditoria é append-only e voltada a registro humano (autor, justificativa, snapshot), não a consulta de intervalos por Status; derivar dela acoplaria regra de negócio a formato de log.

## Alternativas consideradas

- **Reconstruir a partir da trilha de auditoria**: descartada — exigiria interpretar texto de log e acoplaria o cálculo de prazo ao formato da auditoria.

## Consequências

- A tabela serve também ao RF32 (BI) e ao consumo materializado do SLA.
- Toda mudança de Status passa a ter dois destinos na mesma transação; a auditoria continua imutável.
