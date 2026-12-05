import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { type Browser, chromium, type Page } from "@playwright/test";
import {
  recordRenders,
  takeRenders,
  totalRenders,
} from "../../e2e/render-probe";
import { median } from "./chat-bench";
import { startProfile, stopProfile } from "./cpu-profile";
import { BASE } from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const ARRIVALS = Number(process.env.PERF_ARRIVALS ?? 8);
const TRAVERSE = Number(process.env.PERF_TRAVERSE ?? 10_000);
const SCROLL_BUDGET_MS = Number(process.env.PERF_SCROLL_MS ?? 120_000);
const PROFILE = process.env.PERF_PROFILE === "1";
const SHOTS = process.env.PERF_SCREENSHOTS;
const WHEEL_PX = 800;
const QUIET_MS = 1500;
const STEP_MS = 60_000;
const CHANNEL = "C0HEAVY";
const NEWEST = 19_999;
const SCROLLER = "section .overflow-y-auto";
const INDEX = /Scroll message (\d+)/;
const HEAVY_LINK = /^heavy-20k\b/;
const SEED_SCRIPT = fileURLToPath(
  new URL("../../../server/scripts/seed-chat.ts", import.meta.url)
);
const ROOT = fileURLToPath(new URL("../../../..", import.meta.url));

interface TimelineWindow {
  __frames?: number[];
  __longTasks?: number[];
}

const observeTimeline = () => {
  const store = window as TimelineWindow;
  store.__longTasks = [];
  store.__frames = [];
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      store.__longTasks?.push(entry.duration);
    }
  }).observe({ type: "longtask", buffered: true });
  let last = performance.now();
  const tick = (now: number) => {
    store.__frames?.push(now - last);
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

const drain = (page: Page) =>
  page.evaluate(() => {
    const store = window as TimelineWindow;
    return {
      frames: store.__frames?.splice(0) ?? [],
      longTasks: store.__longTasks?.splice(0) ?? [],
    };
  });

const percentile = (values: readonly number[], rank: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (
    sorted[Math.min(sorted.length - 1, Math.ceil(rank * sorted.length) - 1)] ??
    0
  );
};

const sum = (values: readonly number[]) =>
  values.reduce((total, value) => total + value, 0);

const signIn = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto("/", { timeout: STEP_MS });
  await page.evaluate(() => fetch("/api/dev/sign-in", { method: "POST" }));
  const state = await context.storageState();
  await context.close();
  return state;
};

const newPage = async (
  browser: Browser,
  state: Awaited<ReturnType<typeof signIn>>
) => {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: state,
    viewport: { width: 1440, height: 900 },
  });
  await context.addInitScript(observeTimeline);
  const page = await context.newPage();
  await recordRenders(page);
  return page;
};

const oldestShown = (page: Page) =>
  page
    .locator(SCROLLER)
    .first()
    .evaluate((scroller, pattern) => {
      const index = new RegExp(pattern);
      return Math.min(
        ...[...scroller.querySelectorAll("article")].map((article) =>
          Number(
            index.exec(article.textContent ?? "")?.[1] ??
              Number.POSITIVE_INFINITY
          )
        )
      );
    }, INDEX.source);

const memory = async (page: Page) => {
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("HeapProfiler.collectGarbage");
    const [{ usedSize }, { nodes }] = await Promise.all([
      session.send("Runtime.getHeapUsage"),
      session.send("Memory.getDOMCounters"),
    ]);
    return { heapMb: usedSize / 1024 / 1024, nodes };
  } finally {
    await session.detach();
  }
};

const openChannel = async (page: Page) => {
  await page.goto("/w/chat", { timeout: STEP_MS });
  const link = page
    .locator("[data-design=chat-sidebar]")
    .getByRole("link", { name: HEAVY_LINK });
  await link.waitFor({ timeout: STEP_MS });
  await page.waitForTimeout(QUIET_MS);
  await drain(page);
  await takeRenders(page);
  const started = Date.now();
  await link.click();
  await page
    .locator(SCROLLER)
    .first()
    .locator("article")
    .first()
    .waitFor({ timeout: STEP_MS });
  const openMs = Date.now() - started;
  await page.waitForTimeout(QUIET_MS);
  const { longTasks } = await drain(page);
  return {
    openMs,
    openLongTaskMs: sum(longTasks),
    openRenders: totalRenders(await takeRenders(page)),
  };
};

const screenshots = async (page: Page, dir: string) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.waitForTimeout(QUIET_MS);
    await page.screenshot({ path: `${dir}/timeline-${colorScheme}.png` });
  }
  await page.emulateMedia({ colorScheme: null });
};

const scrollBack = async (page: Page, profiled: boolean) => {
  await page.locator(SCROLLER).first().hover();
  await drain(page);
  await takeRenders(page);
  const profile = profiled ? await startProfile(page) : null;
  const target = NEWEST - TRAVERSE;
  const started = Date.now();
  const deadline = started + SCROLL_BUDGET_MS;
  let oldest = await oldestShown(page);
  while (oldest > target && Date.now() < deadline) {
    for (let step = 0; step < 20; step += 1) {
      await page.mouse.wheel(0, -WHEEL_PX);
      await page.waitForTimeout(16);
    }
    oldest = await oldestShown(page);
  }
  const elapsedMs = Date.now() - started;
  const { frames, longTasks } = await drain(page);
  const renders = totalRenders(await takeRenders(page));
  if (profile !== null) {
    console.log((await stopProfile(profile)).join("\n"));
  }
  return {
    elapsedMs,
    renders,
    traversed: NEWEST - oldest,
    frameP50: percentile(frames, 0.5),
    frameP95: percentile(frames, 0.95),
    frameP99: percentile(frames, 0.99),
    jank: frames.filter((frame) => frame > 50).length,
    longTasks: longTasks.length,
    longTaskMs: sum(longTasks),
    ...(await memory(page)),
  };
};

