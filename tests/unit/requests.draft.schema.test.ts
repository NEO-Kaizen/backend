import { describe, expect, it } from "vitest";
import {
  requestDraftPayloadSchema,
  saveRequestDraftSchema,
} from "../../src/modules/requests/requests.schema.ts";
import { makeRequestDraftPayload } from "../helpers/factories.ts";

describe("requestDraftPayloadSchema", () => {
  it("aceita o rascunho com os campos vazios do formulário do frontend", () => {
    const draft = makeRequestDraftPayload();

    const parsed = saveRequestDraftSchema.safeParse({ draft });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.draft).toEqual(draft);
    }
  });

  it("aceita rascunho preenchido com respostas Sim/Não, enums e anexos", () => {
    const draft = makeRequestDraftPayload({
      identification: {
        fullName: "Maria Silva",
        corporateEmail: "maria@empresa.com.br",
        area: "Operações",
        department: "Atendimento",
        manager: "João Souza",
        additionalContact: "11 99999-0000",
      },
      demand: {
        title: "Automatizar triagem",
        category: "Automação",
        processName: "Triagem de chamados",
        requestType: "Melhoria",
        description: "Descrição",
        problem: "Processo manual",
        justification: "Reduzir retrabalho",
        expectedResult: "Triagem automática",
      },
      operational: {
        processDescription: "Descrição do processo",
        processSteps: "Passo 1",
        systemsUsed: "Sistema interno",
        executionFrequency: "Diária",
        volumetry: "100",
        peopleInvolved: "2",
        averageExecutionTime: "30 minutos",
        monthlyEffortHours: "10",
        hasManualControls: "Sim",
        hasManualControlsDetail: "Planilha compartilhada",
        mainRisks: "Erro humano",
        clientImpact: "Baixo",
        operationalImpact: "Médio",
        desiredDeadline: "2026-12-31",
        perceivedCriticality: "Média",
      },
      complementary: {
        hasProcessDocumentation: "Sim",
        hasProcessDocumentationDetail: "Manual interno",
        hasSimilarSolution: "Não",
        hasSimilarSolutionDetail: "",
        dependsOnOtherAreas: "Sim",
        dependsOnOtherAreasDetail: "Financeiro",
        handlesRestrictedInfo: "Não",
        handlesRestrictedInfoDetail: "",
        additionalNotes: "Observação",
        files: [
          {
            id: "file-1",
            fileName: "manual.pdf",
            mimeType: "application/pdf",
            sizeBytes: 1024,
          },
        ],
        preferredSchedule: ["2026-12-31T09:00", ""],
      },
      currentStep: 4,
      completedSteps: [1, 2, 3],
      visitedSteps: [1, 2, 3, 4],
    });

    const parsed = requestDraftPayloadSchema.safeParse(draft);

    expect(parsed.success).toBe(true);
  });

  it("recusa campos do formulário real ausentes e campos inventados (strict)", () => {
    const draft = makeRequestDraftPayload();
    const { hasManualControlsDetail: _ignored, ...operationalWithoutDetail } = draft.operational;

    expect(
      requestDraftPayloadSchema.safeParse({ ...draft, operational: operationalWithoutDetail })
        .success,
    ).toBe(false);

    const complementaryWithLegacyFields = {
      ...draft.complementary,
      expectedGain: "Economia de tempo",
      hasExistingSolution: "Não",
      relatedLinks: "",
      additionalInfo: "",
    };
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        complementary: complementaryWithLegacyFields,
      }).success,
    ).toBe(false);
  });

  it("recusa valores fora dos enums de criticidade, impacto e Sim/Não", () => {
    const draft = makeRequestDraftPayload();

    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        operational: { ...draft.operational, perceivedCriticality: "Urgente" },
      }).success,
    ).toBe(false);
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        operational: { ...draft.operational, operationalImpact: "Gigante" },
      }).success,
    ).toBe(false);
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        operational: { ...draft.operational, hasManualControls: "Talvez" },
      }).success,
    ).toBe(false);
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        complementary: { ...draft.complementary, hasSimilarSolution: "Talvez" },
      }).success,
    ).toBe(false);
  });

  it("recusa versão, passos, listas e limites fora do contrato", () => {
    const draft = makeRequestDraftPayload();

    expect(requestDraftPayloadSchema.safeParse({ ...draft, version: 2 }).success).toBe(false);
    expect(requestDraftPayloadSchema.safeParse({ ...draft, currentStep: 0 }).success).toBe(false);
    expect(requestDraftPayloadSchema.safeParse({ ...draft, currentStep: 5 }).success).toBe(false);
    expect(requestDraftPayloadSchema.safeParse({ ...draft, completedSteps: [5] }).success).toBe(
      false,
    );
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        complementary: {
          ...draft.complementary,
          preferredSchedule: ["a", "b", "c", "d"],
        },
      }).success,
    ).toBe(false);
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        demand: { ...draft.demand, title: "x".repeat(151) },
      }).success,
    ).toBe(false);
    expect(
      requestDraftPayloadSchema.safeParse({
        ...draft,
        complementary: {
          ...draft.complementary,
          files: [
            { id: "1", fileName: "a.pdf", mimeType: "application/pdf", sizeBytes: 1, file: {} },
          ],
        },
      }).success,
    ).toBe(false);
  });

  it("recusa chaves desconhecidas no envelope do PUT", () => {
    const draft = makeRequestDraftPayload();

    expect(saveRequestDraftSchema.safeParse({ draft, extra: true }).success).toBe(false);
    expect(saveRequestDraftSchema.safeParse({}).success).toBe(false);
  });
});
