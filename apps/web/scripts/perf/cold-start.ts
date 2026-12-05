import { writeFileSync } from "node:fs";
import { type Browser, chromium, type Page } from "@playwright/test";
import { GENERAL, median } from "./chat-bench";
import { startH2Proxy, trustArgs } from "./h2-proxy";
import {
  BASE,
  clientConditions,
  control,
  log,
  signInSlack,
  throttle,
} from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 5);
const CHANNELS = Number(process.env.PERF_CHANNELS ?? 150);
const MESSAGES = Number(process.env.PERF_MESSAGES ?? 300);
const OUT = process.env.PERF_OUT;
const TRANSPORT = process.env.PERF_TRANSPORT ?? "both";
const HTTP1 = TRANSPORT !== "h2";
const HTTP2 = TRANSPORT !== "h1";
const DEVICE_CACHE_SAVE_MS = 3000;
const IMPORT_MS = 900_000;
const NEWEST = `Cold start message ${MESSAGES}`;
const VIEWPORT = { width: 1440, height: 900 };

declare global {
  interface Window {
    __firstMessage: number;
    __lcp: number;
    __tbt: number;
  }
}

const observe = (wanted: string) => {
  performance.setResourceTimingBufferSize(5000);
  window.__firstMessage = 0;
  window.__lcp = 0;
  window.__tbt = 0;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__lcp = entry.startTime;
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__tbt += Math.max(0, entry.duration - 50);
    }
  }).observe({ type: "longtask", buffered: true });
  const shown = () =>
    [...document.querySelectorAll("[data-message-id], article")].some((node) =>
      node.textContent?.includes(wanted)
    );
  const observer = new MutationObserver(() => {
    if (window.__firstMessage === 0 && shown()) {
      observer.disconnect();
      requestAnimationFrame(() => {
        window.__firstMessage = performance.now();
      });
    }
  });
  document.addEventListener("DOMContentLoaded", () =>
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    })
  );
};

interface Sample {
  readonly fcp: number;
  readonly jsDecodedKb: number;
  readonly jsKb: number;
  readonly jsRequests: number;
  readonly lcp: number;
  readonly message: number;
  readonly scriptMs: number;
  readonly scripts: readonly (readonly [string, number])[];
  readonly tbt: number;
  readonly ttfb: number;
}

const seed = async () => {
  await control("/channels", { count: CHANNELS });
  const start = Math.floor(Date.now() / 1000) - MESSAGES * 60;
  for (let index = 1; index <= MESSAGES; index += 1) {
    await control("/post", {
      channel: GENERAL,
      user: "U0BOB",
      text: `Cold start message ${index} with a little more text so rows wrap like real chat`,
      ts: `${start + index * 60}.000100`,
    });
  }
};

const waitForImport = async (page: Page, workspaceId: string) => {
  const deadline = Date.now() + IMPORT_MS;
  while (Date.now() < deadline) {
    await page.goto(`/w/chat?workspace=${workspaceId}`);
    await page
      .locator("[data-design=chat-sidebar]")
      .getByText("general", { exact: true })
      .click({ timeout: 120_000 });
    const shown = await page
      .getByRole("article")
      .filter({ hasText: NEWEST })
      .first()
      .waitFor({ timeout: 20_000 })
      .then(() => true)
      .catch(() => false);
    if (shown) {
      return;
    }
    log("waiting for the Slack import");
  }
  throw new Error("the Slack import never finished");
};

