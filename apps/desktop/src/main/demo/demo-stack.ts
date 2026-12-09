import { spawn } from "node:child_process";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { Data } from "effect";
import { DemoFailure, type DemoProblem } from "./demo-state";

class DemoScriptFailed extends Data.TaggedError("DemoScriptFailed")<{
  readonly command: string;
  readonly code: number | null;
  readonly message: string;
}> {}

export interface DemoConfig {
  readonly root: string;
  readonly script: string;
  readonly stateDir: string;
}

const HEALTH_TIMEOUT_MS = 2000;
const PROGRESS_POLL_MS = 250;
const OUTPUT_CHARS = 4000;
const DETAIL_LINES = 6;
const PROGRESS_FILES = ["services.env", "gmail.pid", "web.pid"];

const PREFLIGHT_PROBLEMS: Record<string, DemoProblem> = {
  "no-bun": {
    title: "Bun isn't installed",
    fix: "Install Bun from bun.sh, then try again.",
    detail: "",
  },
  "docker-stopped": {
    title: "Docker isn't running",
    fix: "Open Docker Desktop, wait until it says it's running, then try again.",
    detail: "",
  },
  "no-postgres": {
    title: "Postgres isn't available",
    fix: "Install Docker Desktop from docker.com and open it, then try again.",
    detail: "",
  },
};

const lastLines = (output: string) =>
  output.trim().split("\n").slice(-DETAIL_LINES).join("\n");

export const runScript = (
  cwd: string,
  command: string,
  args: readonly string[]
) =>
  new Promise<string>((done, fail) => {
    const child = spawn(command, args, {
      cwd,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const keep = (chunk: Buffer) => {
      output = (output + chunk.toString()).slice(-OUTPUT_CHARS);
    };
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    child.on("error", fail);
    child.on("close", (code) =>
      code === 0
        ? done(output)
        : fail(
            new DemoScriptFailed({
              command,
              code,
              message: lastLines(output) || `${command} exited ${code}`,
            })
          )
    );
  });

export const stackHealthy = (apiUrl: string) =>
  fetch(new URL("/healthz", apiUrl), {
    signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
  }).then(
    (response) => response.ok,
    () => false
  );

const writtenSince = (file: string, since: number) =>
  stat(file).then(
    ({ mtimeMs }) => mtimeMs >= since,
    () => false
  );

const watchProgress = (
  stateDir: string,
  since: number,
  report: (step: number) => void
) => {
  let reached = 0;
  const timer = setInterval(async () => {
    while (
      reached < PROGRESS_FILES.length &&
      (await writtenSince(join(stateDir, PROGRESS_FILES[reached] ?? ""), since))
    ) {
      reached += 1;
      report(reached);
    }
  }, PROGRESS_POLL_MS);
  return () => clearInterval(timer);
};

export const startStack = async (
  demo: DemoConfig,
  report: (step: number) => void
) => {
  const preflight = (
    await runScript(demo.root, "bash", [
      join(demo.root, "scripts/demo/desktop.sh"),
      "preflight",
    ])
  ).trim();
  const problem = PREFLIGHT_PROBLEMS[preflight];
  if (problem) {
    throw new DemoFailure(problem);
  }
  if (preflight === "db-up") {
    await runScript(demo.root, "bun", ["run", "db:up"]);
  }
  const stop = watchProgress(demo.stateDir, Date.now() - 1000, report);
  try {
    await runScript(demo.root, "bash", [demo.script, "up"]);
  } finally {
    stop();
  }
};
