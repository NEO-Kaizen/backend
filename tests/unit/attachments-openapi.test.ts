import assert from "node:assert/strict";
import { it } from "vitest";
import requestsPaths from "../../src/docs/paths/requests.ts";
import { schemas } from "../../src/docs/schemas/index.ts";

it("GET /requests/{protocol}/attachments/{attachmentId} documenta o download binário autorizado", () => {
  const operation = requestsPaths["/requests/{protocol}/attachments/{attachmentId}"].get;

  assert.equal(operation.operationId, "downloadRequestAttachment");
  assert.deepEqual(operation.security, [{ cookieAuth: [] }, { requesterIdentity: [] }]);
  assert.deepEqual(
    operation.parameters.map((parameter) => parameter.name),
    ["protocol", "attachmentId"],
  );
  assert.equal(
    operation.responses["200"].content["application/octet-stream"].schema.format,
    "binary",
  );
  assert.equal(
    operation.responses["200"].headers["Cache-Control"].schema.example,
    "private, no-store",
  );
  assert.ok(operation.responses["401"]);
  assert.ok(operation.responses["404"]);
});

it("schemas de anexo expõem id, origem e download", () => {
  for (const schema of [schemas.RequesterAttachment, schemas.InternalAttachment]) {
    assert.ok(schema.required.includes("id"));
    assert.ok(schema.required.includes("origin"));
    assert.ok(schema.required.includes("downloadUrl"));
    assert.ok(schema.required.includes("canDownload"));
  }

  assert.ok(schemas.PublicRequestDetails.required.includes("attachments"));
  assert.deepEqual(schemas.PublicRequestDetails.properties.attachments.items, {
    $ref: "#/components/schemas/RequesterAttachment",
  });
  assert.ok(schemas.PendingAttachment.required.includes("id"));
});