const measure = async (page: Page): Promise<Sample> => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  await page.waitForFunction(() => window.__firstMessage > 0, undefined, {
    timeout: 120_000,
    polling: 50,
  });
  const { metrics } = await cdp.send("Performance.getMetrics");
  const scriptMs =
    (metrics.find((metric) => metric.name === "ScriptDuration")?.value ?? 0) *
    1000;
  const timings = await page.evaluate(() => {
    const nav = performance.getEntriesByType(
      "navigation"
    )[0] as PerformanceNavigationTiming;
    const js = (
      performance.getEntriesByType("resource") as PerformanceResourceTiming[]
    ).filter(
      (entry) =>
        entry.name.endsWith(".js") && entry.responseEnd <= window.__firstMessage
    );
    const kb = (pick: (entry: PerformanceResourceTiming) => number) =>
      js.reduce((total, entry) => total + pick(entry), 0) / 1024;
    return {
      ttfb: nav.responseStart,
      fcp:
        performance.getEntriesByName("first-contentful-paint")[0]?.startTime ??
        0,
      lcp: window.__lcp,
      tbt: window.__tbt,
      message: window.__firstMessage,
      jsKb: kb((entry) => entry.transferSize),
      jsDecodedKb: kb((entry) => entry.decodedBodySize),
      jsRequests: js.length,
      scripts: js.map(
        (entry) =>
          [new URL(entry.name).pathname, entry.decodedBodySize] as const
      ),
    };
  });
  return { ...timings, scriptMs };
};

type State = Awaited<ReturnType<Page["context"]>["storageState"]>;

const run = async (
  browser: Browser,
  base: string,
  state: State,
  url: string,
  warm: boolean
) => {
  const context = await browser.newContext({
    baseURL: base,
    storageState: state,
    viewport: VIEWPORT,
  });
  await context.addInitScript(observe, NEWEST);
  const page = await context.newPage();
  await throttle(await context.newCDPSession(page));
  try {
    if (warm) {
      await page.goto(url, { waitUntil: "commit" });
      await measure(page);
      await page.waitForTimeout(DEVICE_CACHE_SAVE_MS);
      await page.reload({ waitUntil: "commit" });
    } else {
      await page.goto(url, { waitUntil: "commit" });
    }
    return await measure(page);
  } finally {
    await context.close();
  }
};

const KEYS = [
  "ttfb",
  "fcp",
  "lcp",
  "message",
  "tbt",
  "scriptMs",
  "jsKb",
  "jsDecodedKb",
  "jsRequests",
] as const;

const signedIn = async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: VIEWPORT,
  });
  const page = await context.newPage();
  const workspaceId = await signInSlack(page);
  await waitForImport(page, workspaceId);
  const url = page.url().replace(BASE, "");
  const state = await context.storageState();
  await browser.close();
  return { state, url };
};

const transports = async () => {
  const http1 = { name: "HTTP/1.1", base: BASE, args: [] as string[] };
  if (!HTTP2) {
    return [http1];
  }
  const proxy = await startH2Proxy(BASE);
  const http2 = {
    name: "HTTP/2",
    base: proxy.url,
    args: trustArgs(proxy.spki),
  };
  return HTTP1 ? [http1, http2] : [http2];
};

const main = async () => {
  await seed();
  const { state, url } = await signedIn();
  log(`measuring ${url}`);
  const report: Record<string, Sample[]> = {};
  for (const transport of await transports()) {
    const browser = await chromium.launch({ args: transport.args });
    for (let index = 0; index < RUNS; index += 1) {
      for (const warm of [false, true]) {
        const name = `${transport.name} ${warm ? "warm" : "cold"}`;
        const sample = await run(browser, transport.base, state, url, warm);
        report[name] = [...(report[name] ?? []), sample];
        log(`${name} ${index}: message ${sample.message.toFixed(0)} ms`);
      }
    }
    await browser.close();
  }
  console.log(
    `\nCold start of #general (${CHANNELS} channels, ${MESSAGES} messages, ${clientConditions}, ${RUNS} runs, medians)`
  );
  console.log(`| load | ${KEYS.join(" | ")} |`);
  console.log(`|${"---|".repeat(KEYS.length + 1)}`);
  for (const [name, samples] of Object.entries(report)) {
    console.log(
      `| ${name} | ${KEYS.map((key) => median(samples.map((sample) => sample[key])).toFixed(0)).join(" | ")} |`
    );
  }
  if (OUT !== undefined) {
    writeFileSync(OUT, JSON.stringify(report, null, 2));
  }
};

await main();
process.exit(0);
