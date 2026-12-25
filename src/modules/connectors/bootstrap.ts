import { registerEmailOperationSink } from "../../shared/notifications/emailOperationPort.ts";
import { emailOperationSink } from "./emailOperationSink.ts";

/** Composição explícita dos Conectores, chamada no bootstrap da aplicação. */
export function bootstrapConnectors(): void {
  registerEmailOperationSink(emailOperationSink);
}
