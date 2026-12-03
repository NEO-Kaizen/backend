import type { AuthenticatedUser } from "./user.ts";
import type { TokenScope } from "../utils/jwtUtil.ts";
import type { PortalSolicitationMode } from "./systemSettings.ts";
import type { EffectivePermission } from "../catalog/permissionCatalog.ts";
import type { SessionInfoDTO } from "../../modules/DTOs/auth/SessionInfo.dto.ts";

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      authScope?: TokenScope;
      /** Identificador da sessão (`sid` do JWT) usada pelo store de atividade. */
      sessionId?: string;
      /** Janela de inatividade publicada pela rota (`/auth/me`, touch). */
      sessionInfo?: SessionInfoDTO;
      /** Lista efetiva de Permissões do ator, populada pelo gate de chave. */
      permissions?: EffectivePermission[];
      /** Modo de abertura do portal vigente na request (preenchido pelo guard). */
      accessMode?: PortalSolicitationMode;
      /** Identidade pública verificada via header `X-Requester-Identity` (pendências). */
      requesterIdentity?: { name: string; email: string } | null;
      /** Protocolo verificado junto da identidade pública (anti-IDOR). */
      requesterVerifiedProtocol?: string | null;
    }
  }
}
