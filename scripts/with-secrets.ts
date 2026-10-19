#!/usr/bin/env bun
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { spawn } from "bun";

const REPO_ROOT = resolve(import.meta.dirname, "..");
const LOCAL_ENV_PATH = join(REPO_ROOT, ".env.local");
const INFISICAL_DIR = join(homedir(), ".infisical");
const NON_SESSION_FILES = new Set(["migration-notice.json"]);
const PROJECT_ID: string = JSON.parse(
  readFileSync(join(REPO_ROOT, ".infisical.json"), "utf8")
).workspaceId;

const fail = (message: string): never => {
  console.error(`[with-secrets] ${message}`);
  process.exit(1);
};

const parseArgs = (argv: string[]) => {
  const separatorIndex = argv.indexOf("--");
  const env = argv
    .slice(0, separatorIndex)
    .find((arg) => arg.startsWith("--env="))
    ?.slice("--env=".length);
  const command = argv.slice(separatorIndex + 1);
  if (separatorIndex === -1 || !env || command.length === 0) {
    return fail("usage: with-secrets.ts --env=<env> -- <command>");
  }
  return { env, command };
};

const isInfisicalLoggedIn = () =>
  existsSync(INFISICAL_DIR) &&
  readdirSync(INFISICAL_DIR).some((file) => !NON_SESSION_FILES.has(file));

const resolveCommand = ({ env, command }: ReturnType<typeof parseArgs>) => {
  if (isInfisicalLoggedIn()) {
    return [
      "infisical",
      "run",
      `--env=${env}`,
      `--projectId=${PROJECT_ID}`,
      "--recursive",
      "--silent",
      "--",
      ...command,
    ];
  }
  if (existsSync(LOCAL_ENV_PATH)) {
    console.error(
      "[with-secrets] Infisical not set up on this machine; using .env.local + process.env"
    );
    return command;
  }
  return fail(
    "Infisical is not set up and .env.local is missing. Run `infisical login`."
  );
};

const strippedKeys = Object.keys(process.env).filter((key) =>
  key.startsWith("INFISICAL_")
);
if (strippedKeys.length > 0) {
  console.error(
    `[with-secrets] ignoring shell Infisical vars: ${strippedKeys.join(", ")}`
  );
}
const childEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !strippedKeys.includes(key))
);

const proc = spawn(resolveCommand(parseArgs(process.argv.slice(2))), {
  cwd: REPO_ROOT,
  stdio: ["inherit", "inherit", "inherit"],
  env: childEnv,
});
process.on("SIGINT", () => undefined);
process.on("SIGTERM", () => proc.kill("SIGTERM"));
process.exit(await proc.exited);
