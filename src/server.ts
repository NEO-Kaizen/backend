import Config from "./configs.ts";
import { listenAppServer } from "./bootstrap.ts";
import { bootstrapDuplicateIndex } from "./modules/duplicates/bootstrap.ts";
import { ensureDefaultAssets } from "./shared/utils/ensureDefaultAssets.ts";
import { startOperationExecutor } from "./modules/connectors/emailOperationExecutor.ts";

const PORT = Number(Config.PORT);

// Ensure default portal assets exist in uploads/portal (no volume persistence, copy defaults)
await ensureDefaultAssets().catch((e) => console.warn("[assets] ensureDefaultAssets failed", e));

const appServer = await listenAppServer(PORT);

console.log(`Server running on http://localhost:${PORT}`);

// Índice de duplicidade: build fora do caminho da requisição, depois do
// listen. Falha de build não derruba o servidor (issue #209).
void bootstrapDuplicateIndex();

// Executor das Operações duráveis de e-mail: recupera pendências sem broker
// externo (RF31 / ADR 0019).
const stopOperationExecutor = startOperationExecutor();

const shutdown = (): void => {
  void (async () => {
    // Interrompe e aguarda a varredura em andamento antes de fechar o HTTP.
    await stopOperationExecutor();
    await appServer.close();
  })().catch((error: unknown) => {
    console.error("[server] falha no shutdown do servidor HTTP", error);
    process.exitCode = 1;
  });
};

process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
