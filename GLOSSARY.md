# Contexto: Tirador de Pedidos do NEO (MAAT)

Vocabulário do domínio do portal MAAT, que registra e acompanha demandas operacionais. Este glossário descreve **o que os termos significam** — não onde eles ficam no código, nem como são implementados.

**Regra de leitura:** quando um termo aparece aqui em itálico, ele é o termo canônico do domínio. Os sinônimos listados em _Evitar_ não devem ser usados em documentos, conversas de produto, nomes de campo, coluna, constraint ou chave de permissão. Os identificadores técnicos seguem a convenção de nomenclatura em inglês do modelo de dados: são convenção, não vocabulário.

## Solicitação e acompanhamento

**Solicitação**:
O registro submetido por um solicitante para atender uma necessidade operacional, com protocolo próprio e ciclo de vida definido por status.
_Evitar_: pedido, demanda, requisição, ticket, chamado.

**Rascunho retomável**:
Estado intermediário do formulário de uma Solicitação salvo por conta autenticada antes do envio, sem Protocolo nem Status. Vinculado à identidade da conta, pode ser retomado em outra sessão ou dispositivo e expira em 7 dias; não é uma Solicitação enquanto não for enviado.
_Evitar_: minuta, draft, rascunho de pedido.

**Protocolo**:
Identificador público e curto que permite acompanhar uma solicitação sem expor a identidade interna; é opaco e não é credencial.
_Evitar_: código, referência, número do pedido, id público.

**Máscara**:
Prefixo fixo do protocolo, configurado por portal. Compõe apenas o formato exibido: não acrescenta entropia e não reescreve protocolos já emitidos.
_Evitar_: máscara de formatação, template.

**Solicitante**:
Pessoa que registra uma solicitação e acompanha seu andamento. Pode atuar de forma anônima — a porta pública, sem conta nem perfil — ou autenticada, com uma conta regida pelas chaves `request:create`, `request:track`, `pending_item:respond` e `conversation:reply`. Em ambos os casos, o vínculo com a solicitação é a _Posse_, não a custódia interna.
_Evitar_: cliente, usuário externo, requisitante.

**Departamento**:
Unidade organizacional informada no cadastro do Solicitante. Na busca, o recorte é pelo valor exato e case-insensitive; não é hierarquia nem similaridade, e a ausência do dado não corresponde a nenhum recorte.
_Evitar_: área, setor, unidade.

**Anexo**:
Arquivo vinculado à solicitação, a uma pendência ou a uma mensagem, com metadados e regra de acesso própria. O anexo da mensagem acompanha a audiência da Conversa; o da solicitação e o da pendência seguem o acompanhamento do Solicitante.
_Evitar_: documento, upload, arquivo.

**Fila**:
Conjunto ordenado de solicitações em aberto, com critérios de ordenação e métricas de acompanhamento.
_Evitar_: lista, caixa de entrada.

**Status**:
Etapa do ciclo de vida de uma solicitação, com visibilidade definida (pública, interna ou restrita). Quando a triagem encerra, o Status em que a solicitação é deixada é o Veredito.
_Evitar_: estado, fase, situação.

**Categoria**:
Classificação ordenável da solicitação. O solicitante a escolhe na abertura — e é ela que define o formulário que ele preenche. A pendência permite que ele a corrija; a triagem pode reclassificar.
_Evitar_: tipo, assunto, label, tema.

**Prioridade**:
Faixa de criticidade atribuída a uma solicitação — Baixa, Média, Alta ou Crítica.
_Evitar_: gravidade, urgência, severidade.

**Classificação**:
Atributo que situa a solicitação no fluxo: Status, Prioridade e Categoria. São atributos da solicitação, nunca perguntas do formulário. Só a Categoria é pedida ao solicitante — e é ela que escolhe o formulário que ele preenche.
_Evitar_: tipo, rótulo, tag.

## Duplicidade

**Duplicidade**:
Relação entre duas solicitações que descrevem a mesma necessidade. É o mesmo conceito no RF16, que a detecta, e no RF25, que a trata.
_Evitar_: sugestão, duplicata, similaridade (é a medida, não a relação).

