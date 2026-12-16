import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import type { Knex } from "knex";
import { WebSocket, WebSocketServer } from "ws";
import Config from "../../configs.ts";
import db from "../../database/conection.ts";
import { resolveResponsibleScope } from "../../shared/access/custody.ts";
import { recordAccessDeniedAttempt } from "../../shared/audit/accessDenied.ts";
import { AppError } from "../../shared/errors/AppError.ts";
import {
  isAllowedOrigin,
  readCookie,
  rejectUpgrade,
  sendJson,
  type WebSocketUpgradeRouter,
} from "../../shared/transport/websocket.ts";
import { resolveSessionPermissions } from "../auth/auth.permissions.ts";
import { authenticateSessionToken, peekSessionActivity } from "../auth/auth.session.ts";
import { isSlaMonitoringProfile } from "../queue/queueMonitoring.repository.ts";
import { abrirPublicacao, agendarPrazo, visaoRf01, type AvisoPublicado } from "./slaPublication.ts";
import { protocolosAutorizados } from "./slaPublication.repository.ts";
import {
  SLA_QUEUE_WS_PATH,
  SLA_QUEUE_WS_PROTOCOL,
  slaQueueClientMessageSchema,
  type SlaQueueClientMessage,
  type SlaQueueErrorCode,
  type SlaQueuePendingSummary,
  type SlaQueueServerMessage,
} from "./slaQueueWebSocket.contract.ts";

const MAX_CLIENT_PAYLOAD_BYTES = 16 * 1_024;
const HEARTBEAT_INTERVAL_MS = 30_000;
const WS_CLOSE_SESSION_REVOKED = 4401;
const WS_CLOSE_ACCESS_REVOKED = 4403;

export interface SlaQueueWebSocketServer {
  readonly path: string;
  readonly protocol: string;
  /**
   * Entrega uma Comunicação Consolidada aos sockets do destinatário. É a porta
   * que a ligação operacional da fila usa como destino de avisos; sem sockets
   * vivos o aviso permanece no estado persistido para a próxima retomada.
   */
  notify(userId: number, notice: AvisoPublicado): Promise<void>;
  close(): Promise<void>;
}

type PublicationPort = Parameters<typeof abrirPublicacao>[2];

export interface SlaQueueWebSocketOptions {
  readonly connection?: Knex;
  readonly agora?: PublicationPort["agora"];
  readonly agendar?: PublicationPort["agendar"];
}

interface PendingWindow {
  readonly requestIds: readonly number[];
  readonly protocols: readonly string[];
}

interface SocketState {
  readonly userId: number;
  readonly token: string;
  readonly ipAddress: string | undefined;
  isAlive: boolean;
  /** Recibos já entregues nesta conexão; a reconexão recomeça o conjunto. */
  readonly entregues: Set<string>;
  /** Janelas entregues e ainda não confirmadas, com o recorte autorizado. */
  readonly pendentes: Map<string, PendingWindow>;
  /** Serializa revalidação e entrega para preservar a ordem dos avisos. */
  deliveryChain: Promise<void>;
}

interface UserObserver {
  readonly publication: ReturnType<typeof abrirPublicacao>;
  readonly sockets: Set<WebSocket>;
}

function offersProtocol(header: string | undefined): boolean {
  if (!header) return false;
  return header
    .split(",")
    .map((protocol) => protocol.trim())
    .includes(SLA_QUEUE_WS_PROTOCOL);
}

function pendingSummary(state: SocketState): SlaQueuePendingSummary {
  const protocols = new Set<string>();
  for (const window of state.pendentes.values()) {
    for (const protocol of window.protocols) protocols.add(protocol);
  }
  const sorted = [...protocols].sort();

  return {
    janelas: state.pendentes.size,
    solicitacoesDistintas: sorted.length,
    protocolos: sorted,
  };
}

/**
 * A publicação da fila guarda a identidade interna (`request_id`) em
 * `solicitacoes`; o protocolo público é resolvido na entrega, junto da custódia.
 */
