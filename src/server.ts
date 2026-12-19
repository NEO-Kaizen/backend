import Config from "./configs.ts";
import { listenAppServer } from "./bootstrap.ts";
import { bootstrapDuplicateIndex } from "./modules/duplicates/bootstrap.ts";
import { ensureDefaultAssets } from "./shared/utils/ensureDefaultAssets.ts";
import { bootstrapConnectors } from "./modules/connectors/bootstrap.ts";
import { startOperationExecutor } from "./modules/connectors/emailOperationExecutor.ts";

const PORT = Number(Config.PORT);

// Registro explícito da porta do canal de e-mail antes de qualquer requisição.
bootstrapConnectors();

// Ensure default portal assets exist in uploads/portal (no volume persistence, copy defaults)
await ensureDefaultAssets().catch((e) => console.warn("[assets] ensureDefaultAssets failed", e));

await listenAppServer(PORT);

console.log(`Server running on http://localhost:${PORT}`);

// Índice de duplicidade: build fora do caminho da requisição, depois do
// listen. Falha de build não derruba o servidor (issue #209).
void bootstrapDuplicateIndex();

// Executor das Operações duráveis de e-mail: recupera pendências sem broker
// externo (RF31 / ADR 0019).
startOperationExecutor();
