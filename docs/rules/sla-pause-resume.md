# SLA — pausa e retomada

> Assunto distinto da política parametrizável da RF10, documentada em
> [`sla.md`](sla.md).

Este documento registra **o que o backend decide** sobre a pausa de SLA. A
fonte de negócio é a política oficial de SLA do Produto
(`docs/produto/politicas-sla.md`, v1.0), versionada no repositório de produto.
Este repositório não copia a política: ele descreve a fronteira da API, os
estados e as invariantes que o código garante.

## Fronteira desta entrega

O backend implementa o **ledger de pausas**, a consulta do estado e o
encerramento automático. Ele **não** implementa política global, calendário,
feriados, motor de horas úteis, criação de ciclos de etapa, cálculo oficial de
consumo nem alertas de vencimento. Esses assuntos pertencem ao motor de SLA.

`totalPausedMinutes` e `durationMinutes` são **tempo corrido**, não consumo
oficial de SLA. O motor de horas úteis aplica o calendário sobre os intervalos
persistidos e calcula o consumo.

## Motivos aceitos

A política oficial permite dois motivos de pausa:

| Motivo        | Quando usar                                     |
| ------------- | ----------------------------------------------- |
| `requester`   | Aguardando informação ou retorno do Solicitante |
| `third_party` | Aguardando retorno de terceiro ou fornecedor    |

A pausa do Solicitante é **manual** e exige justificativa. O backend não infere
pausa por Status nem por ausência de resposta: a equipe registra a pausa quando
a dependência externa começa.

## Campos obrigatórios

- `justification`: por que o SLA está sendo pausado (3–1.000 caracteres).
- `dependencyDescription`: qual dependência externa precisa ser resolvida
  (3–1.000 caracteres).
- `supplierName`: obrigatório quando `reason = third_party`.
- `externalProtocol`: opcional; referência do fornecedor ou sistema externo.

O autor, o início, o fim, a nota de retomada e o snapshot do Status são
registrados pelo backend.

## Invariantes

1. **Uma pausa aberta por solicitação.** O índice único parcial
   `uk_sla_pauses_open` garante no banco; pausar novamente responde `409`.
2. **Pausa é por intervalo.** Cada abertura gera uma linha em `sla_pauses`.
   Retomar encerra a linha aberta; uma nova pausa é um registro novo.
3. **Pausa encerrada não reabre.** O histórico é imutável; correções não
   reescrevem o passado.
4. **Status terminal não aceita pausa.** Se houver pausa aberta quando a
   solicitação entra em Status `is_terminal`, a pausa é encerrada como sistema
   na mesma transação da transição.
5. **Snapshot do Status na abertura.** A pausa guarda `status_id` e o nome
   vigente. Renomear ou excluir o Status depois não altera o snapshot; se o
   Status for excluído, o id vira `NULL` e o nome histórico permanece.
6. **Uma transação por operação.** Criar/encerrar a pausa e gravar a auditoria
   acontecem na mesma transação. Falha na auditoria desfaz a pausa.
7. **Concorrência serializada.** Pausa e retomada bloqueiam a linha da
   solicitação (`FOR NO KEY UPDATE`). Duas pausas concorrentes resultam em uma
   vitória e um `409`; duas retomadas, no mesmo.
8. **Custódia.** A pausa exige `request:sla_pause` com vínculo `assigned` ou
   `all` sobre o Responsável da solicitação ou do Mapeamento corrente. A
   leitura exige `request:read` com a mesma custódia. Linha inexistente e linha
   fora da custódia devolvem o mesmo `404` (anti-enumeração).
9. **Invisibilidade ao Solicitante.** A pausa é interna. O Solicitante não lê o
   estado da pausa nem os motivos; ele vê apenas a previsão de conclusão.

## Ciclo e histórico

O ledger é indexado por `request_id` e **não** cria `cycle_id`. Enquanto a
solicitação tem um único ciclo ativo por vez, “uma pausa aberta por solicitação”
equivale a “uma pausa aberta por ciclo”. O motor de SLA recorta os intervalos
pela janela do ciclo:

```text
pausa efetiva no ciclo = união(pausas) ∩ [cycle.startedAt, cycle.endedAt ?? now]
```

Retorno a etapa anterior, reabertura ou novo ciclo não herdam a pausa anterior:
o histórico fica preservado e o novo ciclo começa sem pausa.

## Relação com Tempo por Status

Tempo por Status (RF13) mede a duração de cada etapa na linha do tempo e **não**
é SLA. `statuses.is_paused` pausa o relógio daquele Status; não é a pausa manual
de SLA. Os dois mecanismos são independentes e não se substituem.

## Auditoria

Toda pausa gera `sla_pause.pause` com o snapshot de abertura; toda retomada gera
`sla_pause.resume` com a pausa encerrada. O encerramento automático por Status
terminal usa `userId: null`, `changeOrigin: "system"` e nota própria. O
`entityId` é o protocolo, para o recorte de custódia da Auditoria.

O formato do fio e os códigos de erro estão na [OpenAPI](../openapi.json), cuja
fonte é `src/docs/`.
