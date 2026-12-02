# Bootstrap da conta Admin Root no boot

**Status:** aceito — 01/12/2026

O Perfil Admin Root é criado pela migration de dados dos perfis base, mas a
conta única não pode depender de `seed:run`: o deploy aplica apenas
`migrate:latest`, e nenhuma rota cria, promove ou designa a conta Admin Root
(contrato § 4.2). Sem um bootstrap no ambiente, staging e produção ficariam com
o Perfil Root e `users = 0`, deixando as operações root-only sem dono.

## Decisão

`ensureAdminRootAccount()` roda no boot da aplicação, antes de o servidor
começar a receber tráfego, e garante a conta a partir de
`ADMIN_ROOT_EMAIL`/`ADMIN_ROOT_PASSWORD`/`ADMIN_ROOT_NAME`:

- sem as credenciais, apenas avisa e segue;
- se já existe conta com Perfil `is_root`, não sobrescreve;
- se o e-mail já pertence a outra conta, avisa e não promove;
- se o Perfil Root não existe, falha alto (a migration deveria tê-lo criado);
- a corrida entre instâncias é resolvida pelo trigger `trg_users_single_root`;
- a conta nasce com `must_change_password`.

O contrato deixa de dizer “criada apenas pelo seed” e passa a dizer “criada
apenas pelo bootstrap de ambiente, nunca por rota”.

## Alternativas consideradas

- **Rodar o seed 015 no deploy:** exigiria enviar `seeds` e `src` no artefato
  (a seed importa código-fonte) e acoplaria a criação de uma conta privilegiada
  ao passo de seed, que não é executado no deploy atual.
- **Migration lendo `ADMIN_ROOT_*`:** tornaria a migration dependente de
  ambiente e segredo, contra o princípio de migrations determinísticas; a conta
  seria criada em qualquer banco que recebesse a migration com as variáveis
  presentes.
- **CLI executado pelo deploy:** é viável, mas exige mudança no `deploy.sh` e
  um passo operacional extra. O boot já é o ponto em que a aplicação confirma
  que as migrations foram aplicadas.
- **UPDATE SQL manual:** resolve um ambiente, mas não é reproduzível, não passa
  pelo hash de senha e deixa a criação da conta fora do contrato.

## Consequências

- A conta Admin Root existe após o primeiro boot com as variáveis configuradas,
  em qualquer ambiente, sem depender de seed.
- O boot executa uma leitura e, na primeira vez, um INSERT; a operação é
  idempotente e não roda em ambientes sem `ADMIN_ROOT_EMAIL`/`ADMIN_ROOT_PASSWORD`.
- A conta continua fora das rotas administrativas e não pode ser promovida,
  desativada ou ter o perfil trocado pela API.
- A senha configurada é usada apenas na criação; trocas posteriores não são
  sobrescritas pelo bootstrap.
