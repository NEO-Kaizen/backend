/**
 * Catálogo de fusos IANA servido pelo runtime (ICU do Node), sem lista
 * hardcoded: a mesma fonte alimenta a validação da Política de SLA e o
 * endpoint que monta o seletor no front, então os dois nunca divergem.
 * `Factory` é um fuso-sintoma do ICU e fica fora do catálogo aceito.
 */
export const IANA_TIMEZONES: readonly string[] = Intl.supportedValuesOf("timeZone").filter(
  (timeZone) => timeZone !== "Factory",
);

const IANA_TIMEZONE_SET = new Set<string>(IANA_TIMEZONES);

/**
 * Devolve a forma canônica IANA do fuso informado (colapsando aliases, ex.:
 * `US/Eastern` → `America/New_York`) ou `null` quando o valor não é um fuso
 * IANA conhecido. Canonicalizar antes de persistir mantém estável a
 * identidade comparada na auditoria do calendário.
 */
export function canonicalizeTimezone(timeZone: string): string | null {
  let canonical: string;
  try {
    canonical = new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
  return IANA_TIMEZONE_SET.has(canonical) ? canonical : null;
}
