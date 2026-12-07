# Republicação das projeções de duplicidade (RF16)

Runbook da operação `npm run duplicates:republish` (issue #309). A regra de
negócio está em
[`docs/rules/duplicate-detection.md`](../rules/duplicate-detection.md#republicação-operacional).

## Quando rodar

- Depois de uma mudança no formato do texto público que não reavalia as linhas
  já publicadas (por exemplo, a abertura do texto de aberta na #306).
- Antes do piloto, para garantir que as abertas antigas não ficaram em
  `v1-open-template` e que Solicitações anteriores ao RF16 têm projeção.
- Quando a operação de allowlists (#212) não cobrir uma Solicitação histórica
  porque ela ainda não tinha linha em `request_public_projections`.

## Comando

No host do ambiente, com o `.env` carregado pelo próprio `npm`:

```bash
# confere o que mudaria, sem escrever
npm run duplicates:republish -- --dry-run

# aplica
npm run duplicates:republish
```

O script imprime um JSON. Ele não imprime título, resumo, protocolo ou PII.

## Relatório

| Campo                 | Significado                                                              |
| --------------------- | ------------------------------------------------------------------------ |
| `dryRun`              | `true` quando só calculou.                                               |
| `scanned`             | Solicitações no universo: publicadas + sem linha de projeção.            |
| `publishedText`       | Linhas publicadas com texto aprovado (`v1-open-regex`/`v1-regex`).       |
| `template`            | Linhas publicadas que caíram no template (PII ou texto vazio).           |
| `suppressed`          | Linhas que a releitura avaliou como suprimidas (restrição, janela etc.). |
| `changed`             | Linhas cujo conteúdo gerado difere do snapshot atual.                    |
| `written`             | Linhas efetivamente gravadas (`0` no dry-run e na segunda execução).     |
| `byRedactionVersion`  | Contagem por `redaction_version` gerada.                                 |
| `bySuppressionReason` | Contagem por motivo de supressão gerado.                                 |

## Segurança e idempotência

- O universo exclui projeções suprimidas; elas só são reavaliadas pela
  publicação da própria Solicitação, pela varredura da janela ou pelo PATCH de
  allowlists.
- A releitura usa o mesmo `buildProjectionRow` da publicação: precedência de
  supressão e gate de PII têm uma única implementação.
- Linhas sem mudança de conteúdo não são reescritas, então `version` e
  `updated_at` ficam estáveis e o poll não reindexa o corpus inteiro à toa.
- Lotes de 100, uma transação por lote. Falha em um lote aborta a operação; o
  relatório não é impresso e o comando sai com código 1.
- A flag `duplicate_detection_enabled` não é alterada pela operação.

## Procedimento no staging

1. Confirmar o deploy do commit que contém a operação.
2. Rodar `npm run duplicates:republish -- --dry-run` e anexar o JSON à #309 e à
   #208/#213.
3. Conferir `scanned`, `changed` e a distribuição por `redaction_version`.
4. Rodar sem `--dry-run`.
5. Confirmar no `POST /requests/duplicates/check` que a C12 e as demais abertas
   antigas casam pelo texto real (e não pelo template).
6. Anexar a evidência final à #208/#213.

Não copie credenciais, e-mails ou contas de teste para as issues.