function noticeRequestIds(notice: AvisoPublicado): number[] {
  return [
    ...new Set(notice.solicitacoes.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0)),
  ];
}

function protocolsFrom(
  authorized: ReadonlyMap<number, string>,
  requestIds: readonly number[],
): string[] {
  const protocols = new Set<string>();
  for (const id of requestIds) {
    const protocol = authorized.get(id);
    if (protocol !== undefined) protocols.add(protocol);
  }

  return [...protocols].sort();
}

/**
 * WebSocket dedicado da fila RF01.
 *
 * É transporte da Comunicação Consolidada que já existe: não recalcula SLA,
 * não abre outra janela de 60 s e não substitui o WebSocket da Conversa. Cada
 * conexão autentica a mesma sessão do HTTP e só recebe o recorte de custódia
 * vigente de `queue:read`. As janelas pendentes são relidas de
 * `sla_publication_state` na conexão e revalidadas antes de cada entrega; a
 * confirmação remove a pendência daquele destinatário no mesmo estado.
 */
export function attachSlaQueueWebSocket(
  upgrades: WebSocketUpgradeRouter,
  options: SlaQueueWebSocketOptions = {},
): SlaQueueWebSocketServer {
  const connection = options.connection ?? db;
  const agora = options.agora ?? Date.now;
  const agendar =
    options.agendar ??
    agendarPrazo((error) => console.error("[sla-queue] falha no agendamento da publicação", error));

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_CLIENT_PAYLOAD_BYTES,
    handleProtocols: (protocols) =>
      protocols.has(SLA_QUEUE_WS_PROTOCOL) ? SLA_QUEUE_WS_PROTOCOL : false,
  });
  const clients = new Map<WebSocket, SocketState>();
  const observers = new Map<number, UserObserver>();

  function sendError(socket: WebSocket, codigo: SlaQueueErrorCode, mensagem: string): void {
    sendJson(socket, { v: 1, tipo: "erro", codigo, mensagem } satisfies SlaQueueServerMessage);
  }

  function handlePublicationFailure(socket: WebSocket, error: unknown): void {
    console.error("[sla-queue] falha na publicação da fila", error);

    if (error instanceof Error && error.message.includes("não autorizado")) {
      sendError(socket, "acesso_revogado", "Acesso ao monitoramento da fila revogado.");
      socket.close(WS_CLOSE_ACCESS_REVOKED, "Acesso revogado");
      return;
    }

    sendError(socket, "interno", "Não foi possível recuperar as pendências.");
  }

  function cleanup(socket: WebSocket): void {
    const state = clients.get(socket);
    if (!state) return;

    clients.delete(socket);
    const observer = observers.get(state.userId);
    if (!observer) return;

    observer.sockets.delete(socket);
    if (observer.sockets.size === 0 && observers.get(state.userId) === observer) {
      observer.publication.fechar();
      observers.delete(state.userId);
    }
  }

  function getObserver(userId: number): UserObserver {
    const current = observers.get(userId);
    if (current) return current;

    const publication = abrirPublicacao(connection, visaoRf01(userId), {
      agora,
      agendar,
      comunicar: (aviso) => deliver(userId, aviso),
    });
    const observer: UserObserver = { publication, sockets: new Set() };
    observers.set(userId, observer);

    return observer;
  }

  function enqueue(state: SocketState, task: () => Promise<void>): void {
    state.deliveryChain = state.deliveryChain.then(task).catch((error: unknown) => {
      console.error("[sla-queue] falha ao entregar aviso no WebSocket", error);
    });
  }

  async function revalidate(socket: WebSocket, state: SocketState): Promise<boolean> {
    try {
      const principal = await authenticateSessionToken(state.token);
      if (principal.scope !== "session") {
        throw new AppError("Token inválido ou expirado", 401);
      }
      if (!peekSessionActivity(principal.sid)) {
        throw new AppError("Sessão expirada por inatividade. Faça login novamente.", 401);
      }

      const permissions = await resolveSessionPermissions({
        id: principal.id,
        profileId: principal.profileId,
      });
      const scope = resolveResponsibleScope(permissions, "queue:read", principal.id);

      if (!isSlaMonitoringProfile(principal.profileName) || !scope) {
        sendError(socket, "acesso_revogado", "Acesso ao monitoramento da fila revogado.");
        socket.close(WS_CLOSE_ACCESS_REVOKED, "Acesso revogado");
        return false;
      }

      return true;
    } catch (error) {
      if (error instanceof AppError && (error.statusCode === 401 || error.statusCode === 403)) {
        sendError(socket, "sessao_encerrada", error.message);
        socket.close(WS_CLOSE_SESSION_REVOKED, "Sessão encerrada");
        return false;
      }

      console.error("[sla-queue] falha ao revalidar a sessão do WebSocket", error);
      sendError(socket, "interno", "Não foi possível validar o acesso à fila.");
      return false;
    }
  }

  async function authorizedProtocolMap(
    userId: number,
    requestIds: readonly number[],
  ): Promise<Map<number, string> | null> {
    if (requestIds.length === 0) return new Map();

    return connection.transaction((trx) => protocolosAutorizados(trx, userId, requestIds), {
      readOnly: true,
    });
  }

  /**
   * Reaplica a custódia atual às janelas pendentes desta conexão. Uma janela
   * sem protocolo autorizado deixa de ser anunciada; a confirmação não é
   * automática, então o estado persistido continua intacto até a decisão.
   */
  async function prunePending(socket: WebSocket, state: SocketState): Promise<void> {
    if (state.pendentes.size === 0) return;

    const requestIds = new Set<number>();
    for (const pending of state.pendentes.values()) {
      for (const id of pending.requestIds) requestIds.add(id);
    }

    const authorized = await authorizedProtocolMap(state.userId, [...requestIds]);
    let changed = false;

    if (!authorized) {
      state.pendentes.clear();
      state.entregues.clear();
      changed = true;
    } else {
      for (const [receipt, pending] of state.pendentes) {
        const protocols = protocolsFrom(authorized, pending.requestIds);
        if (protocols.length === 0) {
          state.pendentes.delete(receipt);
          state.entregues.delete(receipt);
          changed = true;
        } else if (protocols.join("\n") !== pending.protocols.join("\n")) {
          state.pendentes.set(receipt, { requestIds: pending.requestIds, protocols });
          changed = true;
        }
      }
    }

    if (changed) {
      sendJson(socket, {
        v: 1,
        tipo: "estado",
        pendentes: pendingSummary(state),
      } satisfies SlaQueueServerMessage);
    }
  }

  async function deliver(userId: number, notice: AvisoPublicado): Promise<void> {
    const observer = observers.get(userId);
    if (!observer) return;
    const requestIds = noticeRequestIds(notice);

    for (const socket of [...observer.sockets]) {
      const state = clients.get(socket);
      if (!state || socket.readyState !== WebSocket.OPEN) continue;

      enqueue(state, async () => {
        if (socket.readyState !== WebSocket.OPEN) return;
        if (!(await revalidate(socket, state))) return;

        const authorized = await authorizedProtocolMap(userId, requestIds);
        if (!authorized) {
          sendError(socket, "acesso_revogado", "Acesso ao monitoramento da fila revogado.");
          socket.close(WS_CLOSE_ACCESS_REVOKED, "Acesso revogado");
          return;
        }
        const protocols = protocolsFrom(authorized, requestIds);

        // A retomada pode reemitir a mesma janela; o recibo é a identidade.
        const existing = state.pendentes.get(notice.recibo);
        if (existing) {
          if (protocols.length === 0) {
            state.pendentes.delete(notice.recibo);
            state.entregues.delete(notice.recibo);
            sendJson(socket, {
              v: 1,
              tipo: "estado",
              pendentes: pendingSummary(state),
            } satisfies SlaQueueServerMessage);
          } else if (protocols.join("\n") !== existing.protocols.join("\n")) {
            state.pendentes.set(notice.recibo, { requestIds, protocols });
            sendJson(socket, {
              v: 1,
              tipo: "estado",
              pendentes: pendingSummary(state),
            } satisfies SlaQueueServerMessage);
          }
          return;
        }
        if (state.entregues.has(notice.recibo)) return;
        // Sem protocolo autorizado a janela não é exposta, mas continua
        // persistida: uma custódia posterior pode recuperá-la.
        if (protocols.length === 0) return;

        state.entregues.add(notice.recibo);
        state.pendentes.set(notice.recibo, { requestIds, protocols });

        sendJson(socket, {
          v: 1,
          tipo: "janela",
          janelaId: notice.recibo,
          inicio: notice.janela.inicio,
          fim: notice.janela.fim,
          protocolos: protocols,
          solicitacoesDistintas: protocols.length,
          impacto: notice.impacto,
          global: notice.global,
          pendentes: pendingSummary(state),
        } satisfies SlaQueueServerMessage);
      });
    }
  }

  async function handleClientMessage(
    socket: WebSocket,
    state: SocketState,
    raw: Buffer,
  ): Promise<void> {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw.toString());
    } catch {
      sendError(socket, "mensagem_invalida", "Mensagem do WebSocket inválida.");
      return;
    }

    const parsed = slaQueueClientMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      sendError(
        socket,
        "mensagem_invalida",
        parsed.error.issues[0]?.message ?? "Mensagem do WebSocket inválida.",
      );
      return;
    }

    if (!(await revalidate(socket, state))) return;

    const observer = observers.get(state.userId);
    if (!observer) {
      sendError(socket, "interno", "Publicação da fila indisponível.");
      return;
    }

    const message: SlaQueueClientMessage = parsed.data;

    if (message.tipo === "retomada") {
      await observer.publication.retomar();
      enqueue(state, () => prunePending(socket, state));
      return;
    }

    // Confirmação é por destinatário: qualquer aba do mesmo usuário que já
    // recebeu a janela pode confirmá-la.
    const known = [...observer.sockets].some((candidate) =>
      clients.get(candidate)?.pendentes.has(message.janelaId),
    );
    if (!known) {
      sendJson(socket, {
        v: 1,
        tipo: "confirmacao",
        janelaId: message.janelaId,
        efetivada: false,
        pendentes: pendingSummary(state),
      } satisfies SlaQueueServerMessage);
      return;
    }

    const efetivada = await observer.publication.confirmar(message.janelaId);

    for (const candidate of observer.sockets) {
      const other = clients.get(candidate);
      if (!other) continue;
      other.pendentes.delete(message.janelaId);
      sendJson(candidate, {
        v: 1,
        tipo: "confirmacao",
        janelaId: message.janelaId,
        efetivada,
        pendentes: pendingSummary(other),
      } satisfies SlaQueueServerMessage);
    }

    // A próxima janela pendente pode não ter timer ativo depois da remoção.
    if (efetivada) {
      await observer.publication.retomar();
      for (const candidate of observer.sockets) {
        const other = clients.get(candidate);
        if (other) enqueue(other, () => prunePending(candidate, other));
      }
    }
  }

  async function recordDeniedAccess(
    userId: number,
    ipAddress: string | undefined,
    hasQueueRead: boolean,
  ): Promise<void> {
    try {
      await recordAccessDeniedAttempt({
        entityType: "queue",
        entityId: SLA_QUEUE_WS_PATH,
        userId,
        note: "WebSocket da fila: Perfil de monitoramento ou queue:read com custódia ausente.",
        ipAddress,
        deniedPermissionKeys: hasQueueRead ? undefined : ["queue:read"],
      });
    } catch (error) {
      console.error("[sla-queue] falha ao registrar acesso negado", error);
    }
  }

  const handleUpgrade = (request: IncomingMessage, socket: Duplex, head: Buffer): void => {
    void (async (): Promise<void> => {
      try {
        const origin = request.headers.origin;
        if (
          !isAllowedOrigin(typeof origin === "string" ? origin : undefined, Config.CORS_ORIGINS)
        ) {
          rejectUpgrade(socket, 403, "Origem não permitida");
          return;
        }

        if (!offersProtocol(request.headers["sec-websocket-protocol"])) {
          rejectUpgrade(socket, 400, `Subprotocolo ${SLA_QUEUE_WS_PROTOCOL} obrigatório`);
          return;
        }

        const token = readCookie(request.headers.cookie, Config.COOKIE_NAME);
        if (!token) {
          rejectUpgrade(socket, 401, "Token não fornecido");
          return;
        }

        const principal = await authenticateSessionToken(token);
        if (principal.scope !== "session") {
          rejectUpgrade(socket, 401, "Token inválido ou expirado");
          return;
        }
        if (!peekSessionActivity(principal.sid)) {
          rejectUpgrade(socket, 401, "Sessão expirada");
          return;
        }

        const permissions = await resolveSessionPermissions({
          id: principal.id,
          profileId: principal.profileId,
        });
        const scope = resolveResponsibleScope(permissions, "queue:read", principal.id);
        const ipAddress =
          typeof request.socket.remoteAddress === "string"
            ? request.socket.remoteAddress
            : undefined;

        if (!isSlaMonitoringProfile(principal.profileName) || !scope) {
          await recordDeniedAccess(principal.id, ipAddress, scope !== undefined);
          rejectUpgrade(socket, 403, "Acesso restrito ao monitoramento da fila");
          return;
        }

        wss.handleUpgrade(request, socket, head, (webSocket) => {
          const state: SocketState = {
            userId: principal.id,
            token,
            ipAddress,
            isAlive: true,
            entregues: new Set(),
            pendentes: new Map(),
            deliveryChain: Promise.resolve(),
          };
          clients.set(webSocket, state);

          const observer = getObserver(principal.id);
          observer.sockets.add(webSocket);

          webSocket.on("pong", () => {
            state.isAlive = true;
          });

          webSocket.on("message", (raw, isBinary) => {
            if (isBinary) {
              sendError(webSocket, "mensagem_invalida", "Frames binários não são aceitos.");
              return;
            }

            void handleClientMessage(webSocket, state, raw as Buffer).catch((error: unknown) => {
              console.error("[sla-queue] falha ao processar mensagem do WebSocket", error);
              sendError(webSocket, "interno", "Não foi possível processar a mensagem.");
            });
          });

          webSocket.on("close", () => cleanup(webSocket));
          webSocket.on("error", () => cleanup(webSocket));

          sendJson(webSocket, {
            v: 1,
            tipo: "pronto",
            custodia: scope.kind,
            pendentes: pendingSummary(state),
          } satisfies SlaQueueServerMessage);

          void observer.publication.retomar().catch((error: unknown) => {
            handlePublicationFailure(webSocket, error);
          });
        });
      } catch (error) {
        const statusCode = error instanceof AppError ? error.statusCode : 401;
        rejectUpgrade(socket, statusCode, "Não autorizado");
      }
    })();
  };

  const unregisterUpgrade = upgrades.register(SLA_QUEUE_WS_PATH, handleUpgrade);

  const heartbeat = setInterval(() => {
    for (const socket of wss.clients) {
      const state = clients.get(socket);
      if (!state) continue;

      if (!state.isAlive) {
        socket.terminate();
        cleanup(socket);
        continue;
      }

      state.isAlive = false;
      socket.ping();
    }
  }, HEARTBEAT_INTERVAL_MS);
  heartbeat.unref();

  let closed = false;
  return {
    path: SLA_QUEUE_WS_PATH,
    protocol: SLA_QUEUE_WS_PROTOCOL,
    notify: deliver,
    close: async (): Promise<void> => {
      if (closed) return;
      closed = true;

      clearInterval(heartbeat);
      unregisterUpgrade();

      const pendingObservers = [...observers.values()];
      observers.clear();
      for (const observer of pendingObservers) {
        observer.publication.fechar();
        for (const socket of observer.sockets) socket.terminate();
      }
      clients.clear();
      for (const socket of wss.clients) socket.terminate();

      await new Promise<void>((resolve) => {
        wss.close(() => resolve());
      });
    },
  };
}
