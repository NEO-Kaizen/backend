import type { NextFunction, Request, Response } from "express";
import { AppError } from "../errors/AppError.ts";
import { ValidationError } from "../errors/ValidationError.ts";

/** Erro do body-parser para JSON malformado: `SyntaxError` com `type` adicionado. */
function hasEntityParseFailedType(err: Error): boolean {
  return err instanceof SyntaxError && "type" in err && err.type === "entity.parse.failed";
}

export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    const body: Record<string, unknown> = {
      status: "error",
      statusCode: err.statusCode,
      message: err.message,
    };

    // Código de erro estável para a UI (ver `docs/rules/requests-lifecycle.md`).
    if (err.code) {
      body.code = err.code;
    }

    // Erros de validação (422) incluem os erros por campo no formato da UI
    // (chave → mensagem) — opcional, não altera o envelope dos demais.
    const fields = (err as Partial<ValidationError>).fields;
    if (fields && Object.keys(fields).length > 0) {
      body.fields = fields;
    }

    res.status(err.statusCode).json(body);
    return;
  }

  // Corpo malformado (body-parser): o erro carrega o texto bruto em `body`,
  // que pode ser a Demanda ou PII do solicitante. Nunca logar o objeto nem
  // devolver a mensagem do parser ao cliente.
  if (hasEntityParseFailedType(err)) {
    console.warn("[JSON inválido]", req.method, req.path);
    res.status(400).json({
      status: "error",
      statusCode: 400,
      message: "JSON inválido.",
    });
    return;
  }

  const maybeHttp = err as Partial<AppError> & { status?: number };
  const statusCode = maybeHttp.status ?? maybeHttp.statusCode ?? 500;

  const { name, message, stack } = err;
  console.error("[Erro não tratado]", req.path, { name, message, stack });

  res.status(statusCode).json({
    status: "error",
    statusCode,
    message: statusCode >= 500 ? "Erro interno do servidor" : err.message,
  });
}