**Similaridade**:
Grau de proximidade entre os textos de duas solicitações, usado como sinal para o alerta. Não é veredito de duplicidade.
_Evitar_: score, pontuação, match.

**Alerta de duplicidade**:
Aviso ao solicitante, ao concluir a aba de Demanda, de possível duplicidade com outra solicitação. Tem dois estados: _possível duplicidade_ (modal bloqueante com até 3 itens) ou nada. Não vincula registros nem altera status; é a detecção do RF16.
_Evitar_: sugestão, aviso de duplicata, alerta de similaridade.

**Possível duplicidade**:
Estado do Alerta de duplicidade quando o topo do ranking passa o piso calibrado. A margem limita apenas os itens exibidos no modal; não cria uma faixa intermediária nem rebaixa um par idêntico.
_Evitar_: características em comum, confiança média, sugestão de duplicidade.

**Janela de conclusão**:
Período configurável (1 a 36 meses, padrão 3) em que uma solicitação concluída continua no corpus do alerta após a conclusão. Fora da janela, a solicitação é suprimida do corpus; ampliar a janela pode trazê-la de volta, sempre com reavaliação das regras de publicação.
_Evitar_: validade, retenção.

**Texto tarjado**:
Título e resumo de uma solicitação aberta ou concluída publicados no alerta depois do gate de PII. Se houver suspeita de dado pessoal, os dois campos caem para o template de fallback e o texto bruto não é publicado; somente o texto tarjado entra no índice de similaridade.
_Evitar_: texto mascarado, texto anonimizado, tarjamento parcial.

**Marcação de duplicidade**:
Ato formal do RF25 que vincula uma _Solicitação duplicada_ à _Solicitação principal_ e altera o status. Diferente do alerta, que só informa.
_Evitar_: vinculação, associação, merge.

**Solicitação duplicada**:
Solicitação marcada como duplicada no RF25, vinculada à _Solicitação principal_.
_Evitar_: duplicata, duplicado.

**Solicitação principal**:
Solicitação que representa a necessidade comum e à qual as _Solicitações duplicadas_ são vinculadas no RF25.
_Evitar_: demanda pai, protocolo pai, original.

## Análise e priorização

**Triagem**:
Avaliação inicial que verifica a aderência da solicitação ao escopo e define o caminho de tratamento.
_Evitar_: análise inicial, filtro, qualificação.

**Veredito**:
Desfecho da triagem: o Status em que a triagem deixa a solicitação. Não há lista fixa de vereditos — os Status que podem encerrar uma triagem são os que o Administrador configura para isso.
_Evitar_: resultado da triagem, decisão, status da triagem.

**Mapeamento**:
Sessão de levantamento com as áreas envolvidas na solução, com participantes, responsável designado e registro próprio.
_Evitar_: reunião, call, workshop.

**Agendamento**:
Data, horário, modalidade e meio de acesso da sessão de _Mapeamento_ com o solicitante.
_Evitar_: agenda, reunião, call.

**Análise de viabilidade**:
Etapa em que se avalia a possibilidade técnica e operacional de atender a solicitação já mapeada.
_Evitar_: estudo, benchmarking, viabilidade.

**Priorização**:
Cálculo da prioridade de uma solicitação a partir de critérios ponderados.
_Evitar_: pontuação (é o resultado da priorização), ranking, ordenação.

**Calculadora de Priorização**:
Instrumento da Triagem que transforma as Notas de critério na Priorização e na Prioridade correspondente. A Sugestão de prioridade propõe Notas para a Calculadora; não substitui a avaliação do analista.
_Evitar_: calculadora de score, pontuador, scoring.

**Critério**:
Quesito ponderado usado no cálculo da priorização, com peso ajustável.
_Evitar_: requisito, atributo, métrica.

## SLA

**Pausa**:
Suspensão do SLA de uma solicitação enquanto uma dependência externa (Solicitante ou terceiro/fornecedor) não é resolvida. Não congela a idade da solicitação.
_Evitar_: suspensão de Status, stop.

**SLA**:
Compromisso de prazo que a equipe assume para concluir uma etapa da solicitação.
É medido em horas úteis, com calendário próprio. A pausa suspende o consumo, mas
não a idade da solicitação.
_Evitar_: prazo (é o valor concreto), deadline, tempo de resposta.

