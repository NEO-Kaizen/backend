# Motor de Permissões: catálogo em código e concessões em tabela

**Status:** aceito — 19/11/2026

O acesso do portal deixa de ser decidido pelo nome do Perfil e passa a ser
decidido pela Permissão `recurso:ação` (§ `docs/rbac.md`). As chaves vivem
num módulo de domínio puro (`src/shared/catalog/permissionCatalog.ts`), que
descreve ordem de referência, tipo de custódia, vínculos aceitos, dependências,
posse fixa e predicados de Atribuibilidade. A composição de cada Perfil —
quais chaves e em que vínculo — vive no banco, na tabela `profile_permissions`
(Perfil × chave × vínculo, única por Perfil + chave). A migration de dados dos
perfis base e a sessão (`GET /auth/me`) consomem o catálogo; não existe cópia
paralela das chaves.

## Alternativas consideradas

- **Catálogo inteiramente no banco:** permitiria criar chaves sem deploy, mas a
  chave é contrato — uma chave nova exige ponto de verificação no serviço e
  affordance na interface. Chave criada por configuração viraria permissão
  silenciosa sem efeito.
- **Composição em código (sem tabela):** simples, mas impediria perfis
  customizados e edição pela interface, que é o objetivo do RBAC configurável.

## Consequências

- Chave nova é sempre mudança de código, nunca configuração; a suíte contratual
  futura aponta direto para as funções puras do catálogo.
- A migration de dados dos perfis base **regrava** marca, flags e vínculos ao
  estado de referência uma única vez por banco (upsert por Perfil + chave).
  Como migrations não são reexecutadas, edições posteriores de composição não
  são revertidas por ela. Concessões existentes fora da matriz de referência
  não são removidas (os padrões pedem não apagar dados fora do escopo); a
  composição exata vale para o que a matriz descreve.
- O CHECK do banco cobre apenas o domínio do vínculo (`global`, `own`,
  `assigned`, `all`); a validade das chaves é do catálogo em código.
