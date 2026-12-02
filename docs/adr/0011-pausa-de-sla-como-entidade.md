# Pausa de SLA como entidade com motivo

**Status**: aceito — 01/12/2026

O RF14 pede pausa por terceiro/fornecedor e o DLR v2.0 desenhava um Status `Pausada_SLA`, mas o catálogo de Status é administrável e o núcleo é imutável (ADR-0002). Decidimos registrar a pausa como entidade própria com motivo (`requester` ou `third_party`), sem criar Status protegido. Assim a pausa é auditável, distinta do consumo e independente da renomeação de Status pelo Administrador.

## Alternativas consideradas

- **Status `Pausada_SLA` protegido**: descartado — exigiria Status imutável no núcleo e misturaria os dois motivos de pausa num único rótulo.

## Consequências

- Pausas sobrepostas contam uma vez; o Relógio só retoma quando todas terminam.
- O Relógio lembra o Trecho de origem após uma pendência, mesmo que o fluxo volte ao Status anterior.
