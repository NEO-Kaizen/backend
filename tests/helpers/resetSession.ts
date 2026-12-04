import { beforeEach } from "vitest";
import { clearSessions } from "../../src/modules/auth/auth.session.ts";

// A atividade de sessão vive no processo; cada caso começa com o store limpo
// para não herdar janelas de testes anteriores.
beforeEach(() => {
  clearSessions();
});
