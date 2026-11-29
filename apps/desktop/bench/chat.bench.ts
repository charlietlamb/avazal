import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEV_DESKTOP_SCHEME,
  desktopOpenUrl,
} from "@avazal/schema/desktop/bridge";
import { type ElectronApplication, expect, test } from "@playwright/test";
import { type Desktop, launchDesktop, signInDesktop } from "../e2e/desktop";

const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const LAUNCH_HOOK = fileURLToPath(new URL("launch-hook.cjs", import.meta.url));
const RUNS = Number(process.env.BENCH_RUNS ?? 5);
const IDLE_MS = Number(process.env.BENCH_IDLE_MS ?? 60_000);
const SOAK_MS = Number(process.env.BENCH_SOAK_MS ?? 0);
const SOAK_SAMPLE_MS = 5 * 60_000;
const CHANNELS = Number(process.env.BENCH_CHANNELS ?? 20);
const SEED = process.env.BENCH_SEED ?? "bulk";
const PROFILE_DIR = process.env.BENCH_PROFILE_DIR;

interface IpcCounts {
  readonly invokes: Record<string, number>;
  readonly sends: Record<string, number>;
}

const median = (values: readonly number[]) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

const countIpc = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow, ipcMain }) => {
    const store = globalThis as { __ipc?: IpcCounts };
    const counts: IpcCounts = { invokes: {}, sends: {} };
    store.__ipc = counts;
    const handlers = (
      ipcMain as unknown as {
        _invokeHandlers: Map<string, (...args: unknown[]) => unknown>;
      }
    )._invokeHandlers;
    for (const [channel, handler] of handlers) {
      handlers.set(channel, (...args) => {
        counts.invokes[channel] = (counts.invokes[channel] ?? 0) + 1;
        return handler(...args);
      });
    }
    const wrap = (window: import("electron").BrowserWindow) => {
      const contents = window.webContents;
      const send = contents.send.bind(contents);
      contents.send = (channel: string, ...args: unknown[]) => {
        counts.sends[channel] = (counts.sends[channel] ?? 0) + 1;
        send(channel, ...args);
      };
    };
    for (const window of BrowserWindow.getAllWindows()) {
      wrap(window);
    }
  });

const readIpc = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as { __ipc?: IpcCounts }).__ipc);

const metrics = (app: ElectronApplication) =>
  app.evaluate(({ app: electronApp }) =>
    electronApp.getAppMetrics().map((metric) => ({
      type: metric.type,
      cpuMs: metric.cpu.cumulativeCPUUsage
        ? Math.round(metric.cpu.cumulativeCPUUsage * 1000)
        : 0,
      wakeups: metric.cpu.idleWakeupsPerSecond,
      memoryMb: Math.round(metric.memory.workingSetSize / 1024),
    }))
  );

const totalMemoryMb = async (app: ElectronApplication) =>
  (await metrics(app)).reduce((sum, metric) => sum + metric.memoryMb, 0);

const cpuMsByType = async (app: ElectronApplication) =>
  Object.groupBy(await metrics(app), (metric) => metric.type);

const total = (
  groups: Partial<Record<string, readonly { cpuMs: number }[]>>
): Record<string, number> =>
  Object.fromEntries(
    Object.entries(groups).map(([type, rows]) => [
      type,
      (rows ?? []).reduce((sum, row) => sum + row.cpuMs, 0),
    ])
  );

const reseed = () =>
  execFileSync("bun", ["run", "apps/server/scripts/seed-chat.ts", SEED], {
    cwd: ROOT,
    stdio: "inherit",
  });

const channelPaths = async (desktop: Desktop) => {
  const { window } = desktop;
  await window.goto("app://avazal/chat");
  const sidebar = window.locator("[data-design=chat-sidebar]");
  await expect(sidebar).toBeVisible();
  const general = sidebar
    .getByRole("link", { name: "general", exact: true })
    .first();
  await expect(async () => {
    await window.keyboard.press("Escape");
    await general.click();
    await expect(window.locator("[data-message]").first()).toBeVisible({
      timeout: 5000,
    });
  }).toPass({ timeout: 60_000 });
  return (await general.getAttribute("href")) as string;
};

const mainTimers = (app: ElectronApplication, reset: boolean) =>
  app.evaluate(
    (_electron, clear) =>
      (
        globalThis as {
          __benchTimers?: (reset: boolean) => [string, number][];
        }
      ).__benchTimers?.(clear),
    reset
  );

const now = (app: ElectronApplication) =>
  app.evaluate(() => Math.round(performance.now()));

