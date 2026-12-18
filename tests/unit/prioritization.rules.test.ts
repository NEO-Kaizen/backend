import { describe, expect, it } from "vitest";
import { makeCriteria } from "../helpers/factories.ts";
import type { PrioritySuggestionSignals } from "../../src/shared/types/prioritization.ts";
import {
  JUSTIFICATION,
  RULES_VERSION,
  buildPrioritySuggestion,
  buildJustification,
  convertDeadline,
  convertDependsOnOtherAreas,
  convertDuration,
  convertEffort,
  convertFrequency,
  convertImpact,
  convertManualControls,
  convertPeople,
  convertRequestType,
  convertVolume,
  convertMainRisks,
  convertClientImpact,
  convertJustification,
  convertPreliminaryComplexity,
  convertRegulatoryRisks,
  convertOtherAreasDetail,
  convertProcessSteps,
  convertSystemsUsed,
} from "../../src/modules/prioritization/prioritization.rules.ts";

const TODAY = "2026-01-01";

const DEFAULT = { score: 3, isDefault: true };

const CRITERION_IDS = [
  "impacto_operacional",
  "risco_operacional",
  "urgencia",
  "volumetria",
  "esforco_manual",
  "impacto_cliente",
  "prazo_regulatorio",
  "areas_impactadas",
  "alinhamento_estrategico",
  "complexidade_estimada",
] as const;

