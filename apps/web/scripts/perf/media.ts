import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type BrowserContext,
  type CDPSession,
  chromium,
  type Page,
} from "@playwright/test";
import { type MediaFixture, mediaFixtures } from "./media-fixtures";

const BASE = process.env.E2E_WEB_URL ?? "http://127.0.0.1:3075";
const CONTROL = process.env.E2E_SLACK_CONTROL_URL;
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const OUT = process.env.PERF_OUT;
const SLACK_API_MS = Number(process.env.PERF_SLACK_API_MS ?? 150);
const SLACK_FILE_MS = Number(process.env.PERF_SLACK_FILE_MS ?? 80);
const CLIENT_RTT_MS = Number(process.env.PERF_CLIENT_RTT_MS ?? 40);
const CLIENT_MBPS = Number(process.env.PERF_CLIENT_MBPS ?? 50);
const CHANNEL = "C0GENERAL";
const OTHER = "secret";
const SENDER = "U0BOB";
const STEP_MS = 120_000;
const SMALL_IMAGE = "small-photo.jpg";
const FILE_PATH = /\/v1\/chat\/workspaces\/[^/]+\/files\//;

const RUN_LIMIT_MS = STEP_MS * 4;

const log = (line: string) => console.log(`[media] ${line}`);

const within = <A>(work: Promise<A>, ms: number) =>
  Promise.race([
    work.catch((error: unknown) => {
      log(`gave up: ${String(error).split("\n")[0]}`);
      return;
    }),
    new Promise<undefined>((resolve) =>
      setTimeout(() => resolve(undefined), ms)
    ),
  ]);

const control = async <A>(path: string, body: unknown): Promise<A> => {
  const response = await fetch(`${CONTROL}${path}`, {
    method: "POST",
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(STEP_MS),
  });
  return response.json() as Promise<A>;
};

const slackRequests = async () => {
  const response = await fetch(`${CONTROL}/requests`, {
    signal: AbortSignal.timeout(STEP_MS),
  });
  const calls = (await response.json()) as readonly { method: string }[];
  return calls.filter((call) => call.method === "files.info").length;
};

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

const seed = async (fixtures: readonly MediaFixture[]) => {
  const ids = new Map<string, string>();
  for (const fixture of fixtures) {
    const shared = await control<{ readonly fileId: string }>("/media", {
      channel: CHANNEL,
      user: SENDER,
      name: fixture.name,
      mimeType: fixture.mimeType,
      path: fixture.path,
      width: fixture.width,
      height: fixture.height,
      thumb: { ...fixture.thumb, kind: fixture.kind },
    });
    ids.set(fixture.name, shared.fileId);
  }
  return ids;
};

const signIn = async (context: BrowserContext) => {
  const page = await context.newPage();
  await page.goto("/", { timeout: STEP_MS });
  const status = await page.evaluate(
    async () => (await fetch("/api/dev/sign-in", { method: "POST" })).status
  );
  if (status !== 200) {
    throw new Error(`dev sign-in failed: ${status}`);
  }
  await page.goto("/", { timeout: STEP_MS });
  const started = await page.evaluate(async () => {
    const response = await fetch("/api/auth/oauth2/link", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "slack", callbackURL: "/chat" }),
    });
    return (await response.json()) as { readonly url: string };
  });
  const consent = await fetch(started.url, { redirect: "manual" });
  await page.goto(consent.headers.get("location") ?? "");
  let workspaceId = "";
  const deadline = Date.now() + STEP_MS;
  while (workspaceId === "" && Date.now() < deadline) {
    const rows = await page.evaluate(
      async () =>
        (await (await fetch("/v1/chat/workspaces")).json()) as readonly {
          workspace: { id: string; provider: string };
        }[]
    );
    workspaceId =
      rows.find((row) => row.workspace.provider === "slack")?.workspace.id ??
      "";
    await page.waitForTimeout(500);
  }
  await page.evaluate(
    (path) =>
      fetch(path, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "all" }),
      }),
    `/v1/chat/workspaces/${workspaceId}/import`
  );
  await page.goto(`/chat?workspace=${workspaceId}`);
  await openChannel(page, workspaceId, "general");
  await page.locator(`img[alt="${SMALL_IMAGE}"]`).waitFor({ timeout: STEP_MS });
  await page.close();
  return workspaceId;
};

interface Traffic {
  bytes: number;
  requests: number;
}

const watchTraffic = async (cdp: CDPSession) => {
  const traffic: Traffic = { bytes: 0, requests: 0 };
  const media = new Set<string>();
  await cdp.send("Network.enable");
  cdp.on("Network.requestWillBeSent", (event) => {
    if (FILE_PATH.test(event.request.url)) {
      media.add(event.requestId);
      traffic.requests += 1;
    }
  });
  cdp.on("Network.dataReceived", (event) => {
    if (media.has(event.requestId)) {
      traffic.bytes += event.dataLength;
    }
  });
  return traffic;
};