const fire = async (page: Page, event: Record<string, unknown>) => {
  const response = await page.request.post("/api/dev/demo/fire", {
    data: { event: { channel: CHANNEL, author: "U0MAYA", ...event } },
  });
  if (!response.ok()) {
    throw new Error(`demo fire ${response.status()}: ${await response.text()}`);
  }
};

const rendersFor = async (
  page: Page,
  act: () => Promise<unknown>,
  shown: () => Promise<unknown>
) => {
  await takeRenders(page);
  await act();
  await shown();
  await page.waitForTimeout(800);
  return takeRenders(page);
};

const topComponents = (counts: readonly Record<string, number>[]) => {
  const merged = new Map<string, number[]>();
  for (const sample of counts) {
    for (const [name, value] of Object.entries(sample)) {
      merged.set(name, [...(merged.get(name) ?? []), value]);
    }
  }
  return [...merged]
    .map(([name, values]) => [name, median(values)] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([name, value]) => `${name} ${value}`)
    .join(", ");
};

const arrivals = async (page: Page, run: number) => {
  const url = page.url();
  const started = Date.now();
  await page.goto(url, { timeout: STEP_MS });
  const scroller = page.locator(SCROLLER).first();
  await scroller.locator("article").first().waitFor({ timeout: STEP_MS });
  const reloadMs = Date.now() - started;
  for (let pass = 0; pass < 10; pass += 1) {
    await scroller.evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await page.waitForTimeout(100);
  }
  await page.waitForTimeout(QUIET_MS * 2);
  const messages: Record<string, number>[] = [];
  const reactions: Record<string, number>[] = [];
  const typing: Record<string, number>[] = [];
  for (let index = 0; index < ARRIVALS; index += 1) {
    const text = `Timeline arrival ${run}-${index}`;
    messages.push(
      await rendersFor(
        page,
        () => fire(page, { _tag: "Message", text, key: text }),
        () => page.getByText(text).waitFor({ timeout: STEP_MS })
      )
    );
    reactions.push(
      await rendersFor(
        page,
        () => fire(page, { _tag: "Reaction", emoji: "tada", to: text }),
        () => page.waitForTimeout(400)
      )
    );
    typing.push(
      await rendersFor(
        page,
        () => fire(page, { _tag: "Typing", seconds: 2 }),
        () => page.waitForTimeout(400)
      )
    );
  }
  return { messages, reactions, reloadMs, typing };
};

const main = async () => {
  execFileSync("bun", ["run", SEED_SCRIPT, "heavy"], {
    cwd: ROOT,
    env: process.env,
    stdio: "inherit",
  });
  const browser = await chromium.launch();
  const state = await signIn(browser);
  const opens: Awaited<ReturnType<typeof openChannel>>[] = [];
  const scrolls: Awaited<ReturnType<typeof scrollBack>>[] = [];
  const incoming: Awaited<ReturnType<typeof arrivals>>[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const page = await newPage(browser, state);
    opens.push(await openChannel(page));
    if (SHOTS !== undefined && run === 0) {
      await screenshots(page, SHOTS);
    }
    scrolls.push(await scrollBack(page, PROFILE && run === RUNS - 1));
    console.log(`[timeline] run ${run}`, opens.at(-1), scrolls.at(-1));
    incoming.push(await arrivals(page, run));
    await page.context().close();
  }
  await browser.close();
  const med = <A>(rows: readonly A[], pick: (row: A) => number) =>
    median(rows.map(pick)).toFixed(1);
  const renders = (
    pick: (row: (typeof incoming)[number]) => Record<string, number>[]
  ) => incoming.flatMap(pick);
  console.log(`\nTimeline benchmark, ${RUNS} runs (medians)`);
  console.log(
    `reload into channel: ${med(incoming, (row) => row.reloadMs)} ms`
  );
  console.log(
    `open from sidebar: ${med(opens, (row) => row.openMs)} ms, long tasks ${med(opens, (row) => row.openLongTaskMs)} ms, renders ${med(opens, (row) => row.openRenders)}`
  );
  console.log(
    `scroll ${med(scrolls, (row) => row.traversed)} messages in ${med(scrolls, (row) => row.elapsedMs)} ms, ${med(scrolls, (row) => row.renders)} renders: frame p50 ${med(scrolls, (row) => row.frameP50)} p95 ${med(scrolls, (row) => row.frameP95)} p99 ${med(scrolls, (row) => row.frameP99)} ms, frames >50ms ${med(scrolls, (row) => row.jank)}, long tasks ${med(scrolls, (row) => row.longTasks)} (${med(scrolls, (row) => row.longTaskMs)} ms)`
  );
  console.log(
    `after scroll: heap ${med(scrolls, (row) => row.heapMb)} MB, DOM nodes ${med(scrolls, (row) => row.nodes)}`
  );
  for (const [name, rows] of [
    ["message", renders((row) => row.messages)],
    ["reaction", renders((row) => row.reactions)],
    ["typing", renders((row) => row.typing)],
  ] as const) {
    console.log(
      `renders per ${name}: ${median(rows.map(totalRenders))} (${topComponents(rows)})`
    );
  }
};

await main();