describe("prioritization.rules — conversões dos Sinais estruturados", () => {
  it.each([
    ["Baixo", 1],
    ["Baixa", 1],
    ["Médio", 2],
    ["Média", 2],
    ["Alto", 4],
    ["Alta", 4],
    ["Crítico", 5],
    ["Crítica", 5],
  ])("impacto/criticidade %s vira Nota %i", (value, score) => {
    expect(convertImpact(value)).toEqual({ score, isDefault: false });
  });

  it("impacto/criticidade ausente ou inválido vira Nota padrão", () => {
    expect(convertImpact(null)).toEqual(DEFAULT);
    expect(convertImpact("Altíssimo")).toEqual(DEFAULT);
  });

  it("controles manuais: ausência de controles eleva a Nota", () => {
    expect(convertManualControls(false)).toEqual({ score: 5, isDefault: false });
    expect(convertManualControls(true)).toEqual({ score: 2, isDefault: false });
    expect(convertManualControls(null)).toEqual(DEFAULT);
  });

  it("prazo desejado converte a distância em dias", () => {
    expect(convertDeadline("2025-12-01", TODAY)).toEqual({ score: 5, isDefault: false });
    expect(convertDeadline("2026-01-01", TODAY)).toEqual({ score: 5, isDefault: false });
    expect(convertDeadline("2026-01-08", TODAY)).toEqual({ score: 5, isDefault: false });
    expect(convertDeadline("2026-01-09", TODAY)).toEqual({ score: 4, isDefault: false });
    expect(convertDeadline("2026-01-31", TODAY)).toEqual({ score: 4, isDefault: false });
    expect(convertDeadline("2026-02-01", TODAY)).toEqual({ score: 3, isDefault: false });
    expect(convertDeadline("2026-04-01", TODAY)).toEqual({ score: 3, isDefault: false });
    expect(convertDeadline("2026-04-02", TODAY)).toEqual({ score: 2, isDefault: false });
    expect(convertDeadline("2026-06-30", TODAY)).toEqual({ score: 2, isDefault: false });
    expect(convertDeadline("2026-07-01", TODAY)).toEqual({ score: 1, isDefault: false });
    expect(convertDeadline(null, TODAY)).toEqual(DEFAULT);
    expect(convertDeadline("data inválida", TODAY)).toEqual(DEFAULT);
  });

  it.each([
    ["Diária", 5],
    ["diario", 5],
    ["Semanal", 4],
    ["Por Demanda", 3],
    ["Mensal", 2],
  ])("frequência %s vira Nota %i", (value, score) => {
    expect(convertFrequency(value)).toEqual({ score, isDefault: false });
  });

  it("frequência ausente ou desconhecida vira Nota padrão", () => {
    expect(convertFrequency(null)).toEqual(DEFAULT);
    expect(convertFrequency("Eventual")).toEqual(DEFAULT);
  });

  it.each([
    ["10", 1],
    ["11", 2],
    ["100", 2],
    ["101", 3],
    ["500", 3],
    ["501", 4],
    ["1.000", 4],
    ["1.001", 5],
  ])("volume %s vira Nota %i", (value, score) => {
    expect(convertVolume(value)).toEqual({ score, isDefault: false });
  });

  it("volume sem número vira Nota padrão", () => {
    expect(convertVolume("muitos lançamentos")).toEqual(DEFAULT);
    expect(convertVolume(null)).toEqual(DEFAULT);
  });

  it.each([
    [1, 1],
    [2, 2],
    [5, 2],
    [6, 3],
    [10, 3],
    [11, 4],
    [20, 4],
    [21, 5],
  ])("pessoas %i vira Nota %i", (value, score) => {
    expect(convertPeople(value)).toEqual({ score, isDefault: false });
  });

  it("pessoas ausente ou inválido vira Nota padrão", () => {
    expect(convertPeople(null)).toEqual(DEFAULT);
    expect(convertPeople(0)).toEqual(DEFAULT);
  });

  it.each([
    [9.99, 1],
    [9.995, 1],
    [10, 2],
    [40, 2],
    [40.01, 3],
    [80, 3],
    [80.01, 4],
    [160, 4],
    [160.01, 5],
  ])("esforço mensal %f vira Nota %i", (value, score) => {
    expect(convertEffort(value)).toEqual({ score, isDefault: false });
  });

  it("esforço mensal ausente ou inválido vira Nota padrão", () => {
    expect(convertEffort(null)).toEqual(DEFAULT);
    expect(convertEffort(Number.NaN)).toEqual(DEFAULT);
  });

  it.each([
    ["15 minutos", 1],
    ["16min", 2],
    ["1 hora", 2],
    ["61 minutos", 3],
    ["2h", 3],
    ["4 horas", 3],
    ["8h", 4],
    ["481 minutos", 5],
    ["1 dia", 5],
    ["1h30min", 3],
    ["2h15min", 3],
  ])("duração %s vira Nota %i", (value, score) => {
    expect(convertDuration(value)).toEqual({ score, isDefault: false });
  });

  it("duração não parseável vira Nota padrão", () => {
    expect(convertDuration("rápido")).toEqual(DEFAULT);
    expect(convertDuration(null)).toEqual(DEFAULT);
  });

  it("dependência de outras áreas: sim eleva, não reduz", () => {
    expect(convertDependsOnOtherAreas(true)).toEqual({ score: 5, isDefault: false });
    expect(convertDependsOnOtherAreas(false)).toEqual({ score: 1, isDefault: false });
    expect(convertDependsOnOtherAreas(null)).toEqual(DEFAULT);
  });

  it.each([
    ["Melhoria", 4],
    ["Automação", 3],
    ["Manutenção", 2],
  ])("tipo de solicitação %s vira Nota %i", (value, score) => {
    expect(convertRequestType(value)).toEqual({ score, isDefault: false });
  });

  it("tipo de solicitação desconhecido vira Nota padrão", () => {
    expect(convertRequestType("Nova Demanda")).toEqual(DEFAULT);
    expect(convertRequestType(null)).toEqual(DEFAULT);
  });
});

