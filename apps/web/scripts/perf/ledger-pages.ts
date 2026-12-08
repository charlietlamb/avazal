import { mkdirSync, writeFileSync } from "node:fs";
import {
  type Browser,
  type BrowserContext,
  chromium,
  type Page,
} from "@playwright/test";
import {
  type Call,
  duplicates,
  type Gate,
  paintTimes,
  readyAt,
  spread,
  watchLedger,
  waterfallDepth,
} from "./ledger-pages-stats";

const BASE = process.env.PERF_BASE_URL ?? "http://www.localhost:3175";
const RUNS = Number(process.env.PERF_RUNS ?? 7);
const RTT = Number(process.env.PERF_RTT_MS ?? 60);
const CPU = Number(process.env.PERF_CPU ?? 4);
const IDLE_MS = Number(process.env.PERF_IDLE_MS ?? 30_000);
const SETTLE_MS = 1500;
const SAVE_MS = 4000;
const ONLY = new RegExp(process.env.PERF_ONLY ?? ".");
const OUT = process.env.PERF_OUT ?? ".e2e/perf/web.json";
const SHOTS = process.env.PERF_SHOTS;
const BUSY = '[data-skeleton], [aria-busy="true"], .animate-pulse';
const NAV = ["Inbox", "Chains", "People", "Sources", "Log"] as const;

interface Ids {
  ask: string;
  chain: string;
  event: string;
  person: string;
}

interface Target {
  content?: string;
  name: string;
  path: string;
  title?: string;
}

const log = (line: string) => console.log(`[ledger-pages] ${line}`);

