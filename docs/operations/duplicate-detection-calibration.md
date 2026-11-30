# Calibração do piso e da margem do Alerta de duplicidade

Gerado por `npm run duplicates:calibrate` em 2026-11-29T03:20:39.002Z.

## Conjunto rotulado

- **Versão:** `calibration-seed-v1`
- **Documentos no corpus:** 16
- **Consultas rotuladas:** 22 (15 positivas, 7 negativas)
- **Descrição:** Conjunto rotulado sintético de seed para a calibração do RF16. Não contém PII nem dados reais; deve ser substituído por uma amostra rotulada do corpus antes do piloto em produção.

O conjunto vive em `scripts/duplicates/calibration-dataset.json`. Ele é um
seed sintético, sem PII, e precisa ser substituído por uma amostra rotulada do
corpus real antes do piloto em produção.

## Configuração adotada

| Versão          | Piso | Margem |
| --------------- | ---- | ------ |
| `calibrated-v1` | 0.48 | 1.24   |

| Faixa        | Precisão | Recall | F1    | Previstos | TP  | FP  | FN  |
| ------------ | -------- | ------ | ----- | --------- | --- | --- | --- |
| Alta         | 100.0%   | 13.3%  | 23.5% | 2         | 2   | 0   | 13  |
| Alta + média | 71.4%    | 100.0% | 83.3% | 21        | 15  | 6   | 0   |

A faixa **alta** é a bloqueante ("Possível duplicidade"); a faixa **alta +
média** é a que exibe algum alerta. O objetivo da varredura é
`0,6 × F1(alta) + 0,4 × F1(alta + média)`. Empates preferem o piso mais alto
(mais conservador) e depois a margem mais alta.

## Faixa varrida

- **Piso:** 0.20 a 0.48 (29 valores)
- **Margem:** 1.10 a 1.30 (21 valores)
- **Combinações avaliadas:** 609

## Melhores candidatos

| #   | Piso | Margem | Objetivo | F1 alta | F1 alta + média | Precisão alta | Recall alta |
| --- | ---- | ------ | -------- | ------- | --------------- | ------------- | ----------- |
| 1   | 0.48 | 1.24   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 2   | 0.48 | 1.23   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 3   | 0.48 | 1.22   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 4   | 0.48 | 1.21   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 5   | 0.48 | 1.20   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 6   | 0.48 | 1.19   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 7   | 0.48 | 1.18   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 8   | 0.48 | 1.17   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 9   | 0.48 | 1.16   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |
| 10  | 0.48 | 1.15   | 0.475    | 23.5%   | 83.3%           | 100.0%        | 13.3%       |

## Metodologia

1. O índice MiniSearch é construído com os documentos do conjunto.
2. Cada consulta passa por `buildDuplicateQuery` e pelo motor real, com o
   mesmo limite de top 20 da produção.
3. Cada combinação de piso e margem classifica os hits com
   `classifyDuplicateConfidence`; os itens considerados são os mesmos limites
   do DTO (3 em alta, 5 em média).
4. Uma consulta é verdadeira quando pelo menos um item selecionado pertence a
   `relevantPublicIds`.
5. A configuração de maior objetivo é registrada em
   `DUPLICATE_CONFIDENCE_CONFIG` com a versão `calibrated-v1`.

## Limitações

- O conjunto é pequeno e sintético; ele valida o mecanismo, não a qualidade
  final do corpus.
- A calibração precisa ser repetida com uma amostra rotulada real, por motor,
  antes de ligar a flag em produção.
- O resultado não substitui a revisão humana do canário de RN04.