const throttle = (cdp: CDPSession) =>
  cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: CLIENT_RTT_MS,
    downloadThroughput: (CLIENT_MBPS * 1024 * 1024) / 8,
    uploadThroughput: (10 * 1024 * 1024) / 8,
  });

const openChannel = async (page: Page, workspaceId: string, name: string) => {
  const link = page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: new RegExp(`^${name}( \\d+)?$`) });
  if ((await link.count()) === 0) {
    await page.goto(`/chat?workspace=${workspaceId}`);
  }
  await link.waitFor({ timeout: STEP_MS });
  await link.click();
};

const paintTimes = (page: Page, names: readonly string[]) =>
  page.evaluate(
    ({ names, limit }) =>
      new Promise<Record<string, number>>((resolve) => {
        const started = performance.now();
        const times: Record<string, number> = {};
        const imageShown = (name: string) => {
          const image = document.querySelector<HTMLImageElement>(
            `img[alt="${name}"]`
          );
          return image?.complete === true && image.naturalWidth > 0
            ? performance.now() - started
            : undefined;
        };
        const posterShown = (name: string) => {
          const poster = document.querySelector<HTMLImageElement>(
            `button[aria-label="Play ${name}"] img`
          );
          return poster?.complete === true && poster.naturalWidth > 0
            ? performance.now() - started
            : undefined;
        };
        const tick = () => {
          for (const name of names) {
            times[name] ??= imageShown(name) ?? posterShown(name);
          }
          const done = names.every((name) => times[name] !== undefined);
          if (done || performance.now() - started > limit) {
            resolve(times);
            return;
          }
          requestAnimationFrame(tick);
        };
        tick();
      }),
    { names, limit: STEP_MS / 2 }
  );

const playerVideo = (name: string) =>
  `[data-video-player][aria-label="${name}"] video`;

const playback = async (page: Page, name: string) => {
  await page.evaluate(() => {
    Object.assign(window, { playClickedAt: performance.now() });
  });
  await page.getByRole("button", { name: `Play ${name}`, exact: true }).click();
  return page.evaluate(
    async ({ selector, limit }) => {
      const clicked = (window as unknown as { playClickedAt: number })
        .playClickedAt;
      const deadline = performance.now() + limit;
      let video = document.querySelector<HTMLVideoElement>(selector);
      while (video === null && performance.now() < deadline) {
        await new Promise((done) => requestAnimationFrame(done));
        video = document.querySelector<HTMLVideoElement>(selector);
      }
      if (video === null) {
        return { playable: Number.NaN, seek: Number.NaN };
      }
      const found = video;
      const once = (event: string) =>
        new Promise<number>((resolve) => {
          const timer = setTimeout(() => resolve(Number.NaN), limit);
          found.addEventListener(
            event,
            () => {
              clearTimeout(timer);
              resolve(performance.now());
            },
            { once: true }
          );
        });
      const started = found.readyState >= 3 && !found.paused;
      const playable = started
        ? performance.now() - clicked
        : (await once("playing")) - clicked;
      found.pause();
      if (!Number.isFinite(found.duration)) {
        return { playable, seek: Number.NaN };
      }
      const seekStart = performance.now();
      const seeked = once("seeked");
      found.currentTime = found.duration * 0.8;
      const seek = (await seeked) - seekStart;
      return { playable, seek };
    },
    { selector: playerVideo(name), limit: STEP_MS / 4 }
  );
};

const fullImage = (page: Page, url: string) =>
  page.evaluate(
    ({ url, limit }) =>
      new Promise<number>((resolve) => {
        const started = performance.now();
        const image = new Image();
        setTimeout(() => resolve(Number.NaN), limit);
        image.onload = () => resolve(performance.now() - started);
        image.onerror = () => resolve(Number.NaN);
        image.src = url;
      }),
    { url, limit: STEP_MS / 2 }
  );

interface Sample {
  readonly bytes: number;
  readonly filesInfo: number;
  readonly paint: Record<string, number>;
  readonly phase: string;
  readonly requests: number;
}

const measure = async (
  phase: string,
  traffic: Traffic,
  work: () => Promise<Record<string, number>>
): Promise<Sample> => {
  traffic.bytes = 0;
  traffic.requests = 0;
  const infoBefore = await slackRequests();
  log(`${phase}…`);
  const paint = await Promise.race([
    work(),
    new Promise<Record<string, number>>((resolve) =>
      setTimeout(() => resolve({ "timed out": STEP_MS }), STEP_MS)
    ),
  ]);
  await new Promise((done) => setTimeout(done, 300));
  log(`${phase} measured`);
  return {
    phase,
    paint,
    bytes: traffic.bytes,
    requests: traffic.requests,
    filesInfo: (await slackRequests()) - infoBefore,
  };
};

