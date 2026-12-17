import assert from "node:assert/strict";
import { it } from "vitest";
import slaPaths from "../../src/docs/paths/sla.ts";
import { schemas } from "../../src/docs/schemas/index.ts";
import { auditActionTypes } from "../../src/docs/schemas/audit.ts";

const pausePath = slaPaths["/requests/{protocol}/sla/pause"].post;
const resumePath = slaPaths["/requests/{protocol}/sla/resume"].post;
const getPath = slaPaths["/requests/{protocol}/sla"].get;

it("SLA paths keep the documented operationIds and protocol parameter", () => {
  assert.equal(getPath.operationId, "getSlaPauseState");
  assert.equal(pausePath.operationId, "pauseSla");
  assert.equal(resumePath.operationId, "resumeSla");

  for (const operation of [getPath, pausePath, resumePath]) {
    assert.deepEqual(
      operation.parameters.map((parameter) => parameter.name),
      ["protocol"],
      "cada operação declara o protocolo na rota",
    );
  }
});

it("pause payload is strict and accepts only the policy reasons", () => {
  const payload = schemas.PauseSlaPayload;

  assert.equal(payload.additionalProperties, false);
  assert.deepEqual(payload.required, ["reason", "justification", "dependencyDescription"]);
  assert.deepEqual(payload.properties.reason.enum, ["requester", "third_party"]);
  assert.equal(payload.properties.supplierName.maxLength, 150);
  assert.equal(payload.properties.justification.maxLength, 1000);
});

it("resume payload is optional and strict", () => {
  const payload = schemas.ResumeSlaPayload;

  assert.equal(payload.additionalProperties, false);
  assert.equal(Object.hasOwn(payload, "required"), false);
  assert.equal(payload.properties.resumeNote.maxLength, 1000);
});

it("SLA state response exposes the pause snapshot and accumulated pause time", () => {
  const response = schemas.SlaPauseStateResponse;

  assert.deepEqual(response.required, [
    "protocol",
    "isPaused",
    "currentPause",
    "history",
    "totalPausedMinutes",
    "calculatedAt",
  ]);
  assert.equal(response.properties.currentPause.nullable, true);
  assert.equal(response.properties.isPaused.type, "boolean");
  assert.match(response.properties.totalPausedMinutes.description, /não consumo oficial de SLA/i);
  assert.deepEqual(
    schemas.SlaCurrentPause.properties.statusAtPause.description,
    "Snapshot do Status vigente na abertura; imune a renomeações posteriores.",
  );
});

it("SLA errors document conflicts and anti-enumeration 404", () => {
  for (const operation of [pausePath, resumePath]) {
    assert.equal(
      operation.responses["404"].content["application/json"].schema.$ref,
      "#/components/schemas/ErrorResponse",
    );
    assert.equal(
      operation.responses["403"].content["application/json"].schema.$ref,
      "#/components/schemas/ErrorResponse",
    );
  }
  assert.equal(
    pausePath.responses["409"].content["application/json"].schema.$ref,
    "#/components/schemas/ErrorResponse",
  );
  assert.equal(
    resumePath.responses["409"].content["application/json"].schema.$ref,
    "#/components/schemas/ErrorResponse",
  );
});

it("audit catalog composes the SLA pause actions", () => {
  assert.ok(auditActionTypes.includes("sla_pause.pause"));
  assert.ok(auditActionTypes.includes("sla_pause.resume"));
});
