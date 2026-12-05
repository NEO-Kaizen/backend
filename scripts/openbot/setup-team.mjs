#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const SHARED = process.env.OPENBOT_SHARED_DIR ?? join(homedir(), "OpenBot", "Shared");
const TEAM = join(SHARED, "neo-kaizen-team");
const CHECKOUT = join(SHARED, "neo-kaizen", "backend");
const BASE = "feat/244-rf21-chat";
const CLONE_URL = "git@github.com:NEO-Kaizen/backend.git";

const args = new Set(process.argv.slice(2));
const clone = args.has("--clone");
const update = args.has("--update");

function log(message) {
  process.stdout.write(`${message}\n`);
}

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { stdio: "inherit", ...options });
  if (result.status !== 0) fail(`Falhou: ${command} ${commandArgs.join(" ")}`);
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 24) {
  fail(
    `Node 24+ é necessário. Node atual: ${process.version}. Use: source ~/.nvm/nvm.sh && nvm use 24`,
  );
}

log(`Repo: ${REPO}`);
log(`Team: ${TEAM}`);

mkdirSync(TEAM, { recursive: true });

const skillsSource = join(REPO, ".opencode", "skills");
const skillsTarget = join(TEAM, "skills");
if (!existsSync(skillsSource)) fail(`Skills não encontradas em ${skillsSource}`);
rmSync(skillsTarget, { recursive: true, force: true });
cpSync(skillsSource, skillsTarget, { recursive: true });
log(`Skills sincronizadas em ${skillsTarget}`);

for (const [source, target] of [
  [join(REPO, "docs", "agents", "coworking.md"), join(TEAM, "COWORKING.md")],
  [join(REPO, "docs", "agents", "openbot-bootstrap.md"), join(TEAM, "BOOTSTRAP.md")],
]) {
  if (!existsSync(source)) fail(`Arquivo não encontrado: ${source}`);
  cpSync(source, target);
  log(`Copiado: ${target}`);
}

const promptPath = join(TEAM, "PROMPT.md");
writeFileSync(
  promptPath,
  [
    `Leia ${join(TEAM, "BOOTSTRAP.md")} e execute exatamente os passos.`,
    "Crie os quatro agentes e o canal, use o modelo DeepSeek 4.1 1017 (deepseek-v4.1-flash-1017),",
    "desligue Computer Use, peça aprovação para desligar o co-author dos commits e grave o resultado em team.json.",
    "Não inicie trabalho nas issues.",
    "",
  ].join("\n"),
);
log(`Prompt: ${promptPath}`);

if (clone && !existsSync(CHECKOUT)) {
  log(`Clonando ${CLONE_URL} em ${CHECKOUT}`);
  mkdirSync(join(SHARED, "neo-kaizen"), { recursive: true });
  run("git", ["clone", CLONE_URL, CHECKOUT]);
}

if ((clone || update) && existsSync(CHECKOUT)) {
  log("Atualizando o checkout compartilhado");
  run("git", ["fetch", "origin", "--prune"], { cwd: CHECKOUT });
  run("git", ["switch", "--detach", `origin/${BASE}`], { cwd: CHECKOUT });
}

if (clone && existsSync(CHECKOUT)) {
  if (existsSync(join(CHECKOUT, ".env"))) {
    fail(
      `Remova ${join(CHECKOUT, ".env")}: o teste manual não pode usar o .env de desenvolvimento.`,
    );
  }
  log("Instalando dependências no checkout compartilhado");
  run("npm", ["ci"], {
    cwd: CHECKOUT,
    env: { ...process.env, PATH: `${dirname(process.execPath)}:${process.env.PATH ?? ""}` },
  });
}

log("");
log("Pronto. Cole no chat de um bot existente do OpenBot:");
log("");
log(`  ${promptPath}`);
log("");
log("Conteúdo:");
log("");
log(readFileSync(promptPath, "utf8").trim());
