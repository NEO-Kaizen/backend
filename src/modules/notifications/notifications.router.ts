import express from "express";
import { authMiddleware, nonRenewingAuthMiddleware } from "../../shared/middleware/auth.ts";
import {
  getUnreadCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  streamNotifications,
} from "./notifications.controller.ts";

const notificationsRoutes = express.Router();

// Toda a plataforma de Notificações exige sessão (cookie JWT). O destinatário
// é sempre o usuário autenticado — nunca um id enviado pelo cliente.
// SSE e polling não representam atividade do usuário: validam a sessão sem
// deslocar a janela de inatividade (RF23).
notificationsRoutes.get("/stream", nonRenewingAuthMiddleware, streamNotifications);
notificationsRoutes.get("/unread-count", nonRenewingAuthMiddleware, getUnreadCount);
notificationsRoutes.get("/", nonRenewingAuthMiddleware, listNotifications);

notificationsRoutes.use(authMiddleware);

notificationsRoutes.patch("/read-all", markAllNotificationsRead);
notificationsRoutes.patch("/:notificationId/read", markNotificationRead);

export default notificationsRoutes;
