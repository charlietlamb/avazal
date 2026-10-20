import { writeFileSync } from "node:fs";
import { type Browser, chromium, type Page } from "@playwright/test";

const BASE = process.env.PERF_BASE_URL ?? "http://127.0.0.1:3075";
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const OUT = process.env.PERF_OUT;
const BUSY = '[data-skeleton], [aria-busy="true"], .animate-pulse';

interface Load {
  readonly name: string;
  readonly path: string;
  readonly target: string;
}

interface Nav {
  readonly click: string;
  readonly from: string;
  readonly name: string;
  readonly path: string;
  readonly target: string;
}

const LOADS: readonly Load[] = [
  { name: "inbox", path: "/inbox", target: "[data-thread]" },
  {
    name: "inbox waiting",
    path: "/inbox?tab=waiting",
    target: "[data-thread]",
  },
  {
    name: "settings/profile",
    path: "/settings/profile",
    target: "main h1, h1",
  },
  {
    name: "settings/members",
    path: "/settings/members",
    target: "main h1, h1",
  },
];

const NAVS: readonly Nav[] = [
  {
    name: "inbox → waiting tab",
    from: "/inbox",
    click: 'a[href*="tab=waiting"]',
    path: "/inbox?tab=waiting",
    target: "[data-thread]",
  },
  {
    name: "waiting → needs reply tab",
    from: "/inbox?tab=waiting",
    click: 'a[href*="tab=needs_reply"]',
    path: "/inbox",
    target: "[data-thread]",
  },
  {
    name: "inbox → open thread",
    from: "/inbox",
    click: "[data-thread]",
    path: "/inbox",
    target: "article h1",
  },
  {
    name: "settings profile → members",
    from: "/settings/profile",
    click: 'a[href="/settings/members"]',
    path: "/settings/members",
    target: "h1",
  },
  {
    name: "settings members → organization",
    from: "/settings/members",
    click: 'a[href="/settings/organization"]',
    path: "/settings/organization",
    target: "h1",
  },
  {
    name: "settings → inbox",
    from: "/settings/profile",
    click: 'a[href^="/inbox"]',
    path: "/inbox",
    target: "[data-thread]",
  },
];

declare global {
  interface Window {
    __cls: number;
    __lcp: number;
    __shifts: { t: number; v: number; src: string[] }[];
  }
}

const observe = () => {
  window.__cls = 0;
  window.__lcp = 0;
  window.__shifts = [];
  const describe = (node?: Node | null) => {
    if (!(node instanceof Element)) {
      return node?.nodeName ?? "?";
    }
    const cls = node.getAttribute("class")?.split(" ").slice(0, 3).join(".");
    return `${node.tagName.toLowerCase()}${node.id ? `#${node.id}` : ""}${cls ? `.${cls}` : ""}`;
  };
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries() as unknown as {
      startTime: number;
      value: number;
      sources: { node?: Node }[];
    }[]) {
      window.__cls += entry.value;
      window.__shifts.push({
        t: Math.round(entry.startTime),
        v: Number(entry.value.toFixed(4)),
        src: entry.sources.map((source) => describe(source.node)),
      });
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      window.__lcp = entry.startTime;
    }
  }).observe({ type: "largest-contentful-paint", buffered: true });
};

const waitReady = (page: Page, target: string) =>
  page.evaluate(
    ({ target, busy }) =>
      new Promise<number>((resolve) => {
        const check = () =>
          document.querySelector(target) && !document.querySelector(busy)
            ? resolve(performance.now())
            : requestAnimationFrame(check);
        check();
      }),
    { target, busy: BUSY }
  );

const settle = (page: Page) => page.waitForTimeout(600);

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

const signIn = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto("/");
  const status = await page.evaluate(
    async () => (await fetch("/api/dev/sign-in", { method: "POST" })).status
  );
  if (status !== 200) {
    throw new Error(`dev sign-in failed: ${status}`);
  }
  await page.goto("/inbox");
  await page.locator("[data-thread]").first().waitFor({ timeout: 60_000 });
  const state = await context.storageState();
  await context.close();
  return state;
};

type State = Awaited<ReturnType<typeof signIn>>;

