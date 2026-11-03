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
    keep: { type: "boolean", default: false },
    out: { type: "string", default: "apps/desktop/e2e/test-results/mac" },
  },
});

const root = resolve(import.meta.dirname, "../..");
const remoteRoot = "/Users/runner/workspaces/avazal-e2e";
const remoteBundle = `${remoteRoot}.bundle`;
const remoteResults = `${remoteRoot}-results.tgz`;
const remotePath =
  "$HOME/.bun/bin:$HOME/.local/bin:$HOME/.local/node/bin:/opt/homebrew/bin:/opt/homebrew/opt/postgresql@14/bin:$PATH";

const stream =
  (target: NodeJS.WriteStream) =>
  (data: Uint8Array): void => {
    target.write(data);
  };

const run = async (box: Devbox, script: string) => {
  const result = await box.shell(
    `export PATH="${remotePath}"; set -e; ${script}`,
    {
      onStdout: stream(process.stdout),
      onStderr: stream(process.stderr),
    }
  );
  return result.exitCode ?? 1;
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
  const specs = positionals.map((spec) => JSON.stringify(spec)).join(" ");
  const grep =
    values.grep === "" ? "" : `--grep ${JSON.stringify(values.grep)}`;
  return `E2E_SERVICES=private E2E_DESKTOP_VISIBLE=1 E2E_DESKTOP_RECORD=1 bun run test:e2e:desktop ${grep} ${specs}`;
};

const client = createDevboxClient();
const box = await client.devboxes.get(values.devbox);
const bundle = bundleHead();
let exitCode = 1;
try {
  await box.start();
  await box.fs.upload(bundle.path, remoteBundle);
  const setup = await run(
    box,
    `if [ ! -d ${remoteRoot}/.git ]; then git clone -q ${remoteBundle} ${remoteRoot}; fi
     cd ${remoteRoot}
     git fetch -q ${remoteBundle} HEAD
     git checkout -q --force FETCH_HEAD
     git clean -qfdx -e node_modules -e apps/desktop/.qa-app
     bash scripts/cloud/setup.sh`
  );
  if (setup !== 0) {
    throw new Error(`devbox setup failed with exit code ${setup}`);
  }
  exitCode = await run(box, `cd ${remoteRoot} && ${testCommand()}`);
  const out = resolve(root, values.out);
  mkdirSync(out, { recursive: true });
  const screenshot = await box.display.screenshot();
  writeFileSync(join(out, "desktop.png"), screenshot.png);
  await run(
    box,
    `cd ${remoteRoot}/apps/desktop/e2e && tar -czf ${remoteResults} test-results 2>/dev/null || tar -czf ${remoteResults} --files-from /dev/null`
  );
  const archive = join(bundle.dir, "results.tgz");
  await box.fs.download(remoteResults, archive);
  execFileSync("tar", ["-xzf", archive, "-C", out]);
  process.stdout.write(`mac results in ${out} (exit ${exitCode})\n`);
} finally {
  rmSync(bundle.dir, { recursive: true, force: true });
  if (!values.keep) {
    await box.stop().catch(() => undefined);
  }
  client.close();
}
process.exit(exitCode);
