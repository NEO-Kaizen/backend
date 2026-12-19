import assert from "node:assert/strict";
import { it } from "vitest";
import requestsPaths from "../../src/docs/paths/requests.ts";
import { schemas } from "../../src/docs/schemas/index.ts";
import { markDuplicateSchema } from "../../src/modules/requests/requests.schema.ts";

it("markDuplicateSchema exige primaryProtocol não vazio e recusa chaves extras", () => {
  assert.deepEqual(markDuplicateSchema.parse({ primaryProtocol: " MAAT-8K3P-9X2M " }), {
    primaryProtocol: "MAAT-8K3P-9X2M",
  });
  assert.equal(markDuplicateSchema.safeParse({ primaryProtocol: "   " }).success, false);
  assert.equal(markDuplicateSchema.safeParse({ primaryProtocol: 123 }).success, false);
  assert.equal(
    markDuplicateSchema.safeParse({
      primaryProtocol: "MAAT-8K3P-9X2M",
      extra: true,
    }).success,
    false,
  );
});

it("OpenAPI documenta a Marcação de duplicidade e os campos de vínculo", () => {
  const operation = requestsPaths["/requests/{protocol}/mark-duplicate"].post;
  assert.equal(operation.operationId, "postMarkDuplicate");
  assert.equal(
    operation.requestBody.content["application/json"].schema.$ref,
    "#/components/schemas/MarkDuplicatePayload",
  );
  assert.equal(
    operation.responses["200"].content["application/json"].schema.$ref,
    "#/components/schemas/MarkDuplicateResponse",
  );
  assert.ok(operation.responses["409"].description.includes("rf25_status_unavailable"));

  const payload = schemas.MarkDuplicatePayload;
  assert.deepEqual(payload.required, ["primaryProtocol"]);
  assert.equal(payload.additionalProperties, false);

  const response = schemas.MarkDuplicateResponse;
  assert.deepEqual(response.required, ["protocol", "status", "primaryProtocol"]);

  const internal = schemas.InternalRequestDetail;
  assert.ok(internal.required.includes("duplicateOfProtocol"));
  assert.ok(internal.required.includes("duplicateProtocols"));

  const publicDetails = schemas.PublicRequestDetails;
  assert.ok(publicDetails.required.includes("duplicateOfProtocol"));
  assert.equal(publicDetails.properties.duplicateOfProtocol.nullable, true);
  assert.equal("duplicateProtocols" in publicDetails.properties, false);

  const requesterDetails = schemas.RequesterRequestDetails;
  assert.ok(requesterDetails.required.includes("duplicateOfProtocol"));
  assert.equal("duplicateProtocols" in requesterDetails.properties, false);
});
