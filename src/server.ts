import { app } from "./app.ts";
import { ensureAdminRootAccount } from "./bootstrap/adminRootAccount.ts";
import Config from "./configs.ts";
import { ensureDefaultAssets } from "./shared/utils/ensureDefaultAssets.ts";

const PORT = Config.PORT;

// A conta Admin Root é bootstrap de ambiente: a migration cria o Perfil e esta
// chamada garante a conta única antes de a aplicação começar a receber tráfego.
await ensureAdminRootAccount();

// Ensure default portal assets exist in uploads/portal (no volume persistence, copy defaults)
await ensureDefaultAssets().catch((e) => console.warn("[assets] ensureDefaultAssets failed", e));

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
