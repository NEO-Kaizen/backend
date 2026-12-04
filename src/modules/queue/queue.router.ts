import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { requirePermission } from "../../shared/middleware/requirePermission.ts";
import { centralizedQueue, getMetricsController } from "./queue.controller.ts";
import {
  cancelMappingAppointmentController,
  confirmMappingAppointmentController,
  createMappingAppointmentController,
  getMappingController,
  listMappingAppointmentsController,
  putMappingController,
  rescheduleMappingAppointmentController,
} from "./mapping.controller.ts";

const queueRoutes = express.Router();

// Fila e métricas: a chave faz o gate; o service aplica `queue:read` à
// Custódia do Responsável da solicitação ou do Mapeamento corrente.
queueRoutes.get("/metrics", authMiddleware, requirePermission("queue:read"), getMetricsController);

queueRoutes.get("/", authMiddleware, requirePermission("queue:read"), centralizedQueue);

// Subfluxo de Mapeamento (issue #86): leitura e escrita por chave; a Custódia
// (Responsável da solicitação ou do mapeamento corrente) é resolvida no service.
queueRoutes.get(
  "/requests/:protocol/mapping",
  authMiddleware,
  requirePermission("mapping:read"),
  getMappingController,
);

queueRoutes.put(
  "/requests/:protocol/mapping",
  authMiddleware,
  requirePermission("mapping:write"),
  putMappingController,
);

// Agendamentos de reunião (RF06 / issue #263): o gate é a chave; a Custódia é
// resolvida no service, junto do lock da solicitação.
queueRoutes.get(
  "/requests/:protocol/mapping/appointments",
  authMiddleware,
  requirePermission("mapping:read"),
  listMappingAppointmentsController,
);

queueRoutes.post(
  "/requests/:protocol/mapping/appointments",
  authMiddleware,
  requirePermission("mapping:write"),
  createMappingAppointmentController,
);

queueRoutes.post(
  "/requests/:protocol/mapping/appointments/:appointmentId/confirm",
  authMiddleware,
  requirePermission("mapping:write"),
  confirmMappingAppointmentController,
);

queueRoutes.post(
  "/requests/:protocol/mapping/appointments/:appointmentId/cancel",
  authMiddleware,
  requirePermission("mapping:write"),
  cancelMappingAppointmentController,
);

queueRoutes.post(
  "/requests/:protocol/mapping/appointments/:appointmentId/reschedule",
  authMiddleware,
  requirePermission("mapping:write"),
  rescheduleMappingAppointmentController,
);

export default queueRoutes;
