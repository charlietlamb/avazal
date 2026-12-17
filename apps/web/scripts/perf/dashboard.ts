import { createHmac } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import {
  type Browser,
  type BrowserContext,
  chromium,
  type Page,
} from "@playwright/test";
import {
  recordRenders,
  takeRenders,
  totalRenders,
} from "../../e2e/render-probe";
import {
  DASHBOARD_PAGES,
  type DashboardPage,
  SETTINGS_GENERAL,
} from "./dashboard-pages";
import {
  type DashboardTrace,
  type FrameState,
  observeDashboard,
} from "./dashboard-probe";
import { startH2Proxy, trustArgs } from "./h2-proxy";

const ORIGIN =
  process.env.PERF_BASE_URL ??
  process.env.E2E_WEB_URL ??
  "http://www.localhost:3075";
const ONLY = process.env.PERF_ONLY ? new RegExp(process.env.PERF_ONLY) : null;
const selectedPages = ONLY
  ? DASHBOARD_PAGES.filter(({ path }) => ONLY.test(path))
  : null;
if (selectedPages?.length === 0) {
  throw new Error("PERF_ONLY did not match any dashboard paths");
}

const settingsTargets = (selectedPages ?? DASHBOARD_PAGES).filter(({ path }) =>
  selectedPages
    ? path.startsWith("/settings/") && path !== SETTINGS_GENERAL.path
    : ["/settings/profile", "/settings/members"].includes(path)
);

const H2 = process.env.PERF_TRANSPORT === "h2";
const proxy = H2
  ? await startH2Proxy(ORIGIN.replace("//www.localhost", "//127.0.0.1"))
  : null;
const BASE = proxy?.url ?? ORIGIN;
const LEDGER = new URL(process.env.LEDGER_API_URL ?? "http://127.0.0.1:3073");
const LEDGER_HOST = LEDGER.host;
LEDGER.hostname = "127.0.0.1";
const WEBHOOKS = `${LEDGER.href.replace(/\/$/, "")}/webhooks/in`;
const RUNS = Number(process.env.PERF_RUNS ?? 3);
const EVENTS = Number(process.env.PERF_EVENTS ?? 3000);
const CPU = Number(process.env.PERF_CPU ?? 4);
const RTT = Number(process.env.PERF_CLIENT_RTT_MS ?? 100);
const OUT = process.env.PERF_OUT;
const VIDEO = process.env.PERF_VIDEO;
const SHOTS = process.env.PERF_SHOTS;
const STEP_MS = 30_000;
const SETTLE_MS = 8000;
const IDLE_MS = 15_000;
const SETTINGS_NAV = process.env.PERF_SETTINGS_NAV === "1";
const DEMO = process.env.PERF_DEMO === "1";
const PAGE_SETTLE_MS = 1500;
const WARM_PRIME_MS = 4000;
const SECRET = "whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw";
const SOURCE = "Perf issues";
const BATCH = 50;
const NAV = ["Inbox", "Chains", "People", "Sources", "Log"] as const;
const BUSY = '[data-skeleton], [aria-busy="true"], .animate-pulse';
const MAPPING = {
  version: "v1",
  each: "$.items",
  slot: "$.id",
  eventKey: "perf:{$.id}",
  type: "linear.issue.updated",
  subject: "linear:{$.issue}",
  title: "{$.title}",
  actor: "webhook:user:{$.by}",
  data: "$",
};
const PEOPLE = Array.from({ length: 24 }, (_, index) => `person${index}`);

type Row = Record<string, number>;

const log = (line: string) => console.log(`[dashboard] ${line}`);

