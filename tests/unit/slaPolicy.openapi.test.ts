import assert from "node:assert/strict";
import { it } from "vitest";
import slaPolicyPaths from "../../src/docs/paths/slaPolicy.ts";
import { schemas } from "../../src/docs/schemas/index.ts";

it("GET /sla-policy documenta a resposta vigente e os erros do contrato", () => {
  const operation = slaPolicyPaths["/sla-policy"].get;

  assert.equal(operation.operationId, "getActiveSlaPolicy");
  assert.deepEqual(operation.security, [{ cookieAuth: [] }]);
  assert.equal(
    operation.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/SlaPolicyActiveResponse",
  );
  assert.ok(operation.responses["401"]);
  assert.ok(operation.responses["403"]);
  assert.ok(operation.responses["404"]);
});

it("SlaPolicyActiveResponse exige a versão e todos os blocos", () => {
  const required = schemas.SlaPolicyActiveResponse.required;

  for (const field of [
    "versionId",
    "versionNumber",
    "state",
    "justification",
    "createdBy",
    "createdAt",
    "activatedBy",
    "activatedAt",
    "effectiveFrom",
    "cutoverAt",
    "stages",
    "targets",
    "development",
    "calendar",
    "consumptionTriggers",
  ]) {
    assert.ok(required.includes(field), `campo obrigatório ausente: ${field}`);
  }
});

it("os enums de etapa distinguem matriz, desenvolvimento e gatilhos", () => {
  assert.deepEqual(schemas.SlaStagePolicy.properties.stageKey.enum, [
    "assignment",
    "triage",
    "mapping",
    "development",
    "homologation",
  ]);
  assert.deepEqual(schemas.SlaTarget.properties.stageKey.enum, [
    "assignment",
    "triage",
    "mapping",
    "homologation",
  ]);
  assert.deepEqual(schemas.SlaConsumptionTrigger.properties.stageKey.enum, [
    "assignment",
    "triage",
    "mapping",
    "development",
    "homologation",
  ]);
  assert.deepEqual(schemas.SlaTarget.properties.context.enum, [
    "assignment_triage",
    "assignment_mapping",
    null,
  ]);
});
