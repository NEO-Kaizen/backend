# Conversa fora da auditoria

**Status:** aceito — 01/12/2026

O RF21 permite editar e excluir Mensagens da Conversa. O sistema trata toda
criação e alteração como Auditoria, mas a Conversa é um canal de comunicação, não
um registro probatório. Decidimos que a Conversa **não entra na trilha de
auditoria**: edição e exclusão deixam apenas um marcador, e o conteúdo original e
os anexos removidos não são preservados.

## Contexto

- A Conversa é uma thread livre entre Solicitante e Responsável, separada da
  Pendência e da Nota interna.
- O RF21 pede edição e exclusão; o critério de aceite fala em histórico
  persistido.
- A alternativa de manter o original na auditoria foi descartada: o cliente
  decidiu que a aba dedicada de auditoria da Conversa está fora do escopo.
- A Auditoria existente é imutável e usada para rastrear mudanças de solicitação,
  triagem, mapeamento, pendências, contas e configuração; misturar conversa
  ampliaria a exposição de PII e de conteúdo livre.

## Decisão

- A Conversa não grava eventos em `audit_history` e não é lida por `audit:read`.
- A exclusão é lógica: a Mensagem vira **Mensagem removida**, com autor, momento
  e quem removeu; texto e anexos são descartados.
- A edição mostra o marcador “editada”; o conteúdo anterior não é preservado.
- O histórico da Conversa é o das Mensagens atuais e dos marcadores; não há
  recuperação de versão anterior.
- A moderação do Responsável remove a Mensagem de outro autor, com o mesmo
  marcador, inclusive no Status terminal.

## Alternativas consideradas

- **Auditar toda Mensagem**: preservaria o original, mas o cliente decidiu que a
  aba de auditoria da Conversa está fora do escopo e que a edição/exclusão deve
  remover o conteúdo.
- **Auditar só edição e exclusão**: daria rastreabilidade sem expor toda a
  conversa, mas ainda exigiria uma tela de auditoria da Conversa e preservaria
  conteúdo que o cliente quer removível.
- **Exclusão física sem marcador**: reduziria a exposição, mas apagaria até o
  fato de a Mensagem ter existido; o marcador é o mínimo para a leitura do
  histórico.

## Consequências

- “Histórico persistido” significa Mensagens atuais + marcadores; o conteúdo
  removido não é recuperável.
- Não há prova do texto original para disputas, denúncias ou auditoria interna.
  O marcador registra autor, momento e quem removeu.
- A decisão é difícil de reverter: uma exigência futura de auditoria da Conversa
  não recupera o que já foi removido.
- A Conversa pode atender pedidos de exclusão de conteúdo sem manter cópia em
  auditoria.