**Meta de etapa**:
Prazo máximo oficial definido para uma etapa do SLA. Não é a data de criação da
solicitação nem uma promessa digitada no cadastro.
_Evitar_: meta, target, limite.

**Tempo consumido**:
Parcela da meta de etapa já decorrida em horas úteis, descontando o tempo
pausado. É cálculo do motor de SLA, não da pausa.
_Evitar_: tempo gasto, tempo decorrido.

**Tempo pausado**:
Soma dos intervalos em que o SLA ficou suspenso por dependência externa. O
backend expõe esse tempo **corrido**; a conversão para horas úteis é do motor de
SLA.
_Evitar_: tempo parado, tempo morto.

**Ciclo de etapa**:
Janela de medição de uma etapa do SLA, com início e fim. A pausa é registrada por
solicitação e recortada pela janela do ciclo ativo.
_Evitar_: rodada, período, fase.

**Idade da solicitação**:
Tempo desde a criação da solicitação. A pausa de SLA **não** congela a idade.
_Evitar_: tempo total, tempo de vida.

**Tempo por Status**:
Duração reconstruída de cada Status na linha do tempo. É métrica de fluxo, não
SLA, e não é afetada pela pausa manual de SLA.
_Evitar_: SLA, tempo de etapa.

**Backlog**:
Conjunto de solicitações elegíveis aguardando capacidade. Não é uma pausa de
SLA: o relógio da etapa não corre em Backlog por decisão do motor de SLA, não por
um registro em `sla_pauses`.
_Evitar_: fila de espera, represamento.

**Nota de critério**:
Valor inteiro de 1 a 5 atribuído a um Critério na Calculadora de Priorização. A média ponderada das Notas de critério produz a Priorização.
_Evitar_: score, pontuação, peso.

**Sinal de priorização**:
Campo ou conjunto de campos da Solicitação usado como evidência para propor a Nota de um Critério na Sugestão de prioridade. Não é um Critério e não entra diretamente na fórmula final da Priorização.
_Evitar_: campo de priorização, indicador, atributo.

**Sugestão de prioridade**:
Proposta automática de Notas de critério e da Prioridade resultante, gerada por regras determinísticas a partir dos Sinais de priorização da Solicitação, exibida durante a Triagem. É não vinculativa: só vira Prioridade quando o analista a aceita, revisa e salva na Calculadora de Priorização; não é a Prioridade, o retorno ao Solicitante nem o Veredito da Triagem.
_Evitar_: prioridade sugerida, prioridade automática, devolutiva, palpite, sugestão de IA.

## Formulário

**Formulário**:
Definição de o que uma solicitação pede, composta por blocos e campos. É administrável, e a versão semeada descreve o formulário de abertura de solicitação.
_Evitar_: formulário do legado, intake, requerimento.

**Bloco**:
Seção de um formulário, que agrupa campos sob um mesmo assunto — identificação, demanda, operacional, complementar.
_Evitar_: seção, passo, etapa.

**Campo**:
Pergunta de um bloco de formulário, com tipo, obrigatoriedade e limites. O valor preenchido é a resposta.
_Evitar_: campo do banco, coluna, atributo, input.

## Colaboração

**Pendência**:
Item que impede o avanço de uma solicitação e exige ação do solicitante ou do time. Pode pedir a correção de um campo ou apenas registrar uma observação.
_Evitar_: tarefa, item, bug, recado.

**Nota interna**:
Registro de comunicação interna sobre uma solicitação, visível apenas para o time e integrado à linha do tempo. Não é a Conversa.
_Evitar_: comentário, mensagem, observação (reservado a pendência).

**Linha do tempo**:
Sequência unificada dos acontecimentos de uma solicitação: os eventos de auditoria selecionados e as notas internas. A Conversa tem histórico próprio, entra na Auditoria, mas não na Linha do tempo.
_Evitar_: histórico, feed, atividade.

**Auditoria**:
Registro imutável do que foi criado ou alterado no sistema, com autor, momento e valor anterior e novo. O conjunto dos registros de uma solicitação é a _trilha de alteração_. A Conversa faz parte da Auditoria; o Conteúdo original de Mensagens editadas ou removidas é preservado nela.
_Evitar_: log, histórico, trilha de mudanças.

