import assert from "node:assert/strict";
import { it } from "vitest";
import {
  SLA_VERSION_CREATE_CONFLICT_CODES,
  SLA_VERSION_WRITE_ERROR_CODES,
} from "../../src/shared/types/sla.ts";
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

it("as rotas de gestão de versões documentam permissão, payload e erros", () => {
  const versions = slaPolicyPaths["/sla-policy/versions"];
  const detail = slaPolicyPaths["/sla-policy/versions/{versionId}"];
  const activate = slaPolicyPaths["/sla-policy/versions/{versionId}/activate"];

  assert.equal(versions.get.operationId, "listSlaPolicyVersions");
  assert.equal(
    versions.get.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/SlaPolicyVersionListResponse",
  );
  assert.deepEqual(versions.get.security, [{ cookieAuth: [] }]);

  assert.equal(versions.post.operationId, "createSlaPolicyVersion");
  assert.equal(
    versions.post.requestBody?.content["application/json"].schema.$ref,
    "#/components/schemas/CreateSlaPolicyVersionRequest",
  );
  assert.ok(versions.post.responses["400"]);
  assert.ok(versions.post.responses["409"]);

  assert.equal(detail.get.operationId, "getSlaPolicyVersion");
  assert.ok(detail.get.responses["404"]);
  assert.equal(activate.post.operationId, "activateSlaPolicyVersion");
  assert.equal(
    activate.post.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/SlaPolicyActiveResponse",
  );
  assert.ok(activate.post.responses["409"]);
  assert.equal(
    activate.post.requestBody?.content["application/json"].schema.$ref,
    "#/components/schemas/ActivateSlaPolicyVersionRequest",
  );
  assert.equal(activate.post.requestBody?.required, false);
  assert.ok(!activate.post.responses["409"].description.includes("sla_policy_version_immutable"));
});

it("o contrato expõe a lista de fusos IANA aceitos no calendário", () => {
  const operation = slaPolicyPaths["/sla-policy/timezones"].get;

  assert.equal(operation.operationId, "listSlaTimezones");
  assert.deepEqual(operation.security, [{ cookieAuth: [] }]);
  assert.equal(
    operation.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/SlaTimezoneListResponse",
  );
  assert.ok(operation.responses["401"]);
  assert.ok(operation.responses["403"]);
  assert.deepEqual(schemas.SlaTimezoneListResponse.required, ["data"]);
});

it("SlaHoliday exige nome e mantém a descrição opcional", () => {
  assert.deepEqual(schemas.SlaHoliday.required, ["date", "name", "scope", "scopeValue"]);
  assert.equal(schemas.SlaHoliday.properties.description.nullable, true);
  assert.equal(schemas.SlaHoliday.properties.name.maxLength, 500);
});

it("o contrato de versões cobre os três estados e o envelope paginado", () => {
  assert.deepEqual(schemas.SlaPolicyVersion.properties.state.enum, [
    "draft",
    "active",
    "superseded",
  ]);
  assert.deepEqual(schemas.CreateSlaPolicyVersionRequest.required, [
    "justification",
    "stages",
    "targets",
    "development",
    "calendar",
    "consumptionTriggers",
  ]);
  assert.deepEqual(schemas.SlaPolicyVersionListResponse.required, [
    "data",
    "page",
    "pageSize",
    "total",
    "totalPages",
  ]);
  assert.equal(schemas.SlaDevelopmentParams.properties.minHours.minimum, 4);
  assert.equal(schemas.SlaDevelopmentParams.properties.defaultHours.minimum, 4);
  assert.equal(schemas.SlaDevelopmentParams.properties.maxHours.maximum, 160);
});

it("o contrato expõe exatamente os códigos estáveis do domínio", () => {
  const create = slaPolicyPaths["/sla-policy/versions"].post;
  const codesIn = (text: string): Set<string> =>
    new Set(
      [...text.matchAll(/`([a-z]+(?:_[a-z]+)+)`/g)]
        .map((match) => match[1])
        .filter((code): code is string => code !== undefined),
    );

  assert.deepEqual(
    [...codesIn(create.description)].sort(),
    [...SLA_VERSION_WRITE_ERROR_CODES].sort(),
  );
  assert.deepEqual(
    [...codesIn(create.responses["409"].description)].sort(),
    [...SLA_VERSION_CREATE_CONFLICT_CODES].sort(),
  );
});
