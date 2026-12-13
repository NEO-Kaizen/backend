import { EventEmitter } from "node:events";
import type {
  ConversationMessageDTO,
  ConversationStateDTO,
} from "../DTOs/conversations/Conversation.dto.ts";

/**
 * Eventos da Conversa publicados depois do commit. O banco é a fonte de
 * verdade; o WebSocket é só o transporte. Quem publica não conhece o gateway,
 * e o gateway não duplica regra de negócio: apenas entrega o evento.
 */
export type ConversationEvent =
  | {
      readonly type: "message.created" | "message.updated" | "message.deleted";
      readonly protocol: string;
      readonly message: ConversationMessageDTO;
    }
  | {
      readonly type: "response.unlocked" | "response.locked";
      readonly protocol: string;
      readonly state: ConversationStateDTO;
      readonly message: ConversationMessageDTO | null;
    }
  | {
      readonly type: "message.delivered" | "message.read";
      readonly protocol: string;
      readonly messageIds: readonly string[];
      readonly userId: string;
      readonly at: string;
    };

const CONVERSATION_EVENT = "conversation:event";
const emitter = new EventEmitter();
// Múltiplas abas/dispositivos mantêm uma conexão cada; não há limite útil.
emitter.setMaxListeners(0);

export function onConversationEvent(listener: (event: ConversationEvent) => void): () => void {
  emitter.on(CONVERSATION_EVENT, listener);
  return () => emitter.off(CONVERSATION_EVENT, listener);
}

export function publishConversationEvent(event: ConversationEvent): void {
  // O evento é emitido depois do commit. Um listener com defeito não pode
  // transformar uma escrita já persistida em erro para o cliente HTTP.
  for (const listener of emitter.listeners(CONVERSATION_EVENT)) {
    try {
      (listener as (value: ConversationEvent) => void)(event);
    } catch (error) {
      console.error("[conversations] falha ao entregar evento da Conversa", error);
    }
  }
}
