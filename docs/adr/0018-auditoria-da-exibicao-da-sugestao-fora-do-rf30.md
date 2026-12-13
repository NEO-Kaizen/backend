# Auditoria da exibição da sugestão fora do RF30

**Status:** aceito — 08/12/2026

O RF30 pedia "exibição auditada", mas o Produto decidiu retirar a auditoria da exibição da Sugestão de prioridade do escopo desta entrega para manter a sugestão simples e não vinculativa. A avaliação salva continua auditada pelo evento `prioritization.evaluate`; a exibição da sugestão não gera evento próprio. A decisão está registrada na issue #319 e deve ser refletida em `docs/rules/prioritization.md` na implementação.

## Consequências

- Não é possível provar, pela auditoria, que uma sugestão foi exibida ou descartada; só a avaliação salva tem trilha.
- Se o cliente exigir a trilha depois, um evento `prioritization.suggest` pode ser adicionado sem migration, mas exigirá uma nova entrega.
