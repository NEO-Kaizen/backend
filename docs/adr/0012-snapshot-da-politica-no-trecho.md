# Snapshot da política no início de cada Trecho de SLA

**Status**: aceito — 01/12/2026

Editar uma política não pode estourar ou salvar retroativamente relógios em curso. Decidimos que, ao iniciar um Trecho, o Relógio congela `policy_id`, `policy_version` e `target_minutes`; alterações valem para Trechos iniciados depois. Segue o mesmo padrão já adotado para os pesos de priorização (RN08).

## Alternativas consideradas

- **Aplicar a edição a relógios em curso**: descartada — mudaria o alvo de centenas de solicitações abertas sem que o time tenha agido sobre elas.

## Consequências

- `policy_version` é incrementada a cada edição e permite auditar qual revisão produziu cada Trecho.
- O prazo final projetado e o consumo usam o alvo congelado, não o valor atual da política.