**Tentativa**:
Registro imutável de uma ação que foi recusada — por falta de permissão ou por regra de negócio. Preservado mesmo quando a ação não aconteceu. A _recusa_ é o ato; a _tentativa_ é o registro dele. O conjunto é a _trilha de tentativas_.
_Evitar_: erro, negação, log.

## Conversa

**Conversa**:
Thread livre por solicitação entre o Solicitante e o Responsável, separada da Pendência e da Nota interna. Uma Conversa por solicitação; o histórico é vinculado a ela. A Conversa é auditada, mas não entra na Linha do tempo.
_Evitar_: chat, canal de conversa, mensageria.

**Mensagem**:
Intervenção escrita na Conversa, com autor, momento, texto e/ou anexos. Pode ser editada ou removida pelo autor dentro da janela; a remoção deixa uma Mensagem removida, e o Conteúdo original fica na Auditoria.
_Evitar_: comentário, recado, notificação.

**Conteúdo original**:
Texto, anexos e Referências de uma Mensagem no momento em que foi criada ou antes de uma edição/exclusão, preservados na Auditoria. A Conversa não devolve o Conteúdo original de uma Mensagem editada ou removida.
_Evitar_: versão, backup, cópia.

**Resposta do solicitante bloqueada/liberada**:
Estado da Conversa que libera ou bloqueia o envio, a edição e a exclusão do Solicitante. O histórico e o envio do Responsável continuam disponíveis; a liberação é ato do Responsável.
_Evitar_: chat bloqueado, conversa cinza, canal fechado.

**Liberação da conversa**:
Ato do Responsável de permitir a resposta do Solicitante na Conversa. O ato inverso é o bloqueio da resposta; ambos deixam marcador de sistema.
_Evitar_: desbloqueio, abertura do chat.

**Moderação da conversa**:
Ato do Responsável de remover uma Mensagem de outro autor. A moderação não edita o conteúdo alheio; deixa Mensagem removida com autor e momento da remoção, e o Conteúdo original fica na Auditoria. No Status terminal, é a única escrita permitida.
_Evitar_: censura, exclusão administrativa.

**Mensagem editada**:
Mensagem cujo texto foi alterado pelo autor dentro da janela. O Conteúdo original anterior fica na Auditoria; a Conversa mostra o texto atual e o marcador.
_Evitar_: versão, histórico de edição.

**Mensagem removida**:
Marcador que substitui o conteúdo de uma Mensagem excluída. Preserva autor, momento e quem removeu; o texto, os anexos e as Referências originais ficam na Auditoria e não são devolvidos pela Conversa.
_Evitar_: tombstone, mensagem apagada, lixo.

**Referência**:
Link `#` em uma Mensagem para um detalhe visível da própria solicitação — campo, anexo ou pendência. Não concede acesso, não notifica e não referencia outra solicitação. A Auditoria guarda a Referência como parte do Conteúdo original; o valor do alvo não é congelado.
_Evitar_: menção, link, tag.

**Leitura da conversa**:
Estado por participante que registra até onde ele leu a Conversa. Alimenta o marcador de não lidas e a Confirmação de leitura; o anônimo não tem estado persistente.
_Evitar_: visto, lido, checkpoint.

**Confirmação de entrega**:
Sinal de que a Mensagem chegou ao destinatário autenticado. O anônimo não recebe confirmação; a entrega não é auditada.
_Evitar_: recibo, delivery.

**Confirmação de leitura**:
Sinal de que o destinatário atual leu a Mensagem. Compartilha o estado da Leitura da conversa; outros leitores internos não geram confirmação. Não é auditada.
_Evitar_: recibo de leitura, visto.

## Política de SLA

**SLA**:
Medição do atendimento de uma solicitação em horas úteis, conforme as metas e o calendário da _Política de SLA_. Não é o _Prazo desejado_, a _Previsão de conclusão_ nem o tempo por _Status_.
_Evitar_: prazo de atendimento, tempo de resposta.

**Política de SLA**:
Conjunto versionado de regras de medição do atendimento: metas por _Etapa de SLA_ e _Prioridade_, habilitação de etapa, _Calendário oficial_, parâmetros de desenvolvimento e _Gatilhos de consumo_. Existe uma política global, com uma versão vigente por vez.
_Evitar_: regime de SLA, configuração de SLA.

