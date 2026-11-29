import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { CONNECTIONS_PATH } from "@avazal/schema/agents/connections/connections-api";
import { DEVICES_PATH } from "@avazal/schema/agents/devices/devices-api";
import { RUNS_PATH } from "@avazal/schema/agents/runs/runs-api";
import { expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../desktop";
import { makeCheckout, STUB_BIN, stubCalls } from "../stub-cli/stub-cli";

const SESSION = "session_01HJKLMNOPQRSTUVWXYZ";
const TASK = "task_e_68f1c2a9b0d4832c9e1f2b7a";
const DEVICE_TIMEOUT_MS = 60_000;

interface Answer {
  readonly body: unknown;
  readonly status: number;
}

interface Run {
  readonly externalUrl: string | null;
  readonly id: string;
  readonly state: string;
}

interface Snapshot {
  readonly events: readonly { readonly event: Record<string, unknown> }[];
  readonly run: Run;
}

let desktop: Desktop;
let log: string;

const api = (path: string, body?: unknown) =>
  desktop.window.evaluate(
    async ({ path: url, body: payload }): Promise<Answer> => {
      const response = await fetch(url, {
        method: payload === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      });
      const text = await response.text();
      return {
        status: response.status,
        body: text === "" ? null : JSON.parse(text),
      };
    },
    { path, body }
  );

const ok = async <A>(path: string, body?: unknown) => {
  const answer = await api(path, body);
  expect(answer.status, JSON.stringify(answer.body)).toBeLessThan(300);
  return answer.body as A;
};

const snapshot = (runId: string) => ok<Snapshot>(`${RUNS_PATH}/${runId}`);

const calls = () => stubCalls(log).map(({ cli, args }) => `${cli} ${args}`);

const linked = async (deviceId: string, cli: "claude" | "codex") =>
  ok<{ id: string }>(CONNECTIONS_PATH, { _tag: "LinkDevice", deviceId, cli });

const started = (connectionId: string, prompt: string) =>
  ok<Run>(RUNS_PATH, {
    connectionId,
    targetId: "acme/web",
    prompt,
    source: { _tag: "Direct" },
    bound: false,
  });

test.beforeEach(async ({ browser }) => {
  const root = mkdtempSync(join(tmpdir(), "avazal-checkouts-"));
  makeCheckout(root, "acme/web");
  log = join(root, "stub.log");
  desktop = await launchDesktop(undefined, undefined, {
    PATH: `${STUB_BIN}${delimiter}${process.env.PATH ?? ""}`,
    AVAZAL_STUB_LOG: log,
    AVAZAL_CHECKOUT_ROOTS: root,
    AVAZAL_DEVICE_STATUS_MS: "500",
  });
  await signInDesktop(desktop, browser);
});

test.afterEach(async () => {
  await desktop.app.close();
});

test("starts and follows up a Claude session and shows Codex status from this Mac", async () => {
  let devices: readonly { id: string; online: boolean; clis: unknown[] }[] = [];
  await expect
    .poll(
      async () => {
        devices = await ok(DEVICES_PATH);
        return devices.map(({ online, clis }) => [online, clis.length]);
      },
      { timeout: DEVICE_TIMEOUT_MS }
    )
    .toEqual([[true, 2]]);
  const [device] = devices;
  const deviceId = device?.id ?? "";

  const claude = await linked(deviceId, "claude");
  const claudeRun = await started(claude.id, "Fix the login bug");
  await expect
    .poll(async () => (await snapshot(claudeRun.id)).run.state)
    .toBe("working");
  expect((await snapshot(claudeRun.id)).run.externalUrl).toBe(
    `https://claude.ai/code/${SESSION}`
  );
  await ok(`${RUNS_PATH}/${claudeRun.id}/messages`, {
    text: "Add a test too",
    delivery: "queue",
  });
  await expect
    .poll(calls)
    .toContain(`claude -p Add a test too --cloud ${SESSION}`);

  const codex = await linked(deviceId, "codex");
  const codexRun = await started(codex.id, "Tidy the README");
  await expect
    .poll(async () => (await snapshot(codexRun.id)).run.state, {
      timeout: DEVICE_TIMEOUT_MS,
    })
    .toBe("done");
  const { events, run } = await snapshot(codexRun.id);
  expect(run.externalUrl).toBe(`https://chatgpt.com/codex/tasks/${TASK}`);
  expect(
    events
      .map(({ event }) => event)
      .filter((event) => event._tag === "StateChanged")
      .map(({ state, detail }) => [state, detail])
  ).toContainEqual([
    "done",
    "Fix the login redirect · acme/web  •  2m ago · +12 -3 in 2 files",
  ]);

  expect(calls()).toEqual(
    expect.arrayContaining([
      "claude --cloud Fix the login bug",
      "codex cloud exec --env acme/web --branch main Tidy the README",
      `codex cloud status ${TASK}`,
    ])
  );
  const worktree = stubCalls(log).find(({ args }) =>
    args.startsWith("--cloud")
  )?.cwd;
  expect(worktree).toContain("avazal-cloud-");

  for (const [run, title] of [
    [claudeRun, "Fix the login bug"],
    [codexRun, "Tidy the README"],
  ] as const) {
    await desktop.window.goto(`app://avazal/agents?run=${run.id}`);
    await expect(
      desktop.window.getByRole("main").getByText(title).first()
    ).toBeVisible();
    await desktop.window.screenshot({
      path: test.info().outputPath(`${run.id}.png`),
    });
  }
});
