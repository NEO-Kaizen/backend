import authPaths from "./auth.ts";
import requestsPaths from "./requests.ts";
import usersPaths from "./users.ts";
import profilesPaths from "./profiles.ts";
import queuePaths from "./queue.ts";
import portalConfigPaths from "./portalConfig.ts";
import prioritizationPaths from "./prioritization.ts";
import reportsPaths from "./reports.ts";
import exportPresetsPaths from "./exportPresets.ts";
import auditHistoryPaths from "./auditHistory.ts";
import internalNotesPaths from "./internalNotes.ts";
import pendingItemsPaths from "./pendingItems.ts";
import notificationsPaths from "./notifications.ts";
import attachmentsPaths from "./attachments.ts";
import conversationPaths from "./conversation.ts";
import slaPaths from "./sla.ts";
import slaPolicyPaths from "./slaPolicy.ts";
import connectorsPaths from "./connectors.ts";

export const paths = {
  ...authPaths,
  ...requestsPaths,
  ...usersPaths,
  ...profilesPaths,
  ...queuePaths,
  ...portalConfigPaths,
  ...prioritizationPaths,
  ...reportsPaths,
  ...exportPresetsPaths,
  ...auditHistoryPaths,
  ...internalNotesPaths,
  ...pendingItemsPaths,
  ...notificationsPaths,
  ...attachmentsPaths,
  ...conversationPaths,
  ...slaPaths,
  ...slaPolicyPaths,
  ...connectorsPaths,
} as const;
