# Relógio injetável para cálculos de prazo

**Status**: aceito — 01/12/2026

Os documentos do repositório já prescrevem injetar relógio, ID e RNG, mas não há implementação: `Date.now()` e `new Date()` aparecem em services/schemas e o banco usa `fn.now()`. Decidimos introduzir a porta `Clock` (`now(): Date`) com adaptadores `SystemClock` e `FakeClock`, usada pelo módulo SLA e por `requests.schema.ts`. Sem isso o exemplo determinístico de prazo não pode virar teste de função pura (SLA-N01/N08, RFN05).

## Alternativas consideradas

- **`Date.now()` direto**: descartada — cálculo não determinístico e não testável.
- **Fake timers globais nos testes**: descartada — o repositório não usa esse padrão e acoplaria o teste ao ambiente.

## Consequências

- Nesta fatia não migramos `rateLimit.ts` nem os timestamps de auditoria gerados no banco.
- O cálculo de horas úteis opera em minutos inteiros e no fuso do calendário.
