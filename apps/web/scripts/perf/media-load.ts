import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type BrowserContext, chromium, type Page } from "@playwright/test";
import { startH2Proxy, trustArgs } from "./h2-proxy";
import { busyImages } from "./media-fixtures";
import {
  installRecorder,
  readPhase,
  settled,
  startPhase,
} from "./media-load-recorder";
import {
  type PhaseKind,
  type PhaseSample,
  summarize,
  summarizeBreakdown,
} from "./media-load-report";
import { type FaultScenario, scenariosFrom } from "./media-load-scenarios";
import {
  BASE,
  clientConditions,
  control,
  log,
  openChannel,
  requireControl,
  STEP_MS,
  signIn,
  slackCalls,
  throttle,
  within,
} from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const HTTP2 = process.env.PERF_H2 !== "0";
const OUT = process.env.PERF_OUT;
const COUNT = Number(process.env.PERF_IMAGES ?? 40);
const SETTLE_MS = Number(process.env.PERF_SETTLE_MS ?? 30_000);
const CHANNEL = "C0GENERAL";
const OTHER = "secret";
const SENDER = "U0BOB";
const PREFIX = "busy-";
const FILE_PATH = "/files/";

const seed = async () => {
  const ids: string[] = [];
  for (const fixture of busyImages(COUNT)) {
    const shared = await control<{ readonly fileId: string }>("/media", {
      channel: CHANNEL,
      user: SENDER,
      name: fixture.name,
      mimeType: fixture.mimeType,
      path: fixture.path,
      width: fixture.width,
      height: fixture.height,
      thumb: { ...fixture.thumb, kind: fixture.kind },
      tiny: fixture.tiny,
    });
    ids.push(shared.fileId);
  }
  return ids;
};

const fileTimings = (page: Page) =>
  page.evaluate((path) => {
    const entries = performance
      .getEntriesByType("resource")
      .filter(
        (entry): entry is PerformanceResourceTiming =>
          entry instanceof PerformanceResourceTiming &&
          entry.name.includes(path)
      )
      .map((entry) => ({
        name: entry.name,
        startTime: entry.startTime,
        requestStart: entry.requestStart,
        responseStart: entry.responseStart,
        responseEnd: entry.responseEnd,
        transferSize: entry.transferSize,
      }));
    performance.clearResourceTimings();
    performance.setResourceTimingBufferSize(2000);
    return entries;
  }, FILE_PATH);

const STABLE_CHECKS = 4;

const waitSettled = async (page: Page) => {
  const deadline = Date.now() + SETTLE_MS;
  let phase = await readPhase(page);
  let stable = 0;
  while (Date.now() < deadline && stable < STABLE_CHECKS) {
    await page.waitForTimeout(100);
    phase = await readPhase(page);
    const done =
      phase !== null && Object.keys(phase.seen).length > 0 && settled(phase);
    stable = done ? stable + 1 : 0;
  }
  return phase;
};

const scrollToTop = async (page: Page) => {
  for (let step = 0; step < 80; step += 1) {
    const top = await page.evaluate((prefix) => {
      const image = document.querySelector(`img[alt^="${prefix}"]`);
      let node = image?.parentElement ?? null;
      while (node !== null && getComputedStyle(node).overflowY !== "auto") {
        node = node.parentElement;
      }
      if (node === null) {
        return 0;
      }
      node.scrollBy({ top: -600 });
      return node.scrollTop;
    }, PREFIX);
    await page.waitForTimeout(250);
    if (top === 0) {
      return;
    }
  }
};

const phase = async (
  page: Page,
  scenario: string,
  name: string,
  kind: PhaseKind,
  act: () => Promise<void>
): Promise<PhaseSample | null> => {
  await fileTimings(page);
  const infoBefore = await slackCalls("files.info");
  await startPhase(page);
  await act();
  const record = await waitSettled(page);
  const timings = await fileTimings(page);
  log(
    `${scenario} ${name}: ${Object.keys(record?.painted ?? {}).length} painted`
  );
  return record === null
    ? null
    : {
        scenario,
        name,
        kind,
        record,
        mediaRequests: timings.length,
        serverMs: timings
          .filter((entry) => entry.requestStart > 0 && entry.transferSize > 0)
          .map((entry) => entry.responseStart - entry.requestStart),
        timings,
        filesInfo: (await slackCalls("files.info")) - infoBefore,
      };
};

const freshPage = async (context: BrowserContext, workspaceId: string) => {
  const page = await context.newPage();
  await throttle(await context.newCDPSession(page));
  await installRecorder(page, PREFIX);
  await page.goto(`/w/chat?workspace=${workspaceId}`);
  await openChannel(page, workspaceId, OTHER);
  await page.waitForTimeout(500);
  return page;
};

const runOnce = async (
  context: BrowserContext,
  workspaceId: string,
  scenario: FaultScenario
) => {
  const samples: (PhaseSample | null)[] = [];
  let page = await freshPage(context, workspaceId);
  const open = () => openChannel(page, workspaceId, "general");
  await scenario.beforeOpen?.();
  samples.push(await phase(page, scenario.name, "cold open", "view", open));
  samples.push(
    await phase(page, scenario.name, "cold history scroll", "scroll", () =>
      scrollToTop(page)
    )
  );
  await openChannel(page, workspaceId, OTHER);
  await page.waitForTimeout(300);
  samples.push(await phase(page, scenario.name, "switch back", "view", open));
  await page.close();
  page = await freshPage(context, workspaceId);
  samples.push(await phase(page, scenario.name, "reopen app", "view", open));
  samples.push(
    await phase(page, scenario.name, "warm history scroll", "scroll", () =>
      scrollToTop(page)
    )
  );
  await page.close();
  return samples.filter((sample) => sample !== null);
};

const main = async () => {
  requireControl();
  const ids = await seed();
  const proxy = HTTP2 ? await startH2Proxy(BASE) : null;
  const base = proxy?.url ?? BASE;
  const args = proxy === null ? [] : trustArgs(proxy.spki);
  const browser = await chromium.launch({ args });
  const setup = await browser.newContext({ baseURL: base });
  const workspaceId = await signIn(
    setup,
    `${PREFIX}${String(COUNT).padStart(2, "0")}.jpg`
  );
  const state = await setup.storageState();
  await setup.close();
  const samples: PhaseSample[] = [];
  for (const scenario of scenariosFrom(ids)) {
    await scenario.configure();
    for (let run = 0; run < RUNS; run += 1) {
      const profile = mkdtempSync(join(tmpdir(), "avazal-media-load-"));
      const context = await chromium.launchPersistentContext(profile, {
        args,
        baseURL: base,
        viewport: { width: 1440, height: 1000 },
      });
      await context.addCookies(state.cookies);
      const result = await within(
        runOnce(context, workspaceId, scenario),
        STEP_MS * 3
      );
      samples.push(...(result ?? []));
      await within(context.close(), STEP_MS / 10);
      rmSync(profile, { recursive: true, force: true });
      log(`${scenario.name} run ${run + 1}/${RUNS} done`);
      if (OUT !== undefined) {
        writeFileSync(OUT, JSON.stringify(samples, null, 2));
      }
    }
  }
  await browser.close();
  console.log(
    `\n${COUNT} images over ${HTTP2 ? "HTTP/2" : "HTTP/1.1"}, ${clientConditions}, ${RUNS} runs per scenario. Times in ms: click to painted for views, on screen to painted for scrolls.\n`
  );
  console.log(summarize(samples));
  console.log(`\n${summarizeBreakdown(samples)}`);
};

await main();
process.exit(0);
