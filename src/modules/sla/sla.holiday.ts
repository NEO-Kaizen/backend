/**
 * Identidade de um feriado dentro da versão: data, escopo e valor do escopo
 * (UF no estadual, código IBGE no municipal). Nome e descrição são atributos:
 * trocá-los mantém a identidade e a auditoria registra remoção e criação.
 */
export interface SlaHolidayIdentity {
  readonly date: string;
  readonly scope: string;
  readonly scopeValue: string | null;
}

/**
 * Chave usada para comparar feriados na validação e na auditoria. A mesma
 * identidade evita que as duas camadas divirjam sobre o que é "o mesmo feriado".
 */
export function slaHolidayKey(holiday: SlaHolidayIdentity): string {
  return `${holiday.date}:${holiday.scope}:${holiday.scopeValue ?? ""}`;
}