const measureLaunch = async (
  userData: string,
  path: string,
  { link: launchedByLink = false, timers = false } = {}
) => {
  const link = desktopOpenUrl(path, DEV_DESKTOP_SCHEME);
  const desktop = await launchDesktop(
    userData,
    undefined,
    {
      ...(launchedByLink ? { BENCH_LAUNCH_LINK: link } : {}),
      ...(timers ? { BENCH_TIMERS: "1" } : {}),
      ...(PROFILE_DIR
        ? { BENCH_PROFILE: join(PROFILE_DIR, `main-${Date.now()}.cpuprofile`) }
        : {}),
    },
    ["-r", LAUNCH_HOOK]
  );
  const { app, window } = desktop;
  await countIpc(app);
  await expect(window.locator("[data-design=new-tab]")).toBeVisible({
    timeout: 60_000,
  });
  const paintMs = await now(app);
  const navigations = await app.evaluate(
    () => (globalThis as { __benchNavigations?: string[] }).__benchNavigations
  );
  if (!launchedByLink) {
    await desktop.openDeepLink(link);
    await expect(window.locator("[data-message]").first()).toBeVisible({
      timeout: 60_000,
    });
  }
  const channelMs = launchedByLink ? Number.NaN : await now(app);
  if (PROFILE_DIR) {
    await app.evaluate(() =>
      (
        globalThis as { __benchProfile?: () => Promise<string> }
      ).__benchProfile?.()
    );
  }
  const marks = await app.evaluate(
    () =>
      (globalThis as { __avazalMarks?: Record<string, number> }).__avazalMarks
  );
  const sample: Record<string, unknown> = {
    ...marks,
    paintMs,
    channelMs,
    navigations: navigations?.length,
    memoryMb: await totalMemoryMb(app),
    ipc: await readIpc(app),
  };
  return { desktop, sample };
};

test.describe.configure({ mode: "serial" });

let userData = "";
let path = "";

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000);
  reseed();
  userData = mkdtempSync(join(tmpdir(), "avazal-chat-bench-"));
  const first = await launchDesktop(userData);
  await signInDesktop(first, browser);
  path = await channelPaths(first);
  await first.app.close();
});

test.afterAll(() => rmSync(userData, { recursive: true, force: true }));

test("cold and warm launch to a painted channel", async () => {
  test.setTimeout(900_000);
  for (const cache of ["Code Cache", "GPUCache", "Cache"]) {
    rmSync(join(userData, cache), { recursive: true, force: true });
  }
  const cold = await measureLaunch(userData, path);
  await cold.desktop.app.close();
  const warm: (typeof cold.sample)[] = [];
  for (let run = 0; run < RUNS; run++) {
    const launch = await measureLaunch(userData, path);
    warm.push(launch.sample);
    await launch.desktop.app.close();
  }
  const linked: (typeof cold.sample)[] = [];
  for (let run = 0; run < RUNS; run++) {
    const launch = await measureLaunch(userData, path, { link: true });
    linked.push(launch.sample);
    await launch.desktop.app.close();
  }
  const keys = [
    "ready",
    "window",
    "paintMs",
    "channelMs",
    "navigations",
    "memoryMb",
  ] as const;
  const medians = (samples: readonly (typeof cold.sample)[]) =>
    Object.fromEntries(
      keys.map((key) => [
        key,
        median(samples.map((sample) => Number(sample[key] ?? Number.NaN))),
      ])
    );
  console.log(
    JSON.stringify(
      {
        cold: cold.sample,
        warm: medians(warm),
        launchedByLink: medians(linked),
        startupIpc: warm[0]?.ipc,
      },
      null,
      2
    )
  );
});

test("idle CPU, wake-ups and IPC after opening many channels", async () => {
  test.setTimeout(IDLE_MS + SOAK_MS + 600_000);
  const { desktop } = await measureLaunch(userData, path, { timers: true });
  const { app, window } = desktop;
  const sidebar = window.locator("[data-design=chat-sidebar]");
  const rows = sidebar.locator('a[href*="conversation="]');
  const opened = Math.min(CHANNELS, await rows.count());
  for (let index = 0; index < opened; index++) {
    await rows.nth(index).click();
    await expect(window.locator("[data-message]").first()).toBeVisible();
  }
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.blur()
  );
  await window.waitForTimeout(10_000);
  await countIpc(app);
  await mainTimers(app, true);
  const before = total(await cpuMsByType(app));
  const memoryBefore = await totalMemoryMb(app);
  await window.waitForTimeout(IDLE_MS);
  const after = total(await cpuMsByType(app));
  const idle = {
    opened,
    idleMs: IDLE_MS,
    cpuMs: Object.fromEntries(
      Object.entries(after).map(([type, ms]) => [
        type,
        ms - (before[type] ?? 0),
      ])
    ),
    memoryBefore,
    memoryAfter: await totalMemoryMb(app),
    perProcess: await metrics(app),
    ipc: await readIpc(app),
    mainTimers: await mainTimers(app, false),
  };
  console.log(JSON.stringify({ idle }, null, 2));
  const soak: number[] = [];
  for (let waited = 0; waited < SOAK_MS; waited += SOAK_SAMPLE_MS) {
    await window.waitForTimeout(SOAK_SAMPLE_MS);
    soak.push(await totalMemoryMb(app));
  }
  if (soak.length > 0) {
    console.log(
      JSON.stringify({ soak, perProcess: await metrics(app) }, null, 2)
    );
  }
  await app.close();
});
