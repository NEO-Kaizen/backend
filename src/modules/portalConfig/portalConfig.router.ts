import express from "express";
import { authMiddleware } from "../../shared/middleware/auth.ts";
import { PORTAL_SECTION_READ_KEYS } from "../../shared/access/portalSections.ts";
import {
  requireAnyPermission,
  requirePermission,
} from "../../shared/middleware/requirePermission.ts";
import { uploadAssetFields, validateAssetSizes } from "../../shared/middleware/uploadAssets.ts";
import { requireBaseAdministrator } from "./requireBaseAdministrator.ts";
import {
  getDuplicateDetection,
  exportSql,
  getSections,
  getConfig,
  updateAccess,
  updateAssets,
  updateCategories,
  updateDashboardInactivityThreshold,
  updateDuplicateDetection,
  updateIdentity,
  updatePrioritizationWeights,
  updateStatuses,
  updateTheme,
} from "./portalConfig.controller.ts";

const portalConfigRoutes = express.Router();

// R1 — projeção pública da configuração (sem chave, sem sessão).
portalConfigRoutes.get("/", getConfig);

// Visão administrativa e edições exigem sessão; cada seção decide pela própria
// chave (contrato RBAC § 3.7).
portalConfigRoutes.use(authMiddleware);

portalConfigRoutes.get("/export.sql", requireBaseAdministrator, exportSql);

// R0 — devolve apenas as seções que o ator pode ler.
portalConfigRoutes.get("/sections", requireAnyPermission(PORTAL_SECTION_READ_KEYS), getSections);
// A seção de duplicidade não faz parte de `PortalSections` (nem da projeção
// pública): tem leitura dedicada, com a mesma chave do bloco de configurações.
portalConfigRoutes.get(
  "/duplicates",
  requirePermission("portal_setting:read"),
  getDuplicateDetection,
);

portalConfigRoutes.patch("/access", requirePermission("portal_setting:manage"), updateAccess);
portalConfigRoutes.patch(
  "/inactivity-threshold",
  requirePermission("portal_setting:manage"),
  updateDashboardInactivityThreshold,
);
portalConfigRoutes.patch("/identity", requirePermission("portal_setting:manage"), updateIdentity);
portalConfigRoutes.patch("/theme", requirePermission("theme:manage"), updateTheme);
// O gate vem antes do upload para não processar multipart de uma seção negada.
portalConfigRoutes.patch(
  "/assets",
  requirePermission("theme:manage"),
  uploadAssetFields,
  validateAssetSizes,
  updateAssets,
);
portalConfigRoutes.patch("/categories", requirePermission("category:manage"), updateCategories);
portalConfigRoutes.patch("/statuses", requirePermission("status:manage"), updateStatuses);
portalConfigRoutes.patch(
  "/duplicates",
  requirePermission("portal_setting:manage"),
  updateDuplicateDetection,
);
portalConfigRoutes.patch(
  "/prioritization-weights",
  requirePermission("prioritization_config:manage"),
  updatePrioritizationWeights,
);

export default portalConfigRoutes;
