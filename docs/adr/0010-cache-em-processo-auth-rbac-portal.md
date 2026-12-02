# Cache em processo para autenticação, RBAC e configuração do portal

**Status:** aceito — 02/12/2026

O backend lia o estado de autenticação em toda request, as concessões do Perfil
em toda rota com gate e a configuração do portal em cinco queries por chamada.
Decidimos introduzir um **cache TTL em processo**, com invalidação explícita
depois do commit, sem Redis e sem tabela de blacklist.

## Contexto

- A implantação é de **um processo por ambiente**: `neo-backend.service` e
  `neo-backend-staging.service`, cada um com seu banco.
- O RBAC lê `profile_permissions` por Perfil; a composição é estática e muda
  apenas por `PATCH /profiles`.
- `is_active`, `must_change_password` e `password_changed_at` são controles de
  revogação; qualquer cache precisa de uma janela curta e invalidação nas
  escritas.
- A custódia de linha continua sendo resolvida por operação: ela depende de
  `requests`/`mappings` e não pode ser cacheada sem perder a semântica do
  contrato.

## Decisão

- `src/shared/cache/ttlCache.ts`: `Map` em processo com `getOrLoad`, TTL,
  single-flight, `invalidate`, `invalidatePrefix` e `clear`. Uma invalidação
  avança a época e impede que uma carga em andamento grave resultado velho.
- `auth:user:<id>` guarda o estado de autenticação por **15s**. Toda escrita de
  conta (`changeUserStatus`, `updateUser`, `updateMyProfile`, `changePassword`,
  `resetPassword`) invalida a chave; o login também invalida para não comparar o
  token novo com um `password_changed_at` velho.
- `rbac:profile:<id>` guarda a lista efetiva de Permissões por **5min**. É a
  chave certa porque a composição pertence ao Perfil: editar um Perfil invalida
  uma entrada e vale para todos os usuários dele. A custódia da linha não é
  cacheada.
- `portal:mode` e `portal:config` guardam o modo de abertura e a projeção
  pública por **5min**; todo `PATCH /portal-config/*` invalida as duas chaves.
- Invalidação acontece **depois** do commit da transação, nunca dentro dela.
- `GET /auth/me` passa a usar as mesmas entradas cacheadas de auth e RBAC.
- Os call sites continuam atrás de uma interface pequena: trocar por Redis é
  substituir a instância de `TtlCache`, não reescrever os módulos.

## Alternativas consideradas

- **Sem cache**: simples, mas mantém a leitura por request e as cinco queries
  do portal em todas as chamadas.
- **Redis compartilhado**: só compensa com mais de um processo. Adiciona
  serviço, provisionamento, `.env`, CI/testes e um novo modo de falha sem ganho
  de correção na implantação atual.
- **Tabela de blacklist**: checar a blacklist no banco trocaria uma leitura por
  outra; a invalidação explícita por chave é o mesmo mecanismo sem o custo.
- **Cache por usuário das Permissões**: um Perfil tem N usuários; invalidar por
  usuário exigiria enumerar as contas do Perfil a cada edição.

## Consequências

- Na mesma instância, desativação, troca de Perfil, troca de senha e edição de
  Permissões valem na requisição seguinte.
- Mudanças feitas fora do processo (SQL manual, outro serviço) ficam limitadas
  pelo TTL: até 15s para autenticação e até 5min para Permissões/portal.
- Reiniciar o processo esvazia o cache; a primeira request por chave paga a
  leitura original.
- `CACHE_ENABLED=false` desliga o cache sem mudar os call sites. Os testes
  limpam as entradas entre casos com `clearAllCaches`.
- Se houver mais de um processo no futuro, o adaptador precisa ser compartilhado
  (Redis ou `LISTEN/NOTIFY`) para que a invalidação alcance todas as instâncias.
