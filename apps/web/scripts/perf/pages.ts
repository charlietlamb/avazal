import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { type Browser, chromium, type Page } from "@playwright/test";
import {
  recordRenders,
  takeRenders,
  totalRenders,
} from "../../e2e/render-probe";
import { AREAS } from "./areas";
import { stubLatency } from "./latency-stub";
import { BUSY, observe } from "./probe";
import {
  CALENDAR_WEEK,
  INTERACTIONS,
  type Interaction,
  LOADS,
  type Load,
  STEP_MS,
  settle,
  UNSEEDED,
  type Unseeded,
} from "./scenarios";
import { stubSlackCanvas } from "./slack-canvas-stub";

const BASE = process.env.PERF_BASE_URL ?? "http://127.0.0.1:3075";
const RUNS = Number(process.env.PERF_RUNS ?? 5);
const OUT = process.env.PERF_OUT;
const CLIENT_RTT_MS = Number(process.env.PERF_CLIENT_RTT_MS ?? 0);
const DEVICE_CACHE_SAVE_MS = 3000;
const PROFILE = process.env.PERF_PROFILE === "1";
const PROFILE_TOP = 20;
const CALLERS_FOR_TOP = 5;
const CALLER_STACKS = 3;
const CALLER_DEPTH = 8;
const TOP_RENDERS = 6;
const ONLY = process.env.PERF_ONLY ? new RegExp(process.env.PERF_ONLY) : null;
const wanted = ({ name }: { readonly name: string }) =>
  ONLY === null || ONLY.test(name);
const SIGN_IN_MS = 180_000;
const RUN_LIMIT_MS = STEP_MS * 6;
const VIEWPORT = { width: 1440, height: 900 };

const log = (line: string) => console.log(`[perf] ${line}`);

