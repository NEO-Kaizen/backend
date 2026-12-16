import { describe, expect, it } from "vitest";
import {
  SLA_QUEUE_CONTRACT_VERSION,
  SLA_QUEUE_WS_PROTOCOL,
  slaQueueClientMessageSchema,
} from "../../src/modules/sla/slaQueueWebSocket.contract.ts";

const RECEIPT = "a".repeat(64);

describe("contrato sla-queue.v1", () => {
  it("declara a versão e o subprotocolo do transporte", () => {
    expect(SLA_QUEUE_CONTRACT_VERSION).toBe(1);
    expect(SLA_QUEUE_WS_PROTOCOL).toBe("sla-queue.v1");
  });

  it("aceita confirmação por recibo e pedido de retomada", () => {
    expect(
      slaQueueClientMessageSchema.parse({ v: 1, tipo: "confirmacao", janelaId: RECEIPT }),
    ).toEqual({ v: 1, tipo: "confirmacao", janelaId: RECEIPT });
    expect(slaQueueClientMessageSchema.parse({ v: 1, tipo: "retomada" })).toEqual({
      v: 1,
      tipo: "retomada",
    });
  });

  it("recusa versão, tipo, recibo e campos fora do contrato", () => {
    for (const message of [
      { v: 2, tipo: "retomada" },
      { v: 1, tipo: "desconhecido" },
      { v: 1, tipo: "confirmacao", janelaId: "curto" },
      { v: 1, tipo: "confirmacao", janelaId: RECEIPT.toUpperCase() },
      { v: 1, tipo: "retomada", extra: true },
      { tipo: "retomada" },
    ]) {
      expect(slaQueueClientMessageSchema.safeParse(message).success).toBe(false);
    }
  });
});