const runOnce = async (
  context: BrowserContext,
  workspaceId: string,
  fixtures: readonly MediaFixture[],
  largeId: string
) => {
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await throttle(cdp);
  const traffic = await watchTraffic(cdp);
  const names = fixtures.map((fixture) => fixture.name);
  const videos = fixtures.filter((fixture) => fixture.kind === "video");
  const large = fixtures.find((fixture) => fixture.name.startsWith("large"));
  await page.goto(`/chat?workspace=${workspaceId}`);
  await openChannel(page, workspaceId, OTHER);
  await page.waitForTimeout(500);

  const view = (phase: string) =>
    measure(phase, traffic, async () => {
      await openChannel(page, workspaceId, "general");
      return paintTimes(page, names);
    });
  const cold = await view("cold view");
  const play = await measure("cold play+seek", traffic, async () => {
    const times: Record<string, number> = {};
    for (const fixture of videos) {
      const { playable, seek } = await playback(page, fixture.name);
      times[`${fixture.name} playable`] = playable;
      times[`${fixture.name} seek`] = seek;
    }
    return times;
  });
  const href = `/v1/chat/workspaces/${workspaceId}/files`;
  const fileId = largeId;
  const full = await measure("cold full image", traffic, async () => ({
    [`${large?.name} full`]: await fullImage(
      page,
      `${href}/${fileId}?variant=full`
    ),
  }));
  await openChannel(page, workspaceId, OTHER);
  await page.waitForTimeout(300);
  const repeat = await view("repeat view (SPA)");
  await page.reload();
  const reload = await measure("warm reload", traffic, async () => {
    await page.locator("[data-design=chat-sidebar]").waitFor();
    return paintTimes(page, names);
  });
  const fullWarm = await measure("warm full image", traffic, async () => ({
    [`${large?.name} full`]: await fullImage(
      page,
      `${href}/${fileId}?variant=full`
    ),
  }));
  await page.close();
  return [cold, play, full, repeat, reload, fullWarm];
};

const report = (runs: readonly (readonly Sample[])[]) => {
  const phases = runs[0] ?? [];
  const rows: string[] = [];
  phases.forEach((first, index) => {
    const samples = runs
      .map((run) => run[index])
      .filter((s) => s !== undefined);
    for (const name of Object.keys(first.paint)) {
      const values = samples.map((s) => s.paint[name] ?? Number.NaN);
      const shown = values.filter((value) => !Number.isNaN(value));
      const failed = values.length - shown.length;
      rows.push(
        `| ${first.phase} | ${name} | ${shown.length === 0 ? "-" : Math.round(median(shown))}${failed === 0 ? "" : ` (${failed}/${values.length} failed)`} |`
      );
    }
    rows.push(
      `| ${first.phase} | bytes / requests / files.info | ${Math.round(median(samples.map((s) => s.bytes)) / 1024)} kB / ${median(samples.map((s) => s.requests))} / ${median(samples.map((s) => s.filesInfo))} |`
    );
  });
  console.log(
    `\nSlack API +${SLACK_API_MS} ms, Slack file +${SLACK_FILE_MS} ms, client RTT ${CLIENT_RTT_MS} ms at ${CLIENT_MBPS} Mbps, ${runs.length} runs (medians, ms)\n`
  );
  console.log("| phase | measure | median |\n| - | - | - |");
  console.log(rows.join("\n"));
};

const main = async () => {
  if (CONTROL === undefined) {
    throw new Error("needs the Slack fake: run with E2E_SLACK_PORT set");
  }
  const fixtures = mediaFixtures();
  const ids = await seed(fixtures);
  const largeId = ids.get("large-photo.jpg") ?? "";
  const browser = await chromium.launch();
  const setup = await browser.newContext({ baseURL: BASE });
  const workspaceId = await signIn(setup);
  const state = await setup.storageState();
  await setup.close();
  await control("/latency", { apiMs: SLACK_API_MS, fileMs: SLACK_FILE_MS });
  log(`workspace ${workspaceId}`);
  const runs: Sample[][] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const profile = mkdtempSync(join(tmpdir(), "avazal-media-profile-"));
    const context = await chromium.launchPersistentContext(profile, {
      baseURL: BASE,
      viewport: { width: 1440, height: 1200 },
    });
    await context.addCookies(state.cookies);
    const samples = await within(
      runOnce(context, workspaceId, fixtures, largeId),
      RUN_LIMIT_MS
    );
    if (samples === undefined) {
      log(`run ${run + 1} skipped`);
    } else {
      runs.push(samples);
    }
    await within(context.close(), STEP_MS / 10);
    rmSync(profile, { recursive: true, force: true });
    log(`run ${run + 1}/${RUNS} done`);
    if (OUT !== undefined) {
      writeFileSync(OUT, JSON.stringify(runs, null, 2));
    }
  }
  await browser.close();
  report(runs);
};

await main();
process.exit(0);