const measureLoad = async (
  browser: Browser,
  state: State,
  load: Load,
  warm: boolean
) => {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: state,
    viewport: { width: 1440, height: 900 },
  });
  await context.addInitScript(observe);
  const page = await context.newPage();
  if (warm) {
    await page.goto(load.path);
    await waitReady(page, load.target);
    await settle(page);
  }
  await page.goto(load.path, { waitUntil: "commit" });
  const ready = await waitReady(page, load.target);
  await settle(page);
  const result = await page.evaluate(() => {
    const nav = performance.getEntriesByType(
      "navigation"
    )[0] as PerformanceNavigationTiming;
    const fcp =
      performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    const resources = performance.getEntriesByType(
      "resource"
    ) as PerformanceResourceTiming[];
    const js = resources.filter(
      (entry) => entry.name.endsWith(".js") || entry.initiatorType === "script"
    );
    return {
      ttfb: nav.responseStart,
      fcp,
      lcp: window.__lcp,
      cls: window.__cls,
      shifts: window.__shifts,
      jsKb: js.reduce((total, entry) => total + entry.transferSize, 0) / 1024,
      jsFiles: js.length,
      requests: resources.length,
    };
  });
  await context.close();
  return { ...result, ready };
};

const measureNav = async (page: Page, nav: Nav) => {
  await page.goto(nav.from);
  await waitReady(page, nav.click);
  await page.waitForLoadState("networkidle");
  await settle(page);
  return page.evaluate(
    ({ nav, busy }) =>
      new Promise<{ ms: number; cls: number; shifts: Window["__shifts"] }>(
        (resolve, reject) => {
          window.__cls = 0;
          window.__shifts = [];
          const element = document.querySelector<HTMLElement>(nav.click);
          if (!element) {
            reject(new Error(`missing ${nav.click}`));
            return;
          }
          const before = document.querySelector(nav.target);
          const start = performance.now();
          element.click();
          const check = () => {
            const here = `${location.pathname}${location.search}`;
            const target = document.querySelector(nav.target);
            if (
              here.startsWith(nav.path) &&
              target &&
              target !== before &&
              !document.querySelector(busy)
            ) {
              const ms = performance.now() - start;
              setTimeout(
                () =>
                  resolve({ ms, cls: window.__cls, shifts: window.__shifts }),
                600
              );
            } else {
              requestAnimationFrame(check);
            }
          };
          requestAnimationFrame(check);
        }
      ),
    { nav, busy: BUSY }
  );
};

const round = (value: number) => Math.round(value * 10) / 10;

const main = async () => {
  const browser = await chromium.launch();
  const state = await signIn(browser);
  const report: Record<string, unknown> = {
    base: BASE,
    runs: RUNS,
    loads: {},
    navs: {},
  };
  const rows: string[] = [
    "| Scenario | ready ms | TTFB | FCP | LCP | CLS (max) | JS kB | requests |",
    "|---|---|---|---|---|---|---|---|",
  ];
  for (const warm of [false, true]) {
    for (const load of LOADS) {
      const runs: Awaited<ReturnType<typeof measureLoad>>[] = [];
      for (let run = 0; run < RUNS; run++) {
        runs.push(await measureLoad(browser, state, load, warm));
      }
      const key = `${warm ? "warm" : "cold"} ${load.name}`;
      (report.loads as Record<string, unknown>)[key] = runs;
      const pick = (
        field: "ready" | "ttfb" | "fcp" | "lcp" | "jsKb" | "requests"
      ) => round(median(runs.map((run) => run[field])));
      rows.push(
        `| ${key} | ${pick("ready")} | ${pick("ttfb")} | ${pick("fcp")} | ${pick("lcp")} | ${Math.max(...runs.map((run) => run.cls)).toFixed(4)} | ${pick("jsKb")} | ${pick("requests")} |`
      );
    }
  }
  rows.push(
    "",
    "| Navigation | ms (median) | ms (max) | CLS (max) |",
    "|---|---|---|---|"
  );
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: state,
    viewport: { width: 1440, height: 900 },
  });
  await context.addInitScript(observe);
  const page = await context.newPage();
  for (const nav of NAVS) {
    const runs: {
      ms: number;
      cls: number;
      shifts: unknown[];
      error?: string;
    }[] = [];
    for (let run = 0; run < RUNS; run++) {
      runs.push(
        await measureNav(page, nav).catch((error: Error) => ({
          ms: Number.NaN,
          cls: Number.NaN,
          shifts: [],
          error: error.message,
        }))
      );
    }
    (report.navs as Record<string, unknown>)[nav.name] = runs;
    const ms = runs.map((run) => run.ms);
    rows.push(
      `| ${nav.name} | ${round(median(ms))} | ${round(Math.max(...ms))} | ${Math.max(...runs.map((run) => run.cls)).toFixed(4)} |`
    );
  }
  await browser.close();
  console.log(rows.join("\n"));
  if (OUT) {
    writeFileSync(OUT, JSON.stringify(report, null, 2));
  }
};

await main();
