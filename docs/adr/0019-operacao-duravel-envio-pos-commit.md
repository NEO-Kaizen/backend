# Operação durável e chamadas externas pós-commit

**Status**: aceito

O ato de domínio (Status, Pendência, Conversa, Agendamento) confirma no MAAT
normalmente. A entrega de e-mail é uma **operação durável** gravada na mesma
transação do ato, pela mesma seam `emitNotification(trx, evento)` que já grava
as Notificações in-app. A chamada ao provedor acontece **depois do commit**, em
um executor no próprio processo que reivindica operações vencidas com lock.

Isto retoma o adiamento registrado no ADR 0009: o canal de e-mail (RF31) passou
a exigir garantia de entrega, então a opção "Operação durável desde já" deixa de
estar adiada.

## Alternativas consideradas

- **Enviar SMTP dentro da transação**: descartado. I/O externo em transação
  dura o lock, pode confirmar no provedor e fazer rollback no banco (ou o
  contrário), e transforma indisponibilidade de terceiro em falha do fluxo
  interno.
- **Aviso pós-commit sem persistência** (o EventEmitter atual): insuficiente.
  Sem registro durável, uma queda do processo entre o commit e o aviso perde a
  entrega silenciosamente — exatamente o que a fatia de e-mail precisa evitar.
- **Broker/fila externa nova**: descartado. Não há necessidade que justifique
  infraestrutura nova; o banco já é a fonte de verdade e um executor em processo
  com lock otimista atende ao volume atual.

## Consequências

- A operação nasce com `dedup_key` por evento×destinatário; reemitir o mesmo
  evento não duplica entrega, e retentativa reutiliza a mesma operação.
- O executor roda intervalado, com stale de lock para recuperar operações de
  uma instância que caiu. Falha transitória reenvia em 1/5/15 min (1 + 3);
  permanente não reenvia; esgotado vira pendência reprocessável.
- "Concluído" tem dois planos: o ato confirma no MAAT, a entrega tem estado
  próprio. A interface nunca mostra entrega pendente como sucesso externo.
- Testes provam atomicidade pela mesma costura dos testes de rollback de
  Notificação: a operação aparece dentro da transação e não sobrevive a um
  rollback forçado. O envio é verificado contra um provedor falso na fronteira.
- Não há coalescência de e-mail: uma operação por evento e destinatário. A
  coalescência por Agendamento vale só para a fatia de calendário.