const call = <T>(page: Page, operation: string, body: object) =>
  page.evaluate(
    async ([operation, body]) => {
      const response = await fetch(`/api/ledger/v1/${operation}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      return (await response.json()) as T;
    },
    [operation, body] as const
  );

const signIn = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto("/");
  await page.evaluate(() => fetch("/api/dev/sign-in", { method: "POST" }));
  const [event, work, directory, inbox] = await Promise.all([
    call<{ items: { id: string }[] }>(page, "events.search", { limit: 1 }),
    call<{ items: { item: { id: string } }[] }>(page, "work.list", {
      limit: 1,
    }),
    call<{
      items: { personId?: string; accounts: { actor: string }[] }[];
    }>(page, "people.directory", {}),
    call<{ items: { ask: string }[] }>(page, "inbox.list", {
      group: "needsYou",
      limit: 1,
    }),
  ]);
  const [person] = directory.items;
  const ids: Ids = {
    event: event.items[0]?.id ?? "",
    chain: work.items[0]?.item.id ?? "",
    person: person?.personId ?? person?.accounts[0]?.actor ?? "",
    ask: inbox.items[0]?.ask ?? "",
  };
  if (Object.values(ids).includes("")) {
    throw new Error(`missing seed data ${JSON.stringify(ids)}`);
  }
  const state = await context.storageState();
  await context.close();
  return { ids, state };
};

const targets = (ids: Ids): Target[] => [
  { name: "log", path: "/", content: "[data-index]", title: "Log" },
  { name: "event", path: `/events/${ids.event}` },
  { name: "chains", path: "/chains", title: "Chains" },
  { name: "chain", path: `/chains/${ids.chain}` },
  { name: "people", path: "/people", title: "People" },
  { name: "person", path: `/people/${ids.person}` },
  { name: "inbox", path: "/inbox", title: "Inbox" },
  { name: "inbox-open", path: `/inbox?open=${ids.ask}` },
  { name: "sources", path: "/sources", title: "Sources" },
  { name: "settings-profile", path: "/settings/profile" },
  { name: "settings-members", path: "/settings/members" },
];

const context = (browser: Browser, state: object, scheme = "dark") =>
  browser.newContext({
    baseURL: BASE,
    storageState: state as never,
    colorScheme: scheme as "dark",
    viewport: { width: 1440, height: 900 },
  });

const open = async (ctx: BrowserContext) => {
  const page = await ctx.newPage();
  await ctx.addInitScript(() =>
    localStorage.setItem("avazal.onboarding.dismissed", "1")
  );
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU });
  await cdp.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: RTT,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  return page;
};

const gateOf = (target: Target): Gate => ({
  busy: BUSY,
  content: target.content ?? null,
  title: target.title ?? null,
});

const load = async (page: Page, target: Target) => {
  const watch = watchLedger(page);
  await page.goto(target.path, { waitUntil: "commit" });
  const ready = await readyAt(page, gateOf(target));
  const readyEnd = Date.now() - watch.origin;
  await page.waitForTimeout(SETTLE_MS);
  const paints = await paintTimes(page);
  const calls = watch.calls.filter(
    ({ start }) => start <= readyEnd + SETTLE_MS
  );
  page.removeAllListeners("request");
  page.removeAllListeners("requestfinished");
  return {
    ready,
    ...paints,
    requests: calls.length,
    depth: waterfallDepth(calls),
    duplicates: duplicates(calls),
    kb: calls.reduce((sum, { bytes }) => sum + bytes, 0) / 1024,
    jsKb: watch.scripts.kb,
    jsRequests: watch.scripts.count,
    jsDoneAt: watch.scripts.lastEnd,
    firstApiAt: Math.min(...calls.map(({ start }) => start)),
    calls,
  };
};

const opsDuring = async (page: Page, act: () => Promise<unknown>) => {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/ledger/v1/")) {
      seen.push(new URL(request.url()).pathname.split("/v1/")[1] ?? "");
    }
  });
  await act();
  page.removeAllListeners("request");
  const ops: Record<string, number> = {};
  for (const op of seen) {
    ops[op] = (ops[op] ?? 0) + 1;
  }
  return { requests: seen.length, ops };
};

const focusPage = async (page: Page) => {
  await page.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
  });
  await page.waitForTimeout(3000);
};

const summarise = (runs: Awaited<ReturnType<typeof load>>[]) => {
  const pick = (key: "ready" | "fcp" | "lcp" | "ttfb") =>
    spread(runs.map((run) => run[key]));
  const last = runs.at(-1);
  return {
    ready: pick("ready"),
    fcp: pick("fcp"),
    lcp: pick("lcp"),
    ttfb: pick("ttfb"),
    requests: last?.requests,
    waterfallDepth: last?.depth,
    duplicateRequests: last?.duplicates,
    apiKb: Math.round(last?.kb ?? 0),
    jsKb: Math.round(last?.jsKb ?? 0),
    jsRequests: last?.jsRequests,
    jsDoneAt: spread(runs.map((run) => run.jsDoneAt)),
    firstApiAt: spread(runs.map((run) => run.firstApiAt)),
    ops: [...new Set(last?.calls.map(({ op }: Call) => op))],
  };
};

const shoot = async (browser: Browser, state: object, target: Target) => {
  if (!SHOTS) {
    return;
  }
  mkdirSync(SHOTS, { recursive: true });
  for (const scheme of ["dark", "light"]) {
    const ctx = await context(browser, state, scheme);
    const page = await open(ctx);
    await load(page, target);
    await page.screenshot({ path: `${SHOTS}/${target.name}-${scheme}.png` });
    await ctx.close();
  }
};

const measure = async (browser: Browser, state: object, target: Target) => {
  const cold: Awaited<ReturnType<typeof load>>[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    const ctx = await context(browser, state);
    cold.push(await load(await open(ctx), target));
    await ctx.close();
  }
  const ctx = await context(browser, state);
  const page = await open(ctx);
  await load(page, target);
  await page.waitForTimeout(SAVE_MS);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  );
  await page.waitForTimeout(SAVE_MS);
  const warm: Awaited<ReturnType<typeof load>>[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    warm.push(await load(page, target));
  }
  const idle = await opsDuring(page, () => page.waitForTimeout(IDLE_MS));
  const onFocus = await opsDuring(page, () => focusPage(page));
  await ctx.close();
  await shoot(browser, state, target);
  return {
    cold: summarise(cold),
    warm: summarise(warm),
    idle,
    onFocus,
  };
};

const navigate = async (browser: Browser, state: object) => {
  const ctx = await context(browser, state);
  const page = await open(ctx);
  await load(page, { name: "log", path: "/", title: "Log" });
  const times: Record<string, number[]> = {};
  for (let pass = 0; pass < 3; pass += 1) {
    for (const name of NAV) {
      const from = await page.evaluate(() => performance.now());
      await page
        .locator("[data-slot=sidebar-wrapper]")
        .getByRole("link", { name: new RegExp(`^${name}`) })
        .first()
        .click();
      const at = await readyAt(page, {
        busy: BUSY,
        content: null,
        title: name,
      });
      const label = `${name}${pass === 0 ? " (first)" : ""}`;
      times[label] = [...(times[label] ?? []), at - from];
    }
  }
  await ctx.close();
  return Object.fromEntries(
    Object.entries(times).map(([name, values]) => [name, spread(values)])
  );
};

const browser = await chromium.launch({ args: ["--disable-gpu"] });
const { ids, state } = await signIn(browser);
log(`ids ${JSON.stringify(ids)}`);
const pages: Record<string, unknown> = {};
for (const target of targets(ids).filter(({ name }) => ONLY.test(name))) {
  pages[target.name] = await measure(browser, state, target).catch(
    (error: unknown) => ({
      error: String(error).split("\n")[0],
    })
  );
  log(`${target.name} ${JSON.stringify(pages[target.name])}`);
}
const nav = ONLY.test("nav") ? await navigate(browser, state) : {};
await browser.close();
const report = { config: { RUNS, RTT, CPU, IDLE_MS, BASE }, pages, nav };
mkdirSync(OUT.replace(/\/[^/]*$/, ""), { recursive: true });
writeFileSync(OUT, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
