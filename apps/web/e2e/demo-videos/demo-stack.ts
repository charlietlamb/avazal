import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const port = (name: string, fallback: number) =>
  Number(process.env[name] ?? fallback);

const local = (portNumber: number) => `http://127.0.0.1:${portNumber}`;

export const REPO_ROOT = fileURLToPath(
  new URL("../../../../", import.meta.url)
);

export const demoUrls = {
  web: local(port("DEMO_WEB_PORT", 3040)),
  server: local(port("DEMO_SERVER_PORT", 3041)),
  gmailControl: local(port("DEMO_GMAIL_CONTROL_PORT", 3043)),
  slackControl: local(port("DEMO_SLACK_CONTROL_PORT", 3045)),
};

const answers = async (url: string) => {
  try {
    return (await fetch(url, { signal: AbortSignal.timeout(5000) })).ok;
  } catch {
    return false;
  }
};

export const assertDemoUp = async () => {
  if (!(await answers(`${demoUrls.server}/healthz`))) {
    throw new Error(
      `the demo is not running at ${demoUrls.server}; start it with bun run demo:up`
    );
  }
};

export const resetDemo = () => {
  const result = spawnSync("bun", ["run", "demo:reset"], {
    cwd: REPO_ROOT,
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (result.status !== 0) {
    throw new Error("bun run demo:reset failed");
  }
};