**Versão da política**:
Estado imutável da _Política de SLA_ criado para uma alteração de meta, habilitação, calendário ou gatilho. A versão vigente é ativada explicitamente e preservada para as solicitações criadas sob ela.
_Evitar_: revisão, release, snapshot (quando usado como sinônimo de versão ativa).

**Etapa de SLA**:
Unidade estável de medição do atendimento — distribuição/atribuição, triagem, mapeamento, desenvolvimento e homologação. Não é um _Status_: vários Status podem medir a mesma etapa, e um Status pode não medir nenhuma. No texto, use o termo composto; "etapa" sozinho continua reservado como sinônimo a evitar de _Bloco_.
_Evitar_: Trecho, Fase, Estágio.

**Ciclo de SLA**:
Uma execução de uma _Etapa de SLA_ para uma solicitação, com início, meta, _Consumo_, pausas, esperas e resultado.
_Evitar_: rodada, período de medição.

**Consumo**:
Tempo transcorrido dentro do _Calendário oficial_ enquanto o relógio da etapa está ativo. Não inclui pausas, esperas, fora do expediente nem feriados.
_Evitar_: tempo gasto, tempo decorrido, idade.

**Calendário oficial**:
Conjunto de dias e intervalos em que o _Consumo_ avança, com fuso, expediente e feriados cadastrados. Pertence à _Versão da política_, não a cada solicitação.
_Evitar_: jornada, horário comercial (quando usado como sinônimo do calendário configurado).

**Pausa de SLA**:
Suspensão do _Consumo_ por uma dependência registrada. Preserva o _Ciclo de SLA_; a idade da solicitação continua.
_Evitar_: suspensão, espera, bloqueio.

**Espera**:
Período em que a solicitação aguarda priorização, carteira ou backlog. Encerra o _Ciclo de SLA_ e não consome SLA.
_Evitar_: pausa, suspensão, fila de espera.

**Gatilho de consumo**:
Limiar de _Consumo_ configurado na _Versão da política_. Em 70% é indicador visual de atenção; em 90% origina uma _Notificação_ interna ao responsável pelo ciclo; em 100% notifica o responsável e os Administradores e marca o vencimento. Não é o _Alerta de duplicidade_ nem escalonamento automático.
_Evitar_: alerta de SLA, aviso de prazo, semáforo.

**Prazo desejado**:
Data informada pelo solicitante no cadastro da solicitação. É independente da meta de SLA e nunca a substitui.
_Evitar_: prazo de SLA, deadline, SLA.

**Previsão de conclusão**:
Data estimada exibida ao solicitante, calculada a partir do calendário, das metas e do estado atual da solicitação. Não é garantia nem expõe indicadores internos.
_Evitar_: previsão de entrega, ETA, data prometida.

## Notificações e audiência

**Notificação**:
Aviso dirigido a um destinatário sobre um acontecimento de uma solicitação, exibido dentro da aplicação e com estado de leitura próprio.
_Evitar_: alerta, aviso, push, mensagem do sistema.

**Evento**:
Acontecimento do ciclo de vida de uma solicitação capaz de originar _Notificações_ — mudança de status, pendência, agendamento, designação, Mensagem da Conversa ou liberação/bloqueio da resposta.
_Evitar_: gatilho, trigger, ocorrência.

**Centro de não lidas**:
Lugar único da aplicação onde a pessoa autenticada vê suas _Notificações_ e marca as lidas.
_Evitar_: inbox, sino, painel de avisos, central de notificações.

**Matriz de audiência**:
Correspondência entre _Eventos_, destinatários e _Allowlists_.
_Evitar_: RBAC (é _Perfil_ e _Permissão_), mapa de visibilidade.

**Allowlist**:
Lista explícita dos campos que um _Payload_ pode carregar para uma audiência.
_Evitar_: whitelist, filtro de campos.

**Payload**:
Conteúdo efetivo de uma _Notificação_, já reduzido à _Allowlist_ da audiência. O Payload da Conversa é um ponteiro: nunca carrega o texto da Mensagem.
_Evitar_: corpo, dados, objeto de resposta.

