import WebSocket from "ws";

export type ConversationSocketEvent = Record<string, unknown> & { type: string };

export interface ConversationSocketClose {
  readonly code: number;
  readonly reason: string;
}

interface Waiter {
  predicate: (event: ConversationSocketEvent) => boolean;
  resolve: (event: ConversationSocketEvent) => void;
  reject: (error: Error) => void;
  timer: NodeJS.Timeout;
}

interface CloseWaiter {
  resolve: (close: ConversationSocketClose) => void;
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
  private readonly closeWaiters: CloseWaiter[] = [];
  private closeResult: ConversationSocketClose | null = null;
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

    socket.on("close", (code, reason) => {
      this.isClosed = true;
      this.closeResult = { code, reason: reason.toString() };

      for (const waiter of this.waiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.reject(new Error("WebSocket fechado antes do evento esperado."));
      }

      for (const waiter of this.closeWaiters.splice(0)) {
        clearTimeout(waiter.timer);
        waiter.resolve(this.closeResult);
      }
    });
  }

  static async connect(
    url: string,
    cookie: string,
    protocols?: string | string[],
  ): Promise<TestConversationSocket> {
    const socket =
      protocols === undefined
        ? new WebSocket(url, { headers: { cookie } })
        : new WebSocket(url, protocols, { headers: { cookie } });
    // O listener entra antes do handshake terminar: o servidor pode enviar o
    // primeiro frame no próprio upgrade (ex.: `pronto` da fila de SLA).
    const wrapper = new TestConversationSocket(socket);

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

    return wrapper;
  }

  send(payload: unknown): void {
    this.socket.send(JSON.stringify(payload));
  }

  sendBinary(payload: unknown): void {
    this.socket.send(Buffer.from(JSON.stringify(payload)));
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

  /** Espera o fechamento iniciado pelo servidor e devolve código/motivo. */
  waitForClose(timeoutMs = 5_000): Promise<ConversationSocketClose> {
    if (this.closeResult) return Promise.resolve(this.closeResult);

    return new Promise<ConversationSocketClose>((resolve, reject) => {
      const waiter: CloseWaiter = {
        resolve,
        reject,
        timer: setTimeout(() => {
          const index = this.closeWaiters.indexOf(waiter);
          if (index >= 0) this.closeWaiters.splice(index, 1);
          reject(new Error(`Tempo esgotado esperando o fechamento do WebSocket (${timeoutMs}ms).`));
        }, timeoutMs),
      };

      this.closeWaiters.push(waiter);
    });
  }
}
