import { beforeEach } from "vitest";

// A atividade de sessão vive no processo; cada caso começa com o store limpo
// para não herdar janelas de testes anteriores. O import é dinâmico para não
// carregar `auth.session.ts` (e, por tabela, o repository de autenticação)
// antes dos mocks de banco de cada arquivo de teste serem registrados.
beforeEach(async () => {
  const { clearSessions } = await import("../../src/modules/auth/auth.session.ts");
  clearSessions();
});