const median = (values: readonly number[]) => {
  const sorted = values.filter(Number.isFinite).toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

const blocking = (trace: DashboardTrace, from: number, to: number) =>
  trace.longTasks
    .filter(({ start }) => start >= from && start <= to)
    .reduce((sum, { duration }) => sum + Math.max(0, duration - 50), 0);

const longTasks = (trace: DashboardTrace, from: number, to: number) =>
  trace.longTasks.filter(({ start }) => start >= from && start <= to).length;

const timeIn = (
  trace: DashboardTrace,
  from: number,
  to: number,
  states: readonly FrameState[]
) =>
  trace.frames
    .filter(({ t }) => t > from && t <= to)
    .reduce(
      (sum, frame, index, frames) =>
        states.includes((frames[index - 1] ?? frame).state)
          ? sum + frame.gap
          : sum,
      0
    );

const shiftsIn = (trace: DashboardTrace, from: number, to: number) =>
  trace.shifts
    .filter(({ t }) => t >= from && t <= to)
    .reduce((sum, { value }) => sum + value, 0);

const slowestEvent = (trace: DashboardTrace, from: number, to: number) =>
  Math.max(
    0,
    ...trace.events
      .filter(({ start }) => start >= from && start <= to)
      .map(({ duration }) => duration)
  );

const droppedFrames = (trace: DashboardTrace, from: number, to: number) =>
  trace.frames.filter(({ t, gap }) => t > from && t <= to && gap > 50).length;

const traceOf = (page: Page) => page.evaluate(() => window.__dash);

const now = (page: Page) => page.evaluate(() => performance.now());

const ready = (page: Page, title: string, target?: DashboardPage) =>
  page
    .waitForFunction(
      ({ title, busy, target }) => {
        const hasBox = (element: Element): boolean =>
          element.getClientRects().length > 0 ||
          (getComputedStyle(element).display === "contents" &&
            [...element.children].some(hasBox));
        const visible = (selector: string) =>
          [...document.querySelectorAll(selector)].some(hasBox);
        if (target && location.pathname !== target.path) {
          return false;
        }
        if (target?.content && !visible(target.content)) {
          return false;
        }
        const heading = [...document.querySelectorAll("h1")].find(
          (element) =>
            element.textContent === title && element.getClientRects().length > 0
        );
        const loading = visible(busy);
        const rows =
          title !== "Log" ||
          visible("[data-index]") ||
          (document.body?.innerText ?? "").includes("No events");
        return heading && rows && !loading ? performance.now() : false;
      },
      { title, busy: BUSY, target },
      { polling: "raf", timeout: STEP_MS }
    )
    .then(async (handle) => (await handle.jsonValue()) as number)
    .catch(async (error: unknown) => {
      const stuck = `stuck-${title}-${Date.now()}`;
      await shoot(page, stuck);
      log(`${stuck} at ${new URL(page.url()).pathname}`);
      throw error;
    });

const signedState = async (browser: Browser) => {
  if (DEMO) {
    if (process.env.PERF_SEED === "1") {
      throw new Error("The demo uses built-in data and cannot be seeded");
    }
    return;
  }
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto("/log");
  const status = await page.evaluate(async () => {
    let response = await fetch("/api/dev/sign-in", { method: "POST" });
    for (
      let attempt = 0;
      attempt < 5 && response.status === 503;
      attempt += 1
    ) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      response = await fetch("/api/dev/sign-in", { method: "POST" });
    }
    return response.status;
  });
  if (status !== 200) {
    throw new Error(`dev sign-in failed: ${status}`);
  }
  if (process.env.PERF_SEED === "1") {
    await seed(page);
  }
  const state = await context.storageState();
  await context.close();
  return state;
};

