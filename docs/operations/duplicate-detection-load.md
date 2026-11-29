# Teste de carga da detecção de duplicidade (RF16)

Gerado por npm run duplicates:load em 2026-11-29T03:27:15.145Z.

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
| Tempo de rebuild          | 4026.50 ms      |
| Tempo total das consultas | 396710.78 ms    |
| Vazão                     | 2.5 consultas/s |
| Latência mínima           | 79.15 ms        |
| Latência p50              | 368.22 ms       |
| Latência p95              | 713.49 ms       |
| Latência p99              | 942.03 ms       |
| Latência máxima           | 1766.84 ms      |
| Latência média            | 396.45 ms       |
| Total de hits retornados  | 20.000          |

## Memória

| Momento           | Heap usado | RSS      |
| ----------------- | ---------- | -------- |
| Antes do rebuild  | 33.0 MB    | -        |
| Após o rebuild    | 203.4 MB   | 339.4 MB |
| Após as consultas | 282.2 MB   | 860.2 MB |

## Critério de aceite

- p95 da busca <= 800 ms: APROVADO (713.49 ms).
- Rebuild em memória compatível com a estimativa do ADR 0004 (0,5 a 0,8 GB para 50 mil documentos): APROVADO (339.4 MB de RSS).

## Limitações

- O teste é sintético e não roda no CI (npm run verify); deve ser executado
  manualmente antes de cada mudança de motor ou de normalização.
- A memória medida depende do runtime e do coletor de lixo; valores são
  indicativos, não uma garantia de teto.
- Os documentos sintéticos não reproduzem a distribuição real do corpus; a
  latência real pode variar.
