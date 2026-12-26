# Resultado corrente e publicação da fila RF01

**Status**: decisão implementada

A fila precisa distinguir atraso oficial de inatividade e retomar avisos após
uma desconexão. As leituras HTTP não devem iniciar avaliações. A autoridade
sobre o prazo permanece no motor, com as fontes de política e pausas existentes.

## Decisão

Persistir no máximo um resultado corrente por solicitação. Execução e ciclo
qualificam sua aplicabilidade. Uma reabertura invalida o material anterior
até haver resultado válido para a execução aplicável. O produtor conserva o
progresso separadamente para retomar o trabalho em lote. A publicação revalida
o resultado e a custódia antes de disponibilizar alterações.

Guardar as alterações pendentes por usuário e visão separadamente do resultado.
O recibo permite confirmar uma janela ou reconhecê-la em nova entrega. A
retomada usa as pendências persistidas sem recalcular o prazo.

## Alternativas e consequências

Um cache apenas em memória perderia o resultado no reinício. Uma linha por
execução acumularia material de ciclos encerrados. A fila não requer o histórico
completo de avaliações. A migração de consolidação descarta excedentes e o
rollback restaura apenas a estrutura. Sem confirmação, o estado de publicação
pode crescer. Não há purga automática por tempo.

## Referências

- [Regra da fila](../rules/rf01.md) e [protocolo](../rules/sla-queue-websocket.md).
- [Resultado e progresso](../database/sla-current-producer-persistence.md) e
  [posição de sincronização](../database/sla-publication-persistence.md).
- [Versão da política](0014-versao-imutavel-da-politica-de-sla.md) e
  [pausas](../rules/sla-pause-resume.md).
- Implementação em `src/modules/sla/slaCurrentResult.repository.ts`,
  `src/modules/sla/slaPublication.ts` e `src/modules/sla/slaQueueWebSocket.ts`.
