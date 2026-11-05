import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { createDevboxClient, type Devbox } from "@namespacelabs/sdk/devbox";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    devbox: {
      type: "string",
      default: process.env.NSC_DEVBOX ?? "avazal-e2e-mac",
    },
    grep: { type: "string", default: "@macos" },
    command: { type: "string", default: "" },
    results: { type: "string", default: "apps/desktop/e2e/test-results" },
    stop: { type: "boolean", default: false },
    out: { type: "string", default: "apps/desktop/e2e/test-results/mac" },
  },
});

const root = resolve(import.meta.dirname, "../..");
const runId = `${Date.now().toString(36)}-${process.pid}`;
const remoteRoot = `/Users/runner/workspaces/avazal-e2e-${runId}`;
const remoteBundle = `${remoteRoot}.bundle`;
const remoteResults = `${remoteRoot}-results.tgz`;
const remotePath =
  "$HOME/.bun/bin:$HOME/.local/bin:$HOME/.local/node/bin:/opt/homebrew/opt/postgresql@17/bin:/opt/homebrew/bin:$PATH";

const POLL_MS = 10_000;
const LOG_TAIL_BYTES = 40_000;
const EXIT_STATUS = /exit=(\d+)/;
const TRAILING_OK = /ok\n$/;
let runCount = 0;

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));

const retrying = async <A>(
  attempt: () => Promise<A>,
  tries = 6
): Promise<A> => {
  for (let left = tries; ; left--) {
    try {
      return await attempt();
    } catch (error) {
      if (left <= 1) {
        throw error;
      }
      await pause(POLL_MS);
    }
  }
};

const shell = (box: Devbox, script: string) =>
  retrying(() => box.shell(`${script}\necho ok`));

const run = async (box: Devbox, script: string) => {
  runCount += 1;
  const base = `${remoteRoot}-run-${runCount}`;
  const body = Buffer.from(
    `export PATH="${remotePath}"\nset -e\n${script}\n`
  ).toString("base64");
  await shell(
    box,
    `echo ${body} | base64 -d > ${base}.sh && nohup bash -c 'bash ${base}.sh > ${base}.log 2>&1; echo $? > ${base}.exit' > /dev/null 2>&1 &`
  );
  for (;;) {
    await pause(POLL_MS);
    const status = await shell(
      box,
      `if [ -f ${base}.exit ]; then echo "exit=$(cat ${base}.exit)"; else echo running; fi`
    );
    const exit = EXIT_STATUS.exec(status.stdout)?.[1];
    if (exit !== undefined) {
      const tail = await shell(box, `tail -c ${LOG_TAIL_BYTES} ${base}.log`);
      process.stdout.write(tail.stdout.replace(TRAILING_OK, ""));
      return Number(exit);
    }
  }
};

const bundleHead = () => {
  const dir = mkdtempSync(join(tmpdir(), "avazal-mac-"));
  const path = join(dir, "head.bundle");
  execFileSync("git", ["bundle", "create", path, "HEAD"], {
    cwd: root,
    stdio: "ignore",
  });
  return { dir, path };
};

const testCommand = () => {
  if (values.command !== "") {
    return values.command;
  }
  const specs = positionals.map((spec) => JSON.stringify(spec)).join(" ");
  const grep =
    values.grep === "" ? "" : `--grep ${JSON.stringify(values.grep)}`;
  return `E2E_SERVICES=private E2E_DESKTOP_VISIBLE=1 E2E_DESKTOP_RECORD=1 bun run test:e2e:desktop ${grep} ${specs}`;
};

const client = createDevboxClient();
const box = await client.devboxes.get(String(values.devbox));
const bundle = bundleHead();
let exitCode = 1;
try {
  await box.start();
  await box.fs.upload(bundle.path, remoteBundle);
  const setup = await run(
    box,
    `git clone -q ${remoteBundle} ${remoteRoot}
     cd ${remoteRoot}
     bash scripts/cloud/setup.sh`
  );
  if (setup !== 0) {
    throw new Error(`devbox setup failed with exit code ${setup}`);
  }
  exitCode = await run(box, `cd ${remoteRoot} && ${testCommand()}`);
  const out = resolve(root, String(values.out));
  mkdirSync(out, { recursive: true });
  await box.display
    .screenshot()
    .then((screenshot) =>
      writeFileSync(join(out, "desktop.png"), screenshot.png)
    )
    .catch((error: unknown) =>
      process.stderr.write(`desktop screenshot failed: ${String(error)}\n`)
    );
  await run(
    box,
    `cd ${remoteRoot}/${values.results}/.. && tar -czf ${remoteResults} ${String(values.results).split("/").at(-1) ?? "test-results"} 2>/dev/null || tar -czf ${remoteResults} --files-from /dev/null`
  );
  const archive = join(bundle.dir, "results.tgz");
  await box.fs
    .download(remoteResults, archive)
    .then(() => execFileSync("tar", ["-xzf", archive, "-C", out]))
    .catch((error: unknown) =>
      process.stderr.write(`results download failed: ${String(error)}\n`)
    );
  process.stdout.write(`mac results in ${out} (exit ${exitCode})\n`);
} finally {
  rmSync(bundle.dir, { recursive: true, force: true });
  await shell(
    box,
    `rm -rf ${remoteRoot} ${remoteBundle} ${remoteResults} ${remoteRoot}-run-*`
  ).catch(() => undefined);
  if (values.stop) {
    await box.stop().catch(() => undefined);
  }
  client.close();
}
process.exit(exitCode);