describe("prioritization.rules — conversões dos Sinais de texto", () => {
  const DEFAULT = { score: 3, isDefault: true };

  it("risco: texto vazio vira padrão; texto com grupos sobe até 5", () => {
    expect(convertMainRisks(null)).toEqual(DEFAULT);
    expect(convertMainRisks("")).toEqual(DEFAULT);
    expect(convertMainRisks("   ")).toEqual(DEFAULT);
    expect(convertMainRisks("erro de integração")).toEqual({ score: 4, isDefault: false });
    expect(convertMainRisks("erro de integração e vazamento de dados")).toEqual({
      score: 5,
      isDefault: false,
    });
    expect(convertMainRisks("texto sem grupo reconhecido")).toEqual({ score: 3, isDefault: false });
  });

  it("risco regulatório: apenas grupos regulatórios contam", () => {
    expect(convertRegulatoryRisks(null)).toEqual(DEFAULT);
    expect(convertRegulatoryRisks("")).toEqual(DEFAULT);
    expect(convertRegulatoryRisks("lgpd e compliance")).toEqual({ score: 5, isDefault: false });
    expect(convertRegulatoryRisks("erro de integração")).toEqual({ score: 3, isDefault: false });
    expect(convertRegulatoryRisks("auditoria interna")).toEqual({ score: 4, isDefault: false });
    // Variantes documentadas: plural, feminino e substantivo derivado contam.
    expect(convertRegulatoryRisks("normas internas")).toEqual({ score: 4, isDefault: false });
    expect(convertRegulatoryRisks("normativa vigente")).toEqual({ score: 4, isDefault: false });
    expect(convertRegulatoryRisks("regulamentação nova")).toEqual({ score: 4, isDefault: false });
    expect(convertRegulatoryRisks("norma regulatória")).toEqual({ score: 5, isDefault: false });
  });

  it("cliente: texto vazio vira padrão; texto com grupos sobe até 5", () => {
    expect(convertClientImpact(null)).toEqual(DEFAULT);
    expect(convertClientImpact("reputação da marca em jogo")).toEqual({
      score: 4,
      isDefault: false,
    });
    expect(convertClientImpact("cliente interno e sla de atendimento")).toEqual({
      score: 5,
      isDefault: false,
    });
  });

  it("estratégico (justificativa): texto vazio vira padrão; texto com grupos sobe até 5", () => {
    expect(convertJustification(null)).toEqual(DEFAULT);
    expect(convertJustification("inovação e transformação digital")).toEqual({
      score: 5,
      isDefault: false,
    });
    expect(convertJustification("apenas uma melhoria pontual")).toEqual({
      score: 3,
      isDefault: false,
    });
    expect(convertJustification("competitividade no mercado")).toEqual({
      score: 4,
      isDefault: false,
    });
    expect(convertJustification("liderança e otimização de custos")).toEqual({
      score: 5,
      isDefault: false,
    });
    // Substantivos derivados dos verbos da lista fechada contam no mesmo grupo.
    expect(convertJustification("criação de plataforma digital")).toEqual({
      score: 5,
      isDefault: false,
    });
    expect(convertJustification("desenvolvimento da implantação")).toEqual({
      score: 4,
      isDefault: false,
    });
  });

  it("complexidade preliminar: ausente vira padrão; texto mapeia por nível", () => {
    expect(convertPreliminaryComplexity(null)).toEqual(DEFAULT);
    expect(convertPreliminaryComplexity("")).toEqual(DEFAULT);
    expect(convertPreliminaryComplexity("baixa")).toEqual({ score: 1, isDefault: false });
    expect(convertPreliminaryComplexity("media")).toEqual({ score: 3, isDefault: false });
    expect(convertPreliminaryComplexity("alta")).toEqual({ score: 4, isDefault: false });
    expect(convertPreliminaryComplexity("critica")).toEqual({ score: 5, isDefault: false });
    expect(convertPreliminaryComplexity("texto desconhecido")).toEqual({
      score: 3,
      isDefault: false,
    });
    // Texto livre: o rótulo vale como palavra inteira dentro da frase.
    expect(convertPreliminaryComplexity("alta complexidade")).toEqual({
      score: 4,
      isDefault: false,
    });
    expect(convertPreliminaryComplexity("muito alta")).toEqual({ score: 4, isDefault: false });
    expect(convertPreliminaryComplexity("complexidade baixa")).toEqual({
      score: 1,
      isDefault: false,
    });
    // Vários rótulos no texto: vale o maior.
    expect(convertPreliminaryComplexity("baixa, mas com trecho de alta complexidade")).toEqual({
      score: 4,
      isDefault: false,
    });
  });

  it("áreas/etapas/sistemas contam itens distintos", () => {
    expect(convertOtherAreasDetail(null)).toEqual(DEFAULT);
    expect(convertOtherAreasDetail("")).toEqual(DEFAULT);
    expect(convertOtherAreasDetail("TI")).toEqual({ score: 4, isDefault: false });
    expect(convertOtherAreasDetail("TI, Financeiro, RH")).toEqual({ score: 5, isDefault: false });
    expect(convertProcessSteps("1. Receber; 2. Conferir.")).toEqual({ score: 5, isDefault: false });
    expect(convertSystemsUsed("Excel, SAP")).toEqual({ score: 5, isDefault: false });
    expect(convertSystemsUsed("texto sem itens claros")).toEqual({ score: 4, isDefault: false });
    expect(convertSystemsUsed(",,,")).toEqual({ score: 3, isDefault: false });
    expect(convertSystemsUsed("Excel.SAP")).toEqual({ score: 5, isDefault: false });
    // Ponto que não lista itens não separa: versão/decimal e abreviação contam como um item.
    expect(convertSystemsUsed("v1.2")).toEqual({ score: 4, isDefault: false });
    expect(convertSystemsUsed("Sr. Silva")).toEqual({ score: 4, isDefault: false });
    expect(convertProcessSteps("1. Receber\n2. Conferir")).toEqual({ score: 5, isDefault: false });
  });
});

