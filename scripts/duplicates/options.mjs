/**
 * Opções de linha de comando compartilhadas pelos scripts de duplicidade.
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
