import express from "express";
import path from "node:path";
import router from "./router.ts";
import cors from "cors";
import { errorHandler } from "./shared/middleware/errorHandler.ts";
import Config from "./configs.ts";
import cookieParser from "cookie-parser";
import { setupSwagger } from "./docs/swagger.ts";
import { bootstrapConnectors } from "./modules/connectors/bootstrap.ts";

// Composição do app: registra a porta do canal de e-mail antes de qualquer
// requisição, inclusive em harnesses que importam `app` diretamente (e2e).
bootstrapConnectors();

const app = express();

app.use(
  cors({
    origin: Config.CORS_ORIGINS,
    credentials: true,
    exposedHeaders: ["Content-Disposition"],
  }),
);

app.disable("x-powered-by");

app.use(cookieParser());

// Apenas assets públicos do portal e avatares são servidos estaticamente. Os
// anexos vivem em ATTACHMENT_DIR (privado) e só saem pela rota autorizada.
const uploadRoot = path.resolve(Config.UPLOAD_DIR);
app.use("/uploads/portal", express.static(path.join(uploadRoot, "portal"), { fallthrough: false }));
app.use(
  "/uploads/avatars",
  express.static(path.join(uploadRoot, "avatars"), { fallthrough: false }),
);

app.use(express.json());

app.use(router);

// Documentação da API (Swagger UI) — disponível somente em desenvolvimento
// e quando SWAGGER_ENABLED=true. Nunca exposto em produção.
if (Config.NODE_ENV === "development" && Config.SWAGGER_ENABLED) {
  setupSwagger(app);
}

//rotas sempre acima disso:
app.use(errorHandler);
export { app };
