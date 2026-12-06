# Teste de carga da detecção de duplicidade (RF16)

Gerado por npm run duplicates:load em 2026-11-30T01:00:14.469Z.

## Parâmetros

- Documentos sintéticos: 50.000
- Clientes concorrentes: 5
- Consultas por cliente: 200
- Total de consultas: 1.000
- Limite de resultados por consulta: 20

Os documentos são sintéticos, sem PII, e distribuídos por 10 categorias,
2 status e 5 períodos, para exercitar a varredura
lexical de ponta a ponta.

## Resultado

| Métrica                   | Valor           |
| ------------------------- | --------------- |
| Tempo de rebuild          | 3565.36 ms      |
| Tempo total das consultas | 314702.22 ms    |
| Vazão                     | 3.2 consultas/s |
| Latência mínima           | 79.25 ms        |
| Latência p50              | 307.82 ms       |
| Latência p95              | 421.68 ms       |
| Latência p99              | 536.52 ms       |
| Latência máxima           | 695.62 ms       |
| Latência média            | 311.97 ms       |
| Total de hits retornados  | 20.000          |

## Memória

| Momento           | Heap usado | RSS      |
| ----------------- | ---------- | -------- |
| Antes do rebuild  | 33.0 MB    | -        |
| Após o rebuild    | 205.4 MB   | 340.8 MB |
| Após as consultas | 505.6 MB   | 866.7 MB |

## Critério de aceite

- p95 da busca <= 800 ms: APROVADO (421.68 ms).
- Rebuild em memória compatível com a estimativa do ADR 0004 (0,5 a 0,8 GB para 50 mil documentos): APROVADO (340.8 MB de RSS).

## Limitações

- O teste é sintético e não roda no CI (npm run verify); deve ser executado
  manualmente antes de cada mudança de motor ou de normalização.
- A memória medida depende do runtime e do coletor de lixo; valores são
  indicativos, não uma garantia de teto.
- Os documentos sintéticos não reproduzem a distribuição real do corpus; a
  latência real pode variar.
