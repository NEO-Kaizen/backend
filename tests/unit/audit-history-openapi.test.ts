import assert from "node:assert/strict";
import { it } from "vitest";
import auditHistoryPaths from "../../src/docs/paths/auditHistory.ts";
import { schemas } from "../../src/docs/schemas/index.ts";

it("GET /audit-history documents its pagination filters and response envelope", () => {
  const operation = auditHistoryPaths["/audit-history"].get;
  assert.deepEqual(
    operation.parameters?.map((parameter) => parameter.name),
    [
      "page",
      "limit",
      "entityType",
      "protocol",
      "actorId",
      "from",
      "to",
      "user",
      "actionType",
      "search",
      "order",
    ],
  );
  assert.equal(operation.parameters?.[0]?.schema.minimum, 1);
  assert.equal(operation.parameters?.[1]?.schema.maximum, 100);
  assert.ok(
    (operation.parameters?.[2]?.schema.enum as string[] | undefined)?.includes("prioritization"),
  );
  assert.equal(
    operation.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/AuditHistoryListResponse",
  );

  const responseSchema = schemas.AuditHistoryListResponse;
  assert.deepEqual(responseSchema.required, ["items", "total", "page", "limit", "actors"]);
  assert.deepEqual(responseSchema.properties.items.items, {
    $ref: "#/components/schemas/AuditHistorySummary",
  });
});

it("audit-history 403 responses describe only the permitted roles", () => {
  const expectedDescription = "Perfil sem acesso (Administrador ou Visualizador).";
  assert.equal(
    auditHistoryPaths["/audit-history"].get.responses["403"].description,
    expectedDescription,
  );
  assert.equal(
    auditHistoryPaths["/audit-history/{id}"].get.responses["403"].description,
    expectedDescription,
  );
});

it("status-times documents audit history divergence as a standard 409 error", () => {
  const response = auditHistoryPaths["/audit-logs/{protocol}/status-times"].get.responses["409"];
  assert.equal(
    response.content["application/json"].schema.$ref,
    "#/components/schemas/ErrorResponse",
  );
  assert.equal(response.content["application/json"].example.code, "STATUS_HISTORY_DIVERGENCE");
  assert.equal(schemas.ErrorResponse.properties.code.type, "string");
});

it("audit attachment download is documented with binary response", () => {
  const operation = auditHistoryPaths["/audit-history/{id}/attachments/{attachmentId}"].get;
  assert.deepEqual(
    operation.parameters?.map((parameter) => parameter.name),
    ["id", "attachmentId"],
  );
  assert.equal(operation.operationId, "downloadAuditAttachment");
  assert.ok(operation.responses["200"].content["application/octet-stream"]);
});

it("audit history action type enum includes request transition actions", () => {
  const actionTypes = schemas.AuditHistoryDetail.properties.action_type.enum;
  assert.ok(
    [
      "request.status_change",
      "request.override_status_admin",
      "request.triage",
      "request.mark_duplicate",
      "request.access_denied",
    ].every((actionType) => actionTypes.includes(actionType)),
  );
});

it("GET /audit-history/export.xlsx documents the same filters as the list", () => {
  const listNames = new Set(
    auditHistoryPaths["/audit-history"].get.parameters?.map((parameter) => parameter.name),
  );
  const exportNames = new Set(
    auditHistoryPaths["/audit-history/export.xlsx"].get.parameters?.map(
      (parameter) => parameter.name,
    ),
  );
  for (const name of [
    "entityType",
    "actorId",
    "from",
    "to",
    "user",
    "actionType",
    "search",
    "order",
  ]) {
    assert.ok(listNames.has(name), `lista sem ${name}`);
    assert.ok(exportNames.has(name), `exportação sem ${name}`);
  }
  for (const name of ["fields", "presetId"]) assert.ok(exportNames.has(name));
  assert.ok(!exportNames.has("page"));
});
