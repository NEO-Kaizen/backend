/**
 * Opções de linha de comando e utilitários compartilhados pelos scripts de
 * duplicidade.
 */
export function readOption(name, fallback, argv = process.argv) {
  const index = argv.indexOf(name);
  if (index === -1) return fallback;
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`A opção ${name} exige um valor.`);
  }
  return value;
}

export function formatMs(value) {
  return `${value.toFixed(2)} ms`;
}

export const DUPLICATE_LOAD_P95_LIMIT_MS = 800;
export const DUPLICATE_LOAD_MEMORY_LIMIT_MB = 1024;