describe("prioritization.rules — montagem da Sugestão de prioridade", () => {
  const signals: PrioritySuggestionSignals = {
    operationalImpact: "Alto",
    perceivedCriticality: "Média",
    hasManualControls: false,
    desiredDeadline: "2026-01-21",
    executionFrequency: "Semanal",
    approximateVolume: "500",
    peopleInvolved: 3,
    estimatedMonthlyEffort: 40,
    averageDuration: "2h",
    dependsOnOtherAreas: true,
    requestType: "Automação",
    /** Sinais de texto: nulos (sem evidência) neste conjunto de sinal. */
    mainRisks: null,
    clientImpact: null,
    justification: null,
    otherAreasDetail: null,
    processSteps: null,
    systemsUsed: null,
    preliminaryComplexity: null,
  };

  it("aplica a fórmula 10/5 sobre os Sinais estruturados disponíveis", () => {
    const suggestion = buildPrioritySuggestion(
      signals,
      makeCriteria(undefined, CRITERION_IDS),
      TODAY,
    );

    expect(suggestion.rulesVersion).toBe(RULES_VERSION);
    expect(suggestion.notes).toEqual({
      impacto_operacional: 3,
      risco_operacional: 5,
      urgencia: 4,
      volumetria: 3,
      esforco_manual: 2,
      impacto_cliente: 4,
      prazo_regulatorio: 4,
      areas_impactadas: 5,
      alinhamento_estrategico: 3,
      complexidade_estimada: 3,
    });
  });

  it("marca como padrão o Critério sem nenhum Sinal e o Sinal de texto ainda neutro", () => {
    const suggestion = buildPrioritySuggestion(
      { ...signals, dependsOnOtherAreas: null },
      makeCriteria(undefined, CRITERION_IDS),
      TODAY,
    );

    const complexidade = suggestion.criteria.find((row) => row.id === "complexidade_estimada");
    expect(complexidade).toMatchObject({ note: 3, isDefault: true });
    expect(complexidade?.sources).toEqual([
      { field: "preliminaryComplexity", weight: 10, score: 3, isDefault: true },
      { field: "processSteps", weight: 5, score: 3, isDefault: true },
      { field: "systemsUsed", weight: 5, score: 3, isDefault: true },
    ]);

    const risco = suggestion.criteria.find((row) => row.id === "risco_operacional");
    expect(risco?.sources).toEqual([
      { field: "hasManualControls", weight: 10, score: 5, isDefault: false },
      { field: "mainRisks", weight: 5, score: 3, isDefault: true },
    ]);

    expect(suggestion.notes.areas_impactadas).toBe(3);
  });

  it("usa o Sinal único quando o outro é padrão", () => {
    const suggestion = buildPrioritySuggestion(
      { ...signals, operationalImpact: "Crítico" },
      makeCriteria(undefined, CRITERION_IDS),
      TODAY,
    );

    expect(suggestion.notes.impacto_cliente).toBe(5);
  });

  it("devolve a justificativa fixa com cabe no limite de 1.000 caracteres", () => {
    expect(buildJustification()).toBe(JUSTIFICATION);
    expect(JUSTIFICATION).toHaveLength(655);
    expect(JUSTIFICATION.length).toBeLessThanOrEqual(1_000);
    expect(
      buildPrioritySuggestion(signals, makeCriteria(undefined, CRITERION_IDS), TODAY).justification,
    ).toBe(JUSTIFICATION);
    expect(JUSTIFICATION).toContain("impacto_operacional = operationalImpact (10)");
    expect(JUSTIFICATION).toContain(
      "complexidade_estimada = preliminaryComplexity (10) + processSteps (5) + systemsUsed (5)",
    );
  });
});
