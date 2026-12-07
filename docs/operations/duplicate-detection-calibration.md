# Calibração high-only do piso e da margem do Alerta de duplicidade

Gerado por `npm run duplicates:calibrate` em 2026-12-07T00:14:06.126Z.

## Conjunto rotulado

- **Versão:** `staging-sample-2026-12-04`
- **Documentos no corpus:** 9
- **Consultas rotuladas:** 23 (13 positivas, 10 negativas)
- **Descrição:** Amostra realista e pequena do staging de 2026-12-04, sem PII. Cobre abertas com texto tarjado, concluídas da janela e os falsos positivos observados; deve ser ampliada com o corpus real antes do piloto.

O conjunto vive em `scripts/duplicates/calibration-dataset.json`. Ele é uma
amostra realista e pequena do staging de 2026-12-04, sem PII, derivada das
Solicitações reais daquele teste. Ela cobre os falsos positivos observados,
mas precisa ser ampliada com o corpus real antes do piloto em produção.

## Configuração adotada

| Versão          | Piso  | Margem |
| --------------- | ----- | ------ |
| `calibrated-v3` | 0.982 | 1.30   |

| Faixa | Precisão | Recall | F1     | Previstos | TP  | FP  | FN  |
| ----- | -------- | ------ | ------ | --------- | --- | --- | --- |
| Alta  | 100.0%   | 100.0% | 100.0% | 13        | 13  | 0   | 0   |

| Resultado                       | Consultas |
| ------------------------------- | --------- |
| `none` em consultas sem relação | 10 de 10  |
| `none` em consultas com relação | 0 de 13   |

A faixa **alta** é a única que exibe o modal bloqueante ("Possível duplicidade");
não há faixa média. O objetivo da varredura é `F1(alta)`. O piso decide a
faixa; a margem filtra os itens que acompanham o topo. Empates preferem o piso
com maior folga até o score observado mais próximo, depois o piso mais alto e a
margem mais alta.

## Faixa varrida

- **Piso:** 0.200 a 0.999 (800 valores)
- **Margem:** 1.10 a 1.30 (21 valores)
- **Combinações avaliadas:** 16800

## Melhores candidatos

| #   | Piso  | Margem | Objetivo | F1 alta | Precisão alta | Recall alta |
| --- | ----- | ------ | -------- | ------- | ------------- | ----------- |
| 1   | 0.982 | 1.30   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 2   | 0.982 | 1.29   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 3   | 0.982 | 1.28   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 4   | 0.982 | 1.27   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 5   | 0.982 | 1.26   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 6   | 0.982 | 1.25   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 7   | 0.982 | 1.24   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 8   | 0.982 | 1.23   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 9   | 0.982 | 1.22   | 1.000    | 100.0%  | 100.0%        | 100.0%      |
| 10  | 0.982 | 1.21   | 1.000    | 100.0%  | 100.0%        | 100.0%      |

## Metodologia

1. O índice MiniSearch é construído com os documentos do conjunto.
2. Cada consulta passa por `buildDuplicateQuery` e pelo motor real, com o
   mesmo limite de top 20 da produção.
3. Cada combinação de piso e margem classifica os hits com
   `classifyDuplicateConfidence`: o piso usa o score normalizado e decide
   `high`/`none`. `selectDuplicateAlertHits` usa a margem sobre os scores
   brutos para escolher até 3 itens próximos do topo; não há faixa média.
4. Uma consulta é verdadeira quando pelo menos um item selecionado pertence a
   `relevantPublicIds`.
5. A configuração de maior objetivo é registrada em
   `DUPLICATE_CONFIDENCE_CONFIG` com a versão `calibrated-v3`.

## Limitações

- O conjunto é uma amostra realista, porém pequena, do staging; ele valida o
  mecanismo e os falsos positivos conhecidos, não a qualidade final do corpus.
- A amostra precisa ser ampliada com o corpus real antes de ligar a flag em
  produção, e a calibração repetida por motor.
- O piso alto é conservador: ele reduz o ruído de termos genéricos, mas pode
  diminuir o recall de paráfrases mais distantes.
- A margem não é identificada por esta amostra: ela só afeta a lista de itens do
  modal e as positivas atuais têm apenas o topo relevante. O valor deve ser
  revisto com casos de múltiplas duplicatas.
- O resultado não substitui a revisão humana do canário de RN04.
