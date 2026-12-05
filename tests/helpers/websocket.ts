import WebSocket from "ws";

export type ConversationSocketEvent = Record<string, unknown> & { type: string };

interface Waiter {
  predicate: (event: ConversationSocketEvent) => boolean;
  resolve: (event: ConversationSocketEvent) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

/**
 * Cliente WebSocket real dos testes de banco: sem mock de transporte, fala com
 * o mesmo HTTP server/bootstrap usado em produção. Eventos recebidos antes de
 * um `nextEvent` ficam na fila, então o teste não depende de ordem de chegada
 * entre a resposta HTTP e o broadcast.
 */
export class TestConversationSocket {
  private readonly socket: WebSocket;
  private readonly queue: ConversationSocketEvent[] = [];
  private readonly waiters: Waiter[] = [];
  private isClosed = false;

  private constructor(socket: WebSocket) {
    this.socket = socket;

    socket.on("message", (raw) => {
      let event: ConversationSocketEvent;
      try {
        event = JSON.parse(raw.toString()) as ConversationSocketEvent;
      } catch {
        return;
      }

      const waiterIndex = this.waiters.findIndex((waiter) => waiter.predicate(event));

      if (waiterIndex >= 0) {
        const [waiter] = this.waiters.splice(waiterIndex, 1);
        if (!waiter) return;
        clearTimeout(waiter.timer);
        waiter.resolve(event);
        return;
      }

      this.queue.push(event);
    });

    socket.on("close", () => {
      this.isClosed = true;
      for (const waiter of this.waiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error("WebSocket fechado antes do evento esperado."));
      }
    });
  }

  static async connect(url: string, cookie: string): Promise<TestConversationSocket> {
    const socket = new WebSocket(url, { headers: { cookie } });

    await new Promise<void>((resolve, reject) => {
      const onOpen = (): void => {
        socket.off("error", onError);
        resolve();
      };
      const onError = (error: Error): void => {
        socket.off("open", onOpen);
        reject(error);
      };

      socket.once("open", onOpen);
      socket.once("error", onError);
    });

    return new TestConversationSocket(socket);
  }

  send(payload: unknown): void {
    this.socket.send(JSON.stringify(payload));
  }

  nextEvent(
    predicate: (event: ConversationSocketEvent) => boolean = () => true,
    timeoutMs = 5_000,
  ): Promise<ConversationSocketEvent> {
    const queuedIndex = this.queue.findIndex(predicate);
    if (queuedIndex >= 0) {
      const [event] = this.queue.splice(queuedIndex, 1);
      if (event) return Promise.resolve(event);
    }

    if (this.isClosed) {
      return Promise.reject(new Error("WebSocket já está fechado."));
    }

    return new Promise<ConversationSocketEvent>((resolve, reject) => {
      const waiter: Waiter = {
        predicate,
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.waiters.indexOf(waiter);
          if (index >= 0) this.waiters.splice(index, 1);
          reject(new Error(`Tempo esgotado esperando evento do WebSocket (${timeoutMs}ms).`));
        }, timeoutMs),
      };

      this.waiters.push(waiter);
    });
  }

  async close(): Promise<void> {
    if (this.isClosed) return;

    const socket = this.socket;
    if (socket.readyState === WebSocket.CLOSED) {
      this.isClosed = true;
      return;
    }

    await new Promise<void>((resolve) => {
      socket.once("close", () => resolve());
      socket.close();
    });
  }
}