const ledgerCall = (page: Page, operation: string, body: object) =>
  page.evaluate(
    async ({ operation, body }) => {
      const response = await fetch(`/api/ledger/v1/${operation}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return response.json();
    },
    { operation, body }
  );

const deliver = async (sourceId: string, id: string, items: object[]) => {
  const body = JSON.stringify({ items });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac(
    "sha256",
    Buffer.from(SECRET.replace("whsec_", ""), "base64")
  )
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");
  const response = await fetch(`${WEBHOOKS}/${sourceId}`, {
    method: "POST",
    headers: {
      host: LEDGER_HOST,
      "content-type": "application/json",
      "webhook-id": id,
      "webhook-timestamp": timestamp,
      "webhook-signature": `v1,${signature}`,
    },
    body,
  });
  if (response.status !== 202) {
    throw new Error(`delivery failed: ${response.status}`);
  }
};

const seed = async (page: Page) => {
  const sources = (await ledgerCall(page, "sources.list", {})) as {
    items: { id: string; name: string }[];
  };
  const { id } =
    sources.items.find(({ name }) => name === SOURCE) ??
    ((await ledgerCall(page, "sources.create", {
      name: SOURCE,
      kind: "webhook",
      mapping: MAPPING,
      secret: SECRET,
    })) as { id: string });
  const start = Date.now();
  const items = Array.from({ length: EVENTS }, (_, index) => ({
    id: `perf-${start}-${index}`,
    issue: `ENG-${index % 400}`,
    title: `Change ${index} to retry budgets in the ingest worker`,
    by: PEOPLE[index % PEOPLE.length],
  }));
  for (let index = 0; index < items.length; index += BATCH) {
    await deliver(
      id,
      `perf_${start}_${index}`,
      items.slice(index, index + BATCH)
    );
  }
  log(`seeded ${EVENTS} events`);
};

type State = Awaited<ReturnType<typeof signedState>>;

const newContext = async (browser: Browser, state: State, video: boolean) => {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: state,
    colorScheme: "dark",
    viewport: { width: 1440, height: 900 },
    ...(video && VIDEO ? { recordVideo: { dir: VIDEO } } : {}),
  });
  await context.addInitScript(() =>
    localStorage.setItem("avazal.onboarding.dismissed", "1")
  );
  await context.addInitScript(observeDashboard);
  return context;
};

const throttle = async (context: BrowserContext, page: Page) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: RTT,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
};

const shoot = async (page: Page, name: string) => {
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: `${SHOTS}/${name}.png` });
  }
};

const navigationMetrics = (page: Page) =>
  page.evaluate(() => {
    const [navigation] = performance.getEntriesByType(
      "navigation"
    ) as PerformanceNavigationTiming[];
    const resources = performance.getEntriesByType(
      "resource"
    ) as PerformanceResourceTiming[];
    const scripts = resources.filter(
      ({ initiatorType, name }) =>
        initiatorType === "script" || new URL(name).pathname.endsWith(".js")
    );
    return {
      fcp:
        performance.getEntriesByName("first-contentful-paint")[0]?.startTime ??
        Number.NaN,
      ttfb: navigation?.responseStart ?? Number.NaN,
      scripts: scripts.length,
      scriptKb:
        scripts.reduce((sum, entry) => sum + entry.transferSize, 0) / 1024,
    };
  });

const loadRow = async (
  page: Page,
  target: DashboardPage,
  settleMs = SETTLE_MS
) => {
  let requests = 0;
  const countRequest = () => {
    requests += 1;
  };
  page.on("request", countRequest);
  try {
    await page.goto(target.path, { waitUntil: "commit", timeout: STEP_MS });
    const at = await ready(page, target.title, target);
    await page.waitForTimeout(settleMs);
    const trace = await traceOf(page);
    return {
      ...(await navigationMetrics(page)),
      firstFrame:
        trace.frames.find(({ state }) => state !== "blank")?.t ?? Number.NaN,
      ready: at,
      blankMs: timeIn(trace, 0, at, ["blank"]),
      emptyMs: timeIn(trace, 0, at, ["empty"]),
      tbt: blocking(trace, 0, at),
      settleTbt: blocking(trace, at, at + settleMs),
      longTasks: longTasks(trace, 0, at + settleMs),
      cls: shiftsIn(trace, 0, at + settleMs),
      requests,
    };
  } finally {
    page.off("request", countRequest);
  }
};

const step = async (
  page: Page,
  act: () => Promise<unknown>,
  title: string,
  name: string,
  target?: DashboardPage
) => {
  const from = await now(page);
  await act();
  const at = await ready(page, title, target);
  await page.waitForTimeout(600);
  const trace = await traceOf(page);
  await shoot(page, name);
  return {
    ms: at - from,
    blankMs: timeIn(trace, from, at, ["blank"]),
    emptyMs: timeIn(trace, from, at, ["empty"]),
    tbt: blocking(trace, from, at + 600),
    inp: slowestEvent(trace, from, at + 600),
    cls: shiftsIn(trace, from, at + 600),
  };
};

const navLink = (page: Page, name: string) =>
  page
    .locator("[data-slot=sidebar-wrapper]")
    .getByRole("link", { name, exact: true })
    .first();

const settingsNavigation = async (page: Page, pass: string, run: number) => {
  const rows: Record<string, Row> = {};
  rows[`nav Log → Settings (${pass})`] = await step(
    page,
    () => navLink(page, "Settings").click(),
    SETTINGS_GENERAL.title,
    `nav-settings-${pass}-${run}`,
    SETTINGS_GENERAL
  );
  for (const target of settingsTargets) {
    rows[`nav Settings → ${target.title} (${pass})`] = await step(
      page,
      () => navLink(page, target.title).click(),
      target.title,
      `nav-settings-${target.title}-${pass}-${run}`,
      target
    );
  }
  rows[`nav Settings → Log (${pass})`] = await step(
    page,
    () => navLink(page, "Settings").click(),
    "Log",
    `nav-settings-log-${pass}-${run}`
  );
  return rows;
};

const pageTiming = async (
  browser: Browser,
  state: State,
  pages: readonly DashboardPage[],
  run: number
) => {
  const rows: Record<string, Row> = {};
  for (const target of pages) {
    const context = await newContext(browser, state, false);
    try {
      const page = await context.newPage();
      await throttle(context, page);
      rows[`cold load ${target.path}`] = await loadRow(
        page,
        target,
        PAGE_SETTLE_MS
      );
      await page.waitForTimeout(WARM_PRIME_MS);
      rows[`warm load ${target.path}`] = await loadRow(
        page,
        target,
        PAGE_SETTLE_MS
      );
      const name = target.path.slice(1).replaceAll("/", "-") || "log";
      await shoot(page, `warm-${name}-${run}`);
    } finally {
      await context.close();
    }
  }
  if (SETTINGS_NAV) {
    const context = await newContext(browser, state, false);
    try {
      const page = await context.newPage();
      await throttle(context, page);
      await loadRow(page, { path: "/", title: "Log" }, PAGE_SETTLE_MS);
      for (const pass of ["first", "repeat"]) {
        Object.assign(rows, await settingsNavigation(page, pass, run));
      }
    } finally {
      await context.close();
    }
  }
  return rows;
};

const session = async (browser: Browser, state: State, run: number) => {
  const rows: Record<string, Row> = {};
  const context = await newContext(browser, state, run === 0);
  const page = await context.newPage();
  await throttle(context, page);
  await recordRenders(page);
  rows["cold load /"] = await loadRow(page, { path: "/", title: "Log" });
  await shoot(page, `cold-log-${run}`);
  for (const pass of ["first", "repeat"]) {
    for (const name of NAV) {
      rows[`nav → ${name} (${pass})`] = await step(
        page,
        () => navLink(page, name).click(),
        name,
        `nav-${name}-${pass}-${run}`
      );
    }
    Object.assign(rows, await settingsNavigation(page, pass, run));
  }
  const search = page.getByPlaceholder("Search events");
  rows["log search typing"] = await step(
    page,
    () => search.pressSequentially("retry", { delay: 120 }),
    "Log",
    `search-${run}`
  );
  await search.fill("");
  await page.waitForTimeout(800);
  const scroller = page.locator("[data-index]").first();
  await scroller.hover();
  const scrollFrom = await now(page);
  for (let index = 0; index < 40; index += 1) {
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(50);
  }
  await page.waitForTimeout(1500);
  const scrollTo = await now(page);
  const scrollTrace = await traceOf(page);
  rows["log fast scroll"] = {
    tbt: blocking(scrollTrace, scrollFrom, scrollTo),
    longTasks: longTasks(scrollTrace, scrollFrom, scrollTo),
    dropped: droppedFrames(scrollTrace, scrollFrom, scrollTo),
    emptyMs: timeIn(scrollTrace, scrollFrom, scrollTo, ["blank", "empty"]),
  };
  await page.goto("/log", { waitUntil: "commit" });
  await ready(page, "Log");
  await page.waitForTimeout(2000);
  await takeRenders(page);
  let requests = 0;
  const countRequest = () => {
    requests += 1;
  };
  page.on("request", countRequest);
  const idleFrom = await now(page);
  await page.waitForTimeout(IDLE_MS);
  const idleTo = await now(page);
  page.off("request", countRequest);
  const idleTrace = await traceOf(page);
  rows["log idle 15s"] = {
    tbt: blocking(idleTrace, idleFrom, idleTo),
    longTasks: longTasks(idleTrace, idleFrom, idleTo),
    renders: totalRenders(await takeRenders(page)),
    requests,
  };
  rows["warm reload /"] = await loadRow(page, { path: "/", title: "Log" });
  for (const target of DASHBOARD_PAGES.filter(({ path }) =>
    ["/chains", "/people", "/inbox", SETTINGS_GENERAL.path].includes(path)
  )) {
    rows[`reload ${target.path}`] = await loadRow(page, target);
  }
  await context.close();
  return rows;
};

const browser = await chromium.launch({
  args: [
    "--disable-gpu",
    "--disable-webgl",
    "--disable-3d-apis",
    ...(process.env.E2E_OFFLINE === "1"
      ? ["--proxy-server=http://127.0.0.1:1"]
      : []),
    ...(proxy ? trustArgs(proxy.spki) : []),
  ],
});
const state = await signedState(browser);
const runs: Record<string, Row>[] = [];
for (let run = 0; run < RUNS; run += 1) {
  try {
    runs.push(
      selectedPages
        ? await pageTiming(browser, state, selectedPages, run)
        : await session(browser, state, run)
    );
    log(`run ${run + 1}/${RUNS} done`);
  } catch (error) {
    log(`run ${run + 1}/${RUNS} failed: ${String(error).split("\n")[0]}`);
    await Promise.all(browser.contexts().map((context) => context.close()));
  }
}
await browser.close();

const table = Object.fromEntries(
  Object.keys(runs[0] ?? {}).map((scenario) => [
    scenario,
    Object.fromEntries(
      Object.keys(runs[0]?.[scenario] ?? {}).map((metric) => [
        metric,
        Math.round(
          median(runs.map((run) => run[scenario]?.[metric] ?? Number.NaN)) *
            1000
        ) / 1000,
      ])
    ),
  ])
);
console.log(JSON.stringify(table, null, 2));
if (OUT) {
  writeFileSync(
    OUT,
    JSON.stringify(
      {
        config: {
          cpu: CPU,
          fixture: DEMO ? "demo" : "signed-in",
          rttMs: RTT,
          transport: H2 ? "h2" : "http/1.1",
          paths: selectedPages?.map(({ path }) => path),
          settingsNavigation: selectedPages === null || SETTINGS_NAV,
          requestedRuns: RUNS,
          successfulRuns: runs.length,
        },
        table,
        runs,
      },
      null,
      2
    )
  );
}
if (runs.length !== RUNS) {
  process.exitCode = 1;
}
