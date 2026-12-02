# Migrations de dados sem rollback de dados

**Status:** aceito — 25/11/2026

`CODING_STANDARDS.md` §6.3 pede `down` reversível em toda migration. As
migrations de dados do RBAC —
`20261125120000_backfill_rbac_dependencies.js`,
`20261125120100_remove_form_permission_grants.js`,
`20261127120000_remove_analyst_assign_grant.js`,
`20261128120000_remove_analyst_audit_grant.js` e
`20261201120000_apply_base_profiles.js` — têm `down` no-op deliberado, e esta é
a exceção registrada.

O backfill concede as dependências novas (`request:create` → `request:track`,
`request:assign` → `assignee_directory:read`, `user:manage` → `profile:read`)
a Perfis que já existiam. Sem uma tabela de log, a linha não diz se a concessão
nasceu nesta migration ou se já era legítima: um `down` que apagasse os pares
poderia remover `request:track` de um Perfil que sempre o teve. A remoção das
chaves `form:read`/`form:manage`, de `request:assign` e de `audit:read` segue a
mesma lógica — o estado anterior era exatamente o que a migration descarta, e
não há como reconstruí-lo sem inventar concessões.

A `20261201120000_apply_base_profiles.js` cria a matriz obrigatória dos cinco
perfis base. Um `down` que apagasse essas concessões deixaria todos os perfis
sem acesso e não distinguiria o que a migration criou do que já existia.

## Alternativas consideradas

- **Tabela de log permanente:** distinguiria o que cada migration inseriu, mas
  cria estrutura de longa duração para um evento único; a auditoria de release
  cobre o registro.
- **`down` heurístico (apagar dependências de quem tem a chave principal):**
  reversível na forma, incorreto no conteúdo — quebraria Perfis legítimos.
- **Não migrar e exigir recomposição manual:** deixa o login e `/auth/me`
  quebrados até a intervenção, porque `buildEffectivePermissions` falha alto
  para dependência ausente e para chave fora do catálogo.

## Consequências

- O `down` das migrations de dados não desfaz dados; reverter o código exige
  recompôr as concessões manualmente, se necessário. O cabeçalho de cada
  arquivo repete a justificativa.
- As migrations rodam **antes** de a aplicação nova receber tráfego; a ordem
  está em `docs/database/authentication-persistence.md`.
- O aceite da entrega registra a exceção e a mudança de dados no PR e na nota
  de release.