const within = <T>(work: Promise<T>, ms: number, label: string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms} ms`)),
      ms
    );
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });

const messageOf = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).split("\n")[0] ??
  "unknown error";

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

const round = (value: number) => Math.round(value * 10) / 10;

const show = (value: number) =>
  Number.isNaN(value) ? "-" : String(round(value));

const sha = () => {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"]).toString().trim();
  } catch {
    return "unknown";
  }
};

const waitReady = async (page: Page, target: string) => {
  const handle = await page.waitForFunction(
    ({ target, busy }) =>
      document.querySelector(target) && !document.querySelector(busy)
        ? performance.now()
        : false,
    { target, busy: BUSY },
    { polling: "raf", timeout: STEP_MS }
  );
  return (await handle.jsonValue()) as number;
};

const signIn = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: BASE });
  const page = await context.newPage();
  await page.goto("/", { timeout: SIGN_IN_MS });
  const status = await page.evaluate(
    async () => (await fetch("/api/dev/sign-in", { method: "POST" })).status
  );
  if (status !== 200) {
    throw new Error(`dev sign-in failed: ${status}`);
  }
  await page.goto("/", { timeout: SIGN_IN_MS });
  await page.locator("[data-design=sidebar]").waitFor({ timeout: SIGN_IN_MS });
  const state = await context.storageState();
  await context.close();
  return state;
};

type State = Awaited<ReturnType<typeof signIn>>;

const newPage = async (browser: Browser, state: State) => {
  const context = await browser.newContext({
    baseURL: BASE,
    storageState: state,
    viewport: VIEWPORT,
  });
  await context.addInitScript(observe);
  await stubSlackCanvas(context);
  await stubLatency(context);
  const page = await context.newPage();
  page.on("crash", () => log("page crashed"));
  await recordRenders(page);
  if (CLIENT_RTT_MS > 0) {
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: CLIENT_RTT_MS,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  }
  return page;
};

const measureLoad = async (
  browser: Browser,
  state: State,
  load: Load,
  warm: boolean
) => {
  const page = await newPage(browser, state);
  try {
    if (warm) {
      await page.goto(load.path, { timeout: STEP_MS });
      await waitReady(page, load.target);
      await settle(page);
      await page.waitForTimeout(DEVICE_CACHE_SAVE_MS);
    }
    await page.goto(load.path, { waitUntil: "commit", timeout: STEP_MS });
    const ready = await waitReady(page, load.target);
    await settle(page);
    const result = await page.evaluate(() => {
      const nav = performance.getEntriesByType(
        "navigation"
      )[0] as PerformanceNavigationTiming;
      const fcp =
        performance.getEntriesByName("first-contentful-paint")[0]?.startTime ??
        0;
      const resources = performance.getEntriesByType(
        "resource"
      ) as PerformanceResourceTiming[];
      const js = resources.filter(
        (entry) =>
          entry.name.endsWith(".js") || entry.initiatorType === "script"
      );
      return {
        ttfb: nav.responseStart,
        fcp,
        lcp: window.__lcp,
        cls: window.__cls,
        shifts: window.__shifts,
        jsKb: js.reduce((total, entry) => total + entry.transferSize, 0) / 1024,
        requests: resources.length,
      };
    });
    return { ...result, ready };
  } finally {
    await page.context().close();
  }
};

interface InteractionResult {
  readonly busyFrames: number;
  readonly cls: number;
  readonly ms: number;
  readonly profile?: readonly string[];
  readonly renders: number;
  readonly requests: number;
  readonly topRenders: string;
  readonly urls: readonly string[];
  readonly work: number;
}

type Cdp = Awaited<ReturnType<ReturnType<Page["context"]>["newCDPSession"]>>;

const startProfile = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Profiler.enable");
  await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
  await cdp.send("Profiler.start");
  return cdp;
};

const IGNORED_FRAMES = new Set(["(idle)", "(program)", "(garbage collector)"]);

const stopProfile = async (cdp: Cdp) => {
  const { profile } = await cdp.send("Profiler.stop");
  await cdp.detach();
  const nodes = new Map(profile.nodes.map((node) => [node.id, node]));
  const self = new Map<string, number>();
  const deltas = profile.timeDeltas ?? [];
  for (const [index, id] of (profile.samples ?? []).entries()) {
    const frame = nodes.get(id)?.callFrame;
    if (frame === undefined) {
      continue;
    }
    const file = frame.url.split("/").pop() ?? "";
    const key = `${frame.functionName || "(anonymous)"} ${file}:${frame.lineNumber + 1}`;
    self.set(key, (self.get(key) ?? 0) + (deltas[index] ?? 0) / 1000);
  }
  const parents = new Map<number, number>();
  for (const node of profile.nodes) {
    for (const child of node.children ?? []) {
      parents.set(child, node.id);
    }
  }
  const label = (id: number) => {
    const frame = nodes.get(id)?.callFrame;
    return frame === undefined
      ? "?"
      : `${frame.functionName || "(anonymous)"} ${frame.url.split("/").pop() ?? ""}:${frame.lineNumber + 1}`;
  };
  const stack = (id: number) => {
    const frames: string[] = [];
    let at = parents.get(id);
    while (at !== undefined && frames.length < CALLER_DEPTH) {
      const name = label(at);
      if (!name.startsWith("(root)")) {
        frames.push(name.split(" ")[0] ?? name);
      }
      at = parents.get(at);
    }
    return frames.join(" < ");
  };
  const callers = new Map<string, Map<string, number>>();
  for (const [index, id] of (profile.samples ?? []).entries()) {
    const key = label(id);
    const byStack = callers.get(key) ?? new Map<string, number>();
    const path = stack(id);
    byStack.set(path, (byStack.get(path) ?? 0) + (deltas[index] ?? 0) / 1000);
    callers.set(key, byStack);
  }
  const top = [...self]
    .filter(([key]) => !IGNORED_FRAMES.has(key.split(" ")[0] ?? ""))
    .sort((left, right) => right[1] - left[1])
    .slice(0, PROFILE_TOP);
  return top.flatMap(([key, ms], rank) => [
    `${ms.toFixed(1)} ms ${key}`,
    ...(rank < CALLERS_FOR_TOP
      ? [...(callers.get(key) ?? new Map<string, number>())]
          .sort((left, right) => right[1] - left[1])
          .slice(0, CALLER_STACKS)
          .map(([path, pathMs]) => `    ${pathMs.toFixed(1)} ms ← ${path}`)
      : []),
  ]);
};

const measureInteraction = async (
  page: Page,
  scenario: Interaction,
  profiled: boolean
): Promise<InteractionResult> => {
  await scenario.setup(page);
  await page.evaluate(({ target, busy }) => window.__perfArm(target, busy), {
    target: scenario.target,
    busy: BUSY,
  });
  const urls: string[] = [];
  const onRequest = (request: { url: () => string }) => {
    urls.push(request.url());
  };
  page.on("request", onRequest);
  try {
    const cdp = profiled ? await startProfile(page) : null;
    await takeRenders(page);
    await scenario.act(page);
    await page.waitForFunction(
      () => window.__perfRun?.paintAt != null,
      undefined,
      { timeout: STEP_MS }
    );
    const renders = await takeRenders(page);
    const profile = cdp === null ? undefined : await stopProfile(cdp);
    await settle(page);
    const run = await page.evaluate(() => {
      window.__perfStop();
      return { ...window.__perfRun, cls: window.__cls };
    });
    if (run.inputAt == null || run.paintAt == null) {
      throw new Error("no trusted input was seen");
    }
    return {
      ms: run.paintAt - run.inputAt,
      work: (run.commitAt ?? run.paintAt) - (run.actAt ?? run.inputAt),
      profile,
      renders: totalRenders(renders),
      topRenders: Object.entries(renders)
        .sort((left, right) => right[1] - left[1])
        .slice(0, TOP_RENDERS)
        .map(([name, times]) => `${name}×${times}`)
        .join(" "),
      busyFrames: run.busyFrames ?? 0,
      cls: run.cls,
      requests: urls.length,
      urls,
    };
  } finally {
    page.off("request", onRequest);
    await scenario.cleanup?.(page).catch(() => undefined);
  }
};

interface Failed {
  readonly error: string;
}

const isFailed = (run: object): run is Failed => "error" in run;

const attempt = async <T extends object>(
  label: string,
  work: () => Promise<T>
): Promise<T | Failed> => {
  try {
    return await within(work(), RUN_LIMIT_MS, label);
  } catch (error) {
    return { error: messageOf(error) };
  }
};

const status = (ok: number, total: number, runs: readonly object[]) => {
  const failure = runs.find(isFailed);
  return ok === total ? `${ok}/${total}` : `${ok}/${total} (${failure?.error})`;
};

const runLoads = async (browser: Browser, state: State) => {
  const report: Record<string, unknown> = {};
  const rows = [
    "| Load | ready ms | TTFB | FCP | LCP | CLS (max) | JS kB | requests | ok |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  for (const warm of [false, true]) {
    for (const load of LOADS.filter(wanted)) {
      const key = `${warm ? "warm" : "cold"} ${load.name}`;
      const runs: (Awaited<ReturnType<typeof measureLoad>> | Failed)[] = [];
      for (let run = 1; run <= RUNS; run++) {
        const result = await attempt(key, () =>
          measureLoad(browser, state, load, warm)
        );
        runs.push(result);
        log(
          `${key} ${run}/${RUNS}: ${isFailed(result) ? `FAILED ${result.error}` : `ready ${round(result.ready)} ms`}`
        );
      }
      report[key] = runs;
      const ok = runs.filter(
        (run): run is Awaited<ReturnType<typeof measureLoad>> => !isFailed(run)
      );
      const pick = (
        field: "ready" | "ttfb" | "fcp" | "lcp" | "jsKb" | "requests"
      ) => show(median(ok.map((run) => run[field])));
      const cls = ok.length
        ? Math.max(...ok.map((run) => run.cls)).toFixed(4)
        : "-";
      rows.push(
        `| ${key} | ${pick("ready")} | ${pick("ttfb")} | ${pick("fcp")} | ${pick("lcp")} | ${cls} | ${pick("jsKb")} | ${pick("requests")} | ${status(ok.length, RUNS, runs)} |`
      );
    }
  }
  return { report, rows };
};

const runInteractions = async (
  browser: Browser,
  state: State,
  scenarios: readonly Interaction[]
) => {
  const report: Record<string, unknown> = {};
  const rows = [
    "| Interaction | input→paint ms (median) | max | work ms (median) | components rendered (median) | skeleton frames (median) | requests (median) | CLS (max) | ok |",
    "|---|---|---|---|---|---|---|---|---|",
  ];
  let page = await newPage(browser, state);
  for (const scenario of scenarios) {
    const runs: (InteractionResult | Failed)[] = [];
    for (let run = 1; run <= RUNS; run++) {
      if (page.isClosed()) {
        page = await newPage(browser, state);
      }
      const result = await attempt(scenario.name, () =>
        measureInteraction(page, scenario, PROFILE && run === RUNS)
      );
      runs.push(result);
      log(
        `${scenario.name} ${run}/${RUNS}: ${isFailed(result) ? `FAILED ${result.error}` : `${round(result.ms)} ms (work ${round(result.work)} ms), ${result.renders} renders [${result.topRenders}], ${result.busyFrames} skeleton frames, ${result.requests} requests`}`
      );
      if (!isFailed(result) && result.profile !== undefined) {
        log(`${scenario.name} profile:\n  ${result.profile.join("\n  ")}`);
      }
    }
    report[scenario.name] = runs;
    const ok = runs.filter((run): run is InteractionResult => !isFailed(run));
    const ms = ok.map((run) => run.ms);
    const cls = ok.length
      ? Math.max(...ok.map((run) => run.cls)).toFixed(4)
      : "-";
    rows.push(
      `| ${scenario.name} | ${show(median(ms))} | ${ok.length ? round(Math.max(...ms)) : "-"} | ${show(median(ok.map((run) => run.work)))} | ${show(median(ok.map((run) => run.renders)))} | ${show(median(ok.map((run) => run.busyFrames)))} | ${show(median(ok.map((run) => run.requests)))} | ${cls} | ${status(ok.length, RUNS, runs)} |`
    );
  }
  if (!page.isClosed()) {
    await page.context().close();
  }
  return { report, rows };
};

const partition = async (
  browser: Browser,
  state: State,
  scenarios: readonly Interaction[]
) => {
  const page = await newPage(browser, state);
  const ready: Interaction[] = [];
  const skipped: Unseeded[] = [...UNSEEDED];
  for (const scenario of scenarios) {
    const reason = scenario.seeded
      ? await within(scenario.seeded(page), RUN_LIMIT_MS, scenario.name).catch(
          (error: unknown) => `seed check failed: ${messageOf(error)}`
        )
      : null;
    if (reason === null) {
      ready.push(scenario);
    } else {
      skipped.push({ name: scenario.name, reason });
    }
  }
  await page.context().close();
  return { ready, skipped };
};

const main = async () => {
  const commit = sha();
  log(`base ${BASE}, ${RUNS} runs, step timeout ${STEP_MS} ms, sha ${commit}`);
  const browser = await chromium.launch();
  log("signing in");
  const state = await signIn(browser);
  const { ready, skipped } = await partition(
    browser,
    state,
    [...INTERACTIONS, ...AREAS, CALENDAR_WEEK].filter(wanted)
  );
  for (const skip of skipped) {
    log(`${skip.name}: not seeded (${skip.reason})`);
  }
  const loads = await runLoads(browser, state);
  const interactions = await runInteractions(browser, state, ready);
  await browser.close();
  const rows = [
    ...loads.rows,
    "",
    ...interactions.rows,
    ...skipped.map((skip) => `| ${skip.name} | not seeded: ${skip.reason} |`),
  ];
  console.log(rows.join("\n"));
  if (OUT) {
    mkdirSync(dirname(OUT), { recursive: true });
    writeFileSync(
      OUT,
      JSON.stringify(
        {
          base: BASE,
          runs: RUNS,
          sha: commit,
          at: new Date().toISOString(),
          loads: loads.report,
          interactions: interactions.report,
          skipped,
          table: rows.join("\n"),
        },
        null,
        2
      )
    );
    log(`wrote ${OUT}`);
  }
};

await main();
