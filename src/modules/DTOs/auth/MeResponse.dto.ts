import type { ProfileReference } from "../../../shared/types/profile.ts";
import type { EffectivePermission } from "../../../shared/catalog/permissionCatalog.ts";
import type { SessionInfoDTO } from "./SessionInfo.dto.ts";

export interface MeResponseDTO {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  profile: ProfileReference;
  mustChangePassword: boolean;
  /** Lista efetiva do Perfil vigente, na ordem do catálogo de Permissões (§ 8). */
  permissions: EffectivePermission[];
  /** Janela de inatividade vigente e relógio do servidor (RF23). */
  session: SessionInfoDTO;
}
