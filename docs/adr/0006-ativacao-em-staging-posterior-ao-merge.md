# Ativação da flag em staging posterior ao merge

**Status:** aceito — 30/11/2026

A issue #213 pede que a flag `duplicate_detection_enabled` seja ligada em
staging após o canário de RN04 e a calibração, com produção desligada até o
piloto. Canário, calibração `calibrated-v1` e teste de carga passaram; a
calibração foi revista para `calibrated-v2` na #277 e para `calibrated-v3`
(high-only) na #305, sem mudar o sequenciamento. Ligar a flag é uma operação no
ambiente deployado: não há seed, configuração ou
credencial de staging versionada neste repositório. Registramos aqui o
sequenciamento dessa operação para que o critério de aceite não fique sem
decisão explícita.

## Contexto

- A revisão do PR #233 apontou que "staging ligado após canário/calibração" era
  apenas um passo descritivo de rollout — sem mudança de código e sem evidência
  de execução.
- O default da flag permanece `false` no código, no seed de desenvolvimento e
  em produção; a ativação depende de `PATCH /portal-config/duplicates` no
  ambiente de staging.
- O dono do critério é o PO (autor da spec #208 e da issue #213). Este ADR
  registra **quando** o passo acontece, não afirma que ele já foi executado nem
  substitui a evidência da operação.

## Decisão

- A ligação em staging fica **posterior ao merge do PR #233**, executada como
  passo operacional fora do repositório; a evidência (configuração aplicada e
  canário contra o corpus real) é anexada à #213 quando o passo acontecer.
- O merge entrega canário, calibração, relatório de carga e regra de rollout com
  a flag desligada por padrão. Nenhuma alteração de seed ou config de staging
  acompanha o merge.
- Produção continua desligada até o piloto, com recalibração em amostra rotulada
  do corpus real, conforme ADR 0005, ADR 0004 e a spec #208.
- O que se fecha no merge é a decisão de sequenciamento; o critério "flag ligada
  em staging" só é marcado como concluído com a evidência da operação.

## Alternativas consideradas

- **Ligar a flag no merge via seed/config de staging**: rejeitado — mudaria o
  default e não provaria o comportamento do ambiente deployado; além disso, o
  repositório não versiona essa configuração.
- **Manter o rollout apenas como texto solto na regra de negócio**: rejeitado na
  revisão do PR #233 — não registra a decisão nem responsável pelo passo.

## Consequências

- A #213 permanece com o critério de staging em aberto até a operação; o ADR
  evita que o adiamento seja confundido com execução já feita.
- `docs/rules/duplicate-detection.md` aponta para este ADR na seção de rollout.
- O risco de exposição antes da validação continua mitigado pelo default
  desligado e pelo canário obrigatório, em qualquer ambiente.