**Destinatário**:
Usuário que recebe uma _Notificação_; o vínculo com a solicitação depende do _Evento_ e da audiência.
_Evitar_: usuário notificado, receptor.

**Canal**:
Mecanismo de entrega de _Notificações_. Há o canal in-app e, desde o RF31, o de e-mail — ambos consomem os mesmos _Eventos_ e a mesma _Matriz de audiência_. Não confundir com a Conversa (RF21), que é o diálogo, não o transporte.
_Evitar_: meio, adaptador de envio, canal de conversa.

**Conector**:
Instância global configurada que liga o MAAT a um _Provedor_ externo para uma finalidade (e-mail ou calendário), com credenciais, estado e última sincronização. O mecanismo em código é o adaptador, não o Conector.
_Evitar_: integração, serviço externo, plug-in.

**Provedor**:
Serviço externo ao qual um _Conector_ se liga. No e-mail, SMTP genérico configurável para Gmail, Outlook ou outro; não é um Conector por conta própria.
_Evitar_: fornecedor, servidor, plataforma externa.

**Operação durável**:
Registro criado na mesma transação do ato de domínio que representa uma entrega externa a ser feita. Vive fora da _Auditoria_ e da trilha da Solicitação, pode ficar pendente e ser reprocessada; a chamada ao provedor acontece depois do commit.
_Evitar_: outbox, fila, job, tarefa assíncrona.

**Stream**:
Canal contínuo de entrega de _Notificações_ em tempo real via Server-Sent Events (SSE). Não é o transporte da Conversa, que usa WebSocket próprio.
_Evitar_: websocket de notificação, conexão aberta, canal ao vivo.

## Acesso

**Permissão**:
Capability nomeada `recurso:ação` — o que um perfil pode fazer, como `triage:write` ou `audit:read`. A permissão é contrato; o perfil é a composição de permissões. Uma permissão nova exige código, não configuração.
_Evitar_: direito, autorização (autorização é o processo), regra.

**Posse**:
Vínculo do _Solicitante_ com a solicitação que ele abriu. Não é custódia interna: nasce ao abrir e autoriza acompanhar e responder à própria solicitação. No código, as chaves `request:track`, `pending_item:respond` e `conversation:reply` valem sobre esse vínculo em `own`; com sessão, a identidade é `requests.requester_user_id` (o e-mail da conta só vale nas linhas legadas sem vínculo), e sem sessão a porta pública usa o e-mail declarado e o protocolo. As três chaves têm custódia fixa em `own`, e responder pendência ou Conversa exige `request:track`.
_Evitar_: propriedade, ownership, dono.

**Custódia**:
Vínculo entre um usuário e uma linha que o autoriza a agir sobre ela. Uma permissão é `global` (não depende da linha) ou `custodial` (só vale sobre linhas em custódia). Na matriz, a chave custodial é concedida em `assigned` (Responsável corrente) ou `all` (sem filtro de linha); `own` (posse) é exclusivo de `request:track`, `pending_item:respond` e `conversation:reply`. As fontes são o _Responsável_ corrente (`requests.professional_id` via `details_professional.user_id`); para as ações comuns (`request:read`, `request:write`, `request:status_change`, `internal_note:*`, `audit:read` e `queue:*`) e para a Conversa durante o mapeamento, o Responsável do mapeamento corrente também conta; `mapping:*` é exclusivo do mapeamento corrente; e, para `request:track`, `pending_item:respond` e `conversation:reply`, a conta do Solicitante (`requests.requester_user_id`, com o e-mail apenas nas linhas legadas sem vínculo). Os snapshots de triagem e de mapeamento não concedem acesso.
_Evitar_: escopo, abrangência, alcance, dono, ownership.

**Atribuibilidade (atribuível)**:
Propriedade do perfil cujos usuários podem ser escolhidos como _Responsável_ e conseguem trabalhar na solicitação. O predicado é derivado das chaves de leitura e escrita da etapa; a participação no pool é uma flag explícita. Não se confunde com `request:assign`, que é a permissão de escolher o Responsável.
_Evitar_: elegível, selecionável, disponível.

