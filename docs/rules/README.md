# Regras de negócio

Este diretório guarda **o que o domínio decide** — lifecycle, autorização de
domínio, estados, cálculos e invariantes. O **formato do fio** (rotas, payloads,
respostas, enums e códigos de erro) vive exclusivamente na especificação
OpenAPI em [`src/docs/`](../../src/docs/), servida em `GET /api-docs` em
desenvolvimento.

## Precedência

1. **Contrato HTTP:** `src/docs/` + `docs/openapi.json`.
2. **Regra de negócio:** `docs/rules/` (este diretório).
3. **Decisão difícil de reverter:** `docs/adr/`.
4. **Persistência:** `docs/database/`.
5. **Vocabulário:** `GLOSSARY.md`.

Quando um documento de regra e a OpenAPI divergirem sobre **formato**, vale a
OpenAPI. Quando divergirem sobre **comportamento**, vale este diretório — e a
OpenAPI deve ser corrigida se descrever o comportamento errado.

## Índice

| Documento                                                | Cobre                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [`requests-lifecycle.md`](requests-lifecycle.md)         | Ciclo de vida da solicitação, catálogo de Status e transições                         |
| [`request-draft.md`](request-draft.md)                   | Rascunho retomável por conta, validação, identidade e TTL                             |
| [`triage.md`](triage.md)                                 | Triagem sequencial, campos condicionais e status de saída                             |
| [`prioritization.md`](prioritization.md)                 | Calculadora de Priorização e Sugestão de prioridade (RF30)                            |
| [`assignment.md`](assignment.md)                         | Responsável de triagem, designado de mapeamento e RN-010                              |
| [`pending-items.md`](pending-items.md)                   | Pendências por campo, respostas, revisão e anexos                                     |
| [`conversations.md`](conversations.md)                   | Conversa da solicitação, estados, mensagens e tempo real                              |
| [`conversation-websocket.md`](conversation-websocket.md) | Protocolo do WebSocket da Conversa (eventos, assinatura e reconexão)                  |
| [`internal-observations.md`](internal-observations.md)   | Linha do tempo de notas/eventos e checkpoint de leitura                               |
| [`audit-trail.md`](audit-trail.md)                       | Auditoria append-only, catálogo e origens                                             |
| [`portal-config.md`](portal-config.md)                   | Configuração do portal, categorias, status e assets                                   |
| [`users-and-profiles.md`](users-and-profiles.md)         | Extensões de solicitante/profissional e autoatendimento                               |
| [`reports.md`](reports.md)                               | Dashboard, métricas e exportação CSV                                                  |
| [`export.md`](export.md)                                 | Exportação XLSX da fila e do histórico: presets, campos e auditoria                   |
| [`notifications.md`](notifications.md)                   | Eventos, audiência, allowlist e entrega SSE                                           |
| [`public-tracking.md`](public-tracking.md)               | Modo de acesso, identidade do solicitante e anti-enumeração                           |
| [`session-idle.md`](session-idle.md)                     | Janela de inatividade, renovação e expiração da sessão                                |
| [`request-search.md`](request-search.md)                 | Busca por conteúdo, filtros de data/departamento e ordenação                          |
| [`duplicate-detection.md`](duplicate-detection.md)       | Alerta de duplicidade, corpus, texto tarjado, janela e confiança                      |
| [`sla.md`](sla.md)                                       | Política de SLA parametrizável, versões, metas, calendário e gatilhos                 |
| [`sla-pause-resume.md`](sla-pause-resume.md)             | Pausa e retomada do SLA: motivos, invariantes e fronteira                             |
| [`rf01.md`](rf01.md)                                     | Regras de negócio do monitoramento da fila (parada, atraso e sinalização)             |
| [`sla-queue-websocket.md`](sla-queue-websocket.md)       | Protocolo `sla-queue.v1` da fila RF01 (pendências, custódia e confirmação)            |
| [`duplicate-marking.md`](duplicate-marking.md)           | Marcação de duplicidade (RF25), vínculo, Status 19 e leituras                         |
| [`connectors.md`](connectors.md)                         | Conectores, Operações duráveis, retentativas, credenciais e template de e-mail (RF31) |

## Decisões pendentes

As decisões abaixo ainda não foram fechadas. Os documentos de regra registram o
**comportamento atual do código**; esta lista concentra os pontos em aberto, em
vez de inventar uma regra nova:

- `free` como destino de conclusão de triagem/mapeamento (hoje só
  `conclusion_only` é aceito).
- Perfil de leitura como Responsável (só perfis com flag de Atribuibilidade são designáveis).
- Identificador público do responsável (`professional_id` × `user_id`).
- Código único para erro de validação (`400` × `422`).
- Escopo de autoatendimento de `PUT /users/me`.
- RN-010 depende de `requests.screening_result`, coluna que o fluxo atual de
  triagem não escreve.
- Saída de Status terminal via `PATCH /status` (o código não bloqueia hoje).
- Fechamento do fluxo público de pendências no modo `AUTHENTICATED`.
- `protocolMask` é apenas exibição; a geração do protocolo usa `MAAT-` fixo.
