import { describe, expect, it } from "vitest";
import {
  montarGradeDeStatus,
  type LinhaDeStatusFisica,
} from "../../src/modules/queue/queueSla.operational.ts";
import type { Referencia } from "../../src/modules/sla/engine/contracts/foundation.ts";

const corte: Referencia = {
  origem: "statuses",
  revisao: "1",
  asOf: Date.UTC(2030, 0, 10, 12),
  precisao: "ms",
  fusoDeclarado: "America/Sao_Paulo",
};

const linhas: LinhaDeStatusFisica[] = [
  {
    status_id: 1,
    name: "Solicitação enviada",
    stage_id: 1,
    next_stage_id: 2,
    sla_mode: "consume",
    is_terminal: false,
    is_active: true,
    stage_key: "assignment",
  },
  {
    status_id: 4,
    name: "Pendente de informações",
    stage_id: null,
    next_stage_id: null,
    sla_mode: "pause",
    is_terminal: false,
    is_active: true,
    stage_key: null,
  },
  {
    status_id: 16,
    name: "Concluído",
    stage_id: null,
    next_stage_id: null,
    sla_mode: "close_terminal",
    is_terminal: true,
    is_active: true,
    stage_key: null,
  },
];

describe("grade operacional de Status", () => {
  it("preserva o catálogo físico, a vigência e a revisão lida", () => {
    const grade = montarGradeDeStatus(linhas, corte, "1");
    expect(grade).toBeDefined();
    expect(grade!.identidade).toBe("grade:statuses:3:16");
    expect(grade!.referencia).toEqual(corte);
    expect(grade!.conteudo.versao).toBe("1");
    expect(grade!.conteudo.catalogo).toMatchObject({
      estado: "presente",
      grade: "statuses:3:16",
    });
    expect(grade!.conteudo.catalogo.linhas[0]).toMatchObject({
      identidade: "statuses:1",
      conteudo: {
        status: "1",
        etapa: "assignment",
        nextStageId: 2,
        modoTemporal: "consume",
        inicio: { instante: 0, incluido: true },
        fim: { instante: corte.asOf, incluido: false },
      },
    });
    expect(grade!.conteudo.modos.grade[1]).toMatchObject({
      status: "4",
      modo: "pause",
      vigencia: { inicio: 0, fim: corte.asOf },
      terminalidade: "nao-terminal",
    });
    expect(grade!.conteudo.modos.grade[2]).toMatchObject({
      status: "16",
      modo: "close_terminal",
      terminalidade: "terminal",
    });
    expect(grade!.conteudo.modos.completudeDaGrade).toBe("comprovada");
  });

  it("não inventa grade sem linhas físicas", () => {
    expect(montarGradeDeStatus([], corte, "1")).toBeUndefined();
  });
});