**Extensão de profissional**:
Registro 1:1 com a conta que serve de âncora persistida da designação de _Responsável_. Sua provisão depende de o Perfil estar ativo e ter uma flag `is_assignable_*`; não depende do predicado de chaves de trabalho. Nasce com a conta e recebe backfill ao ligar a flag ou ao mover a conta. O diretório e a designação exigem, além da extensão, conta e Perfil ativos e a _Atribuibilidade_ completa (flag + predicado).
_Evitar_: cadastro de analista, dados profissionais.

**Perfil**:
Conjunto de permissões atribuído a um usuário. Os cinco perfis base — _Solicitante_, _Analista_, _Visualizador_, _Administrador_ e _Admin Root_ — são semeados com a matriz de referência. O _Solicitante_ base tem as quatro chaves de autoatendimento (`request:create`, `request:track`, `pending_item:respond` e `conversation:reply`) e nenhuma chave interna. Perfis customizados são compostos das mesmas permissões por quem tem `profile:manage`; o cliente cria perfis, não capabilities. O _Solicitante_ descreve um ator externo e não ocupa a hierarquia interna.
_Evitar_: papel, cargo, função, role.

**Referência de Perfil**:
Par `{ id, name }` que aponta para um Perfil. `id` é `String(profiles.profile_id)`, a identidade estável usada em URLs e payloads (`profileId`); `name` é o rótulo de exibição, mutável. Em snapshot histórico de Nota interna ou auditoria, o par é congelado; quando só o nome foi registrado, `id` é `null` e nunca é inferido. Nome e ID não autorizam — a decisão é por Permissões e Custódia.
_Evitar_: role, nome do perfil como identificador.

**Admin Root**:
Perfil raiz do sistema, identificado por `is_root` e único: existe no máximo uma conta com ele, criada apenas pelo seed, sem auto-registro nem promoção pela API e fora das rotas administrativas. Tem todas as permissões, gerencia qualquer conta — inclusive de autoridade igual — e é o único que edita o perfil Admin Root.
_Evitar_: super-admin, root, administrador mestre.

**Autoridade de conta**:
Conjunto de pares chave+vínculo de um Perfil, base da matriz de contas. Um Perfil é estritamente abaixo de outro quando todo par do alvo está contido no conjunto do ator e os conjuntos diferem; a contenção respeita a _Custódia_ (`all` contém `assigned`; `assigned` não contém `all`; `own` só igual a `own`) e as flags `is_assignable_*` ficam fora da comparação. O _Admin Root_ é a exceção: gerencia qualquer conta, exceto as do próprio Perfil.
_Evitar_: hierarquia de perfis, nível, ranking, poder.

**Responsável**:
Pessoa designada para conduzir a triagem ou o mapeamento de uma solicitação. O vínculo com a solicitação é a _Custódia_; a propriedade do perfil de poder receber essa designação é a _Atribuibilidade_. Quem criou a solicitação não pode ser o _Responsável_ dela (`assignee_is_requester`): o vínculo de posse não se acumula com o de custódia.
_Evitar_: analista (é o perfil, não o vínculo), dono, responsável técnico.

**Designação**:
Ato do administrador de escolher o _Responsável_ de uma solicitação ou de um _Mapeamento_.
_Evitar_: atribuição, alocação, assign.

**Modo de acesso**:
Configuração que determina se a abertura de solicitação exige autenticação ou está liberada ao público.
_Evitar_: modo de portal, visibilidade, tipo de acesso.

**Sessão autenticada**:
Vínculo entre um navegador e uma conta, criado no login e transportado pelo cookie `session_id` (JWT). É identificada pelo claim `sid`, que separa janelas de inatividade; não se confunde com a sessão de levantamento do _Mapeamento_.
_Evitar_: sessão (sozinho, quando ambíguo), login, token.

**Inatividade da sessão**:
Tempo desde a última atividade do usuário na _Sessão autenticada_. O servidor impõe uma janela deslizante; SSE e leituras de notificações não contam como atividade.
_Evitar_: timeout de login, expiração do token.

**Aparência**:
Conjunto de cores e estilos que o portal apresenta. Há mais de uma; duas são vigentes ao mesmo tempo, uma para o slot claro e outra para o slot escuro, e o solicitante escolhe entre as oferecidas.
_Evitar_: tema, theme, skin, paleta.
