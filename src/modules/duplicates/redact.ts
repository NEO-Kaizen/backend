import {
  buildCompletedRequestTemplate,
  buildOpenRequestTemplate,
  COMPLETED_REQUEST_REDACTION_VERSION,
  OPEN_REQUEST_REDACTION_VERSION,
  type PublicRequestTemplate,
} from "./template.ts";

/**
 * Gate de PII do texto de Solicitações no corpus de duplicidade (issues #210 e
 * #277; regras em `docs/rules/duplicate-detection.md`).
 *
 * O mesmo gate cobre abertas e concluídas: é um gate, não mascaramento parcial.
 * Se qualquer padrão casar no título ou no resumo, os dois campos caem para o
 * template de fallback e o texto bruto nunca é publicado. Nomes sem contexto
 * podem passar; por isso a flag nasce desligada e o canário de RN04 é
 * obrigatório.
 *
 * O gate é conservador por desenho: CPF/CNPJ são detectados pelo formato, sem
 * validar dígito verificador. Um número inválido digitado por engano continua
 * sendo PII e não pode escapar.
 */
const PII_PATTERNS: readonly RegExp[] = [
  // E-mail.
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,
  // CPF com separadores opcionais, inclusive duplos ("123.456.789 - 00").
  /\b\d{3}\s*[./-]?\s*\d{3}\s*[./-]?\s*\d{3}\s*[./-]?\s*\d{2}\b/,
  // CNPJ numérico ou alfanumérico ("12.ABC.345/01DE-35"), com separadores
  // opcionais; os dois dígitos finais continuam numéricos.
  /\b[A-Z0-9]{2}\s*[./-]?\s*[A-Z0-9]{3}\s*[./-]?\s*[A-Z0-9]{3}\s*[./-]?\s*[A-Z0-9]{4}\s*[./-]?\s*\d{2}\b/i,
  // Telefone com DDD e +55 opcional ("(11) 99999 - 8888").
  /(?<!\d)\(?\d{2}\)?\s*9?\d{4}\s*[.-]?\s*\d{4}\b/,
  // Celular de 9 dígitos sem DDD ("99999-8888").
  /(?<!\d)9\d{4}\s*[.-]?\s*\d{4}\b/,
  // RG canônico, com dígito verificador numérico ou X.
  /\b\d{1,2}(?:\s*[.-]\s*|\s+)\d{3}(?:\s*[.-]\s*|\s+)\d{3}(?:\s*[.-]\s*|\s+)[\dXx]\b/,
  // RG de 8 dígitos no formato 2.3.3, com ou sem rótulo. O grupo inicial de
  // dois dígitos evita "R$ 1.500.000" e "2.000.000 de registros"; números no
  // mesmo formato, como "10.000.000", caem no gate por conservadorismo.
  /\b\d{2}(?:\s*[.-]\s*|\s+)\d{3}(?:\s*[.-]\s*|\s+)\d{3}\b/,
  // RG com contexto explícito, inclusive quando o formato não tem separador.
  /\bRG\s*:?\s*\d{1,2}\s*[.-]?\s*\d{3}\s*[.-]?\s*\d{3}\s*[.-]?\s*[\dXx]?\b/i,
  // CEP com separadores opcionais.
  /\b\d{5}\s*[.-]?\s*\d{3}\b/,
  // Placa antiga com hífen, sem depender de caixa ("ABC-1234", "abc-1234").
  /\b[A-Z]{3}-\d{4}\b/i,
  // Placa antiga sem hífen exige caixa alta ("ABC1234"); assim "ano2026" não
  // é tratado como placa.
  /\b[A-Z]{3}\d{4}\b/,
  // Mercosul tem letra na quarta posição e não colide com anos ("abc1d23").
  /\b[A-Z]{3}-?\d[A-Z]\d{2}\b/i,
  // Placa com espaço: em caixa alta basta o formato; em minúsculas exige o
  // contexto abaixo para não casar "no ano 2026" nem "com 2026 clientes".
  /\b[A-Z]{3}\s\d{4}\b/,
  /\b[A-Z]{3}\s\d[A-Z]\d{2}\b/,
  /\b(?:placa|ve[íi]culo)\s*:?\s*[A-Z]{3}\s\d{4}\b/i,
  /\b(?:placa|ve[íi]culo)\s*:?\s*[A-Z]{3}\s\d[A-Z]\d{2}\b/i,
  // Sequência longa de dígitos (CPF/CNPJ/CEP/telefone sem máscara etc.).
  /\b\d{7,}\b/,
];

/** `true` quando o texto contém qualquer padrão de PII do gate. */
export function containsPersonalData(text: string): boolean {
  return PII_PATTERNS.some((pattern) => pattern.test(text));
}

export interface RedactedProjectionText {
  title: string;
  summary: string;
  redactionVersion: string;
}

export interface RedactedProjectionTextInput {
  title: string;
  description: string;
  problem: string;
  category: string;
  createdAt: Date | string;
}

/**
 * Monta o texto público de uma Solicitação com o gate de PII compartilhado
 * entre abertas e concluídas. O resumo é a descrição seguida do problema; se o
 * gate casar em qualquer um dos campos ou se título/resumo ficarem vazios após
 * `trim()`, usa o título/resumo e a versão do template de fallback recebido.
 */
export function buildRedactedProjectionText(
  input: Pick<RedactedProjectionTextInput, "title" | "description" | "problem">,
  fallback: PublicRequestTemplate,
  approvedRedactionVersion: string,
): RedactedProjectionText {
  const title = input.title.trim();
  const summary = [input.description.trim(), input.problem.trim()]
    .filter((part) => part.length > 0)
    .join("\n\n");

  if (
    title.length === 0 ||
    summary.length === 0 ||
    containsPersonalData(title) ||
    containsPersonalData(summary)
  ) {
    return {
      title: fallback.title,
      summary: fallback.summary,
      redactionVersion: fallback.redactionVersion,
    };
  }

  return {
    title,
    summary,
    redactionVersion: approvedRedactionVersion,
  };
}

/** Texto público de uma Solicitação concluída (`v1-regex` / `v1-template`). */
export function buildCompletedProjectionText(
  input: RedactedProjectionTextInput,
): RedactedProjectionText {
  const fallback = buildCompletedRequestTemplate({
    category: input.category,
    createdAt: input.createdAt,
  });

  return buildRedactedProjectionText(input, fallback, COMPLETED_REQUEST_REDACTION_VERSION);
}

/** Texto público de uma Solicitação aberta (`v1-open-regex` / `v1-open-template`). */
export function buildOpenProjectionText(
  input: RedactedProjectionTextInput,
): RedactedProjectionText {
  const fallback = buildOpenRequestTemplate({
    category: input.category,
    createdAt: input.createdAt,
  });

  return buildRedactedProjectionText(input, fallback, OPEN_REQUEST_REDACTION_VERSION);
}
