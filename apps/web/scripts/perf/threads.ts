import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type Browser,
  type BrowserContext,
  chromium,
  type Page,
} from "@playwright/test";
import { mediaFixtures } from "./media-fixtures";
import {
  BASE,
  clientConditions,
  control,
  log,
  requireControl,
  STEP_MS,
  signIn,
  slackCalls,
  throttle,
  within,
} from "./media-session";
import { type Scroll, scrollThreadToTop } from "./scroll-probe";

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const OUT = process.env.PERF_OUT ?? join(tmpdir(), "avazal-perf-threads");
const TRACE_FILE = process.env.PERF_TRACE_FILE;
const SLACK_API_MS = Number(process.env.PERF_SLACK_API_MS ?? 150);
const SLACK_FILE_MS = Number(process.env.PERF_SLACK_FILE_MS ?? 80);
const LONG_REPLIES = Number(process.env.PERF_LONG_REPLIES ?? 250);
const SENDER = "U0BOB";
const PARTNER = "U0PARTNERX";
const GENERAL = "C0GENERAL";
const SHARED = "C0PARTNER";
const SIGN_IN_IMAGE = "small-photo.jpg";

type Kind = "recent" | "small" | "long" | "images" | "shared";

interface ThreadSpec {
  readonly channel: string;
  readonly channelName: string;
  readonly images: number;
  readonly kind: Kind;
  readonly replies: number;
  readonly rootTs: string;
  readonly tag: string;
}

interface Milestones {
  readonly images: number | null;
  readonly replies: number | null;
  readonly root: number | null;
  readonly skeleton: number | null;
}

interface Sample {
  readonly imageBytes: number;
  readonly kind: Kind;
  readonly milestones: Milestones;
  readonly phase: string;
  readonly repliesRequests: readonly {
    start: number;
    duration: number;
    ttfb: number;
  }[];
  readonly run: number;
  readonly scroll?: Scroll;
  readonly slack: { replies: number; filesInfo: number };
  readonly spans: Record<
    string,
    { count: number; totalMs: number; maxMs: number; firstAtMs: number }
  >;
}

const ALL_KINDS: readonly Kind[] = [
  "recent",
  "small",
  "long",
  "images",
  "shared",
];
const KINDS = process.env.PERF_KINDS
  ? ALL_KINDS.filter((kind) =>
      process.env.PERF_KINDS?.split(",").includes(kind)
    )
  : ALL_KINDS;
const WAIT_MS = Number(process.env.PERF_THREAD_WAIT_MS ?? 180_000);
const FRESH = process.env.PERF_FRESH !== "0";

let clock = Math.floor(Date.now() / 1000) - 3 * 86_400;
const nextTs = () => {
  clock += 1;
  return `${clock}.000100`;
};

const post = (
  channel: string,
  user: string,
  text: string,
  ts: string,
  threadTs?: string
) =>
  control("/post", {
    channel,
    user,
    text,
    ts,
    ...(threadTs ? { threadTs } : {}),
  });

const replyCountOf = (kind: Kind) => {
  if (kind === "long") {
    return LONG_REPLIES;
  }
  return kind === "images" ? 5 : 6;
};

const seedThread = async (kind: Kind, run: number): Promise<ThreadSpec> => {
  const tag = `bench-${kind}-${run}`;
  const shared = kind === "shared";
  const channel = shared ? SHARED : GENERAL;
  const rootTs = nextTs();
  await post(channel, shared ? PARTNER : SENDER, `${tag} root`, rootTs);
  const replies = replyCountOf(kind);
  const large = mediaFixtures()[1];
  let images = 0;
  for (let index = 1; index <= replies; index += 1) {
    const ts = nextTs();
    const user = shared && index % 2 === 1 ? PARTNER : SENDER;
    if (kind === "images" && index <= 3 && large !== undefined) {
      images += 1;
      await control("/media", {
        channel,
        user,
        name: `${tag}-photo-${index}.jpg`,
        mimeType: large.mimeType,
        path: large.path,
        width: large.width,
        height: large.height,
        thumb: { ...large.thumb, kind: large.kind },
        text: `${tag} reply ${index}`,
        threadTs: rootTs,
        ts,
      });
    } else {
      await post(channel, user, `${tag} reply ${index}`, ts, rootTs);
    }
  }
  return {
    channel,
    channelName: shared ? "acme-partner" : "general",
    images,
    kind,
    replies,
    rootTs,
    tag,
  };
};

const seed = async () => {
  await control("/user", {
    id: PARTNER,
    name: "pat.partner",
    realName: "Pat Partner",
    team: "T0PARTNER",
  });
  const small = mediaFixtures()[0];
  if (small !== undefined) {
    await control("/media", {
      channel: GENERAL,
      user: SENDER,
      name: small.name,
      mimeType: small.mimeType,
      path: small.path,
      width: small.width,
      height: small.height,
      thumb: { ...small.thumb, kind: small.kind },
      ts: nextTs(),
    });
  }
  const threads: ThreadSpec[] = [];
  for (let run = 0; run < RUNS; run += 1) {
    for (const kind of KINDS.filter((each) => each !== "recent")) {
      threads.push(await seedThread(kind, run));
    }
  }
  return threads;
};

const seedRecent = async (runs: number) => {
  const recent: ThreadSpec[] = [];
  for (let index = 0; index < 6; index += 1) {
    const tag = `bench-recent-${index}`;
    const root = await control<{ readonly ts: string }>("/post", {
      channel: GENERAL,
      user: SENDER,
      text: `${tag} root`,
    });
    for (let reply = 1; reply <= 3; reply += 1) {
      await control("/post", {
        channel: GENERAL,
        user: SENDER,
        text: `${tag} reply ${reply}`,
        threadTs: root.ts,
      });
    }
    recent.push({
      channel: GENERAL,
      channelName: "general",
      images: 0,
      kind: "recent",
      replies: 3,
      rootTs: root.ts,
      tag,
    });
  }
  return recent.slice(-runs);
};

const installWatcher = (page: Page) =>
  page.addInitScript((limit: number) => {
    performance.setResourceTimingBufferSize(100_000);
    const target = window as unknown as Record<string, unknown>;
    target.__threadWatch = (tag: string, lastReply: string, images: number) =>
      new Promise((resolve) => {
        const start =
          sessionStorage.getItem("__threadAuto") === null
            ? performance.now()
            : 0;
        const seen: Record<string, number | null> = {
          root: null,
          replies: null,
          images: images === 0 ? 0 : null,
          skeleton: null,
        };
        const markOnce = (key: string, now: number, reached: boolean) => {
          if (seen[key] === null && reached) {
            seen[key] = now;
          }
        };
        const imagesLoaded = (pane: Element) =>
          [...pane.querySelectorAll(`img[alt^="${tag}-photo"]`)].filter(
            (image) =>
              (image as HTMLImageElement).complete &&
              (image as HTMLImageElement).naturalWidth > 0
          ).length >= images;
        const mark = (pane: Element, now: number) => {
          const text = pane.textContent ?? "";
          markOnce(
            "skeleton",
            now,
            pane.querySelector("[aria-busy=true], [data-loading]") !== null
          );
          markOnce("root", now, text.includes(`${tag} root`));
          markOnce("replies", now, text.includes(lastReply));
          markOnce("images", now, seen.images === null && imagesLoaded(pane));
        };
        const settled = () =>
          seen.root !== null && seen.replies !== null && seen.images !== null;
        const tick = () => {
          const pane = document.querySelector("[aria-label=Thread]");
          const now = performance.now() - start;
          if (pane !== null) {
            mark(pane, now);
          }
          if (settled() || now > limit) {
            resolve({ ...seen, origin: performance.timeOrigin + start });
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    const auto = sessionStorage.getItem("__threadAuto");
    if (auto !== null) {
      const [tag, last, images] = JSON.parse(auto) as [string, string, number];
      (
        target.__threadWatch as (
          t: string,
          l: string,
          i: number
        ) => Promise<unknown>
      )(tag, last, images).then((result) => {
        sessionStorage.removeItem("__threadAuto");
        target.__threadAutoResult = result;
      });
    }
  }, WAIT_MS);

const navigateInApp = (page: Page, url: string) =>
  page.evaluate((next) => {
    window.history.pushState(window.history.state, "", next);
    window.dispatchEvent(
      new PopStateEvent("popstate", { state: window.history.state })
    );
  }, url);

const repliesTimings = (page: Page, sinceEpoch: number) =>
  page.evaluate((since) => {
    const origin = performance.timeOrigin;
    const entries = performance.getEntriesByType(
      "resource"
    ) as PerformanceResourceTiming[];
    return {
      replies: entries
        .filter(
          (entry) =>
            entry.name.includes("/replies") &&
            origin + entry.startTime >= since - 50
        )
        .map((entry) => ({
          start: origin + entry.startTime - since,
          duration: entry.duration,
          ttfb: entry.responseStart - entry.startTime,
        })),
      imageBytes: entries
        .filter(
          (entry) =>
            entry.name.includes("/files/") &&
            origin + entry.startTime >= since - 50
        )
        .reduce((sum, entry) => sum + entry.encodedBodySize, 0),
    };
  }, sinceEpoch);

const spansBetween = (from: number, to: number) => {
  if (TRACE_FILE === undefined || !existsSync(TRACE_FILE)) {
    return {};
  }
  const summary: Sample["spans"] = {};
  for (const line of readFileSync(TRACE_FILE, "utf8").split("\n")) {
    if (line === "") {
      continue;
    }
    const span = JSON.parse(line) as {
      name: string;
      startMs: number;
      durationMs: number;
    };
    if (span.startMs < from || span.startMs > to) {
      continue;
    }
    const entry = summary[span.name] ?? {
      count: 0,
      totalMs: 0,
      maxMs: 0,
      firstAtMs: Number.POSITIVE_INFINITY,
    };
    entry.count += 1;
    entry.totalMs += span.durationMs;
    entry.maxMs = Math.max(entry.maxMs, span.durationMs);
    entry.firstAtMs = Math.min(entry.firstAtMs, span.startMs - from);
    summary[span.name] = entry;
  }
  return summary;
};

const threadUrl = (
  workspaceId: string,
  conversation: string,
  thread: ThreadSpec | null
) =>
  `/w/chat?workspace=${workspaceId}&conversation=${conversation}${thread ? `&thread=${thread.rootTs}` : ""}`;

const measure = async (
  page: Page,
  thread: ThreadSpec,
  phase: string,
  run: number,
  act: () => Promise<unknown>,
  reload = false
): Promise<Sample> => {
  const lastReply = `${thread.tag} reply ${thread.replies}`;
  const before = {
    replies: await slackCalls("conversations.replies"),
    filesInfo: await slackCalls("files.info"),
  };
  const args = [thread.tag, lastReply, thread.images] as const;
  let result: Milestones & { origin: number };
  if (reload) {
    await page.evaluate(
      (value) => sessionStorage.setItem("__threadAuto", value),
      JSON.stringify(args)
    );
    await act();
    await page.waitForFunction(
      () => "__threadAutoResult" in window,
      undefined,
      { timeout: WAIT_MS + 10_000 }
    );
    result = (await page.evaluate(
      () =>
        (window as unknown as { __threadAutoResult: unknown })
          .__threadAutoResult
    )) as typeof result;
  } else {
    const watch = page.evaluate(
      ([tag, last, images]) =>
        (
          window as unknown as {
            __threadWatch: (
              t: string,
              l: string,
              i: number
            ) => Promise<unknown>;
          }
        ).__threadWatch(tag, last, images),
      args
    );
    await act();
    result = (await watch) as typeof result;
  }
  if (result.replies === null) {
    const pane = await page
      .locator("[aria-label=Thread]")
      .first()
      .textContent({ timeout: 5000 })
      .catch((error: unknown) => `unreadable: ${String(error).split("\n")[0]}`);
    log(
      `${thread.tag} ${phase}: last reply never shown at ${page.url()}; pane: ${pane?.slice(-300) ?? "missing"}`
    );
  }
  await page.waitForTimeout(1500);
  const timings = await repliesTimings(page, result.origin);
  const end = Math.max(
    result.root ?? 0,
    result.replies ?? 0,
    result.images ?? 0
  );
  const sample: Sample = {
    kind: thread.kind,
    phase,
    run,
    milestones: {
      root: result.root,
      replies: result.replies,
      images: result.images,
      skeleton: result.skeleton,
    },
    repliesRequests: timings.replies,
    imageBytes: timings.imageBytes,
    slack: {
      replies: (await slackCalls("conversations.replies")) - before.replies,
      filesInfo: (await slackCalls("files.info")) - before.filesInfo,
    },
    spans: spansBetween(result.origin - 20, result.origin + end + 200),
  };
  log(
    `${thread.kind} run ${run} ${phase}: root ${result.root?.toFixed(0)} replies ${result.replies?.toFixed(0)} images ${result.images?.toFixed(0)} | GET replies x${timings.replies.length} | slack replies x${sample.slack.replies}`
  );
  return sample;
};

const live = new Set<string>();

const kill = (tag: string) => {
  Bun.spawnSync(["pkill", "-9", "-f", "--", `--${tag}`]);
  live.delete(tag);
};

const closeAbandoned = () => {
  for (const tag of live) {
    kill(tag);
  }
};

const shut = async ({ browser, tag }: { browser: Browser; tag: string }) => {
  const closed = await within(
    browser.close().then(() => true),
    10_000
  );
  if (closed === undefined) {
    log("browser close hung; killing it");
  }
  kill(tag);
};

const launch = async (cookies: Parameters<BrowserContext["addCookies"]>[0]) => {
  const tag = `avazal-perf-${crypto.randomUUID()}`;
  live.add(tag);
  const browser = await chromium.launch({ args: [`--${tag}`] });
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 1000 },
  });
  await context.addCookies(cookies);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text().slice(0, 300));
    }
  });
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 300)));
  page.on("crash", () => errors.push("renderer crashed"));
  await installWatcher(page);
  await throttle(await context.newCDPSession(page));
  return { browser, tag, page, errors };
};

const responsive = async (page: Page) =>
  (await within(
    page.evaluate(() => document.readyState),
    5000
  )) ?? "renderer unresponsive";

const openChannel = async (
  { page, errors }: { page: Page; errors: readonly string[] },
  workspaceId: string,
  thread: ThreadSpec
) => {
  const sidebar = await page.request.get(
    `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
  );
  if (!sidebar.ok()) {
    throw new Error(`sidebar ${sidebar.status()}: ${await sidebar.text()}`);
  }
  const { rows } = (await sidebar.json()) as {
    rows: { conversation: { externalId: string; id: string } }[];
  };
  const conversation =
    rows.find((row) => row.conversation.externalId === thread.channel)
      ?.conversation.id ?? "";
  await page.goto(threadUrl(workspaceId, conversation, null), {
    timeout: STEP_MS,
    waitUntil: "domcontentloaded",
  });
  await page
    .getByRole("textbox", { name: `Message #${thread.channelName}` })
    .waitFor({ timeout: STEP_MS })
    .catch(async (error: unknown) => {
      log(
        `${thread.tag} channel never opened at ${page.url()} (${await responsive(page)}); errors: ${errors.slice(-5).join(" | ") || "none"}`
      );
      await within(
        page.screenshot({ path: join(OUT, `${thread.tag}-missing.png`) }),
        10_000
      );
      throw error;
    });
  return conversation;
};

const runThread = async (
  thread: ThreadSpec,
  run: number,
  workspaceId: string,
  cookies: Parameters<BrowserContext["addCookies"]>[0],
  traceDir: string | null
) => {
  const samples: Sample[] = [];
  log(`${thread.kind} run ${run} launching`);
  const first = await launch(cookies);
  let { browser, page } = first;
  const conversation = await openChannel(first, workspaceId, thread);
  await page.waitForTimeout(2500);
  if (traceDir !== null) {
    await browser.startTracing(page, {
      path: join(traceDir, `${thread.kind}-cold.json`),
      screenshots: true,
    });
  }
  samples.push(
    await measure(page, thread, "1 first open, never loaded", run, () =>
      navigateInApp(page, threadUrl(workspaceId, conversation, thread))
    )
  );
  if (traceDir !== null) {
    await browser.stopTracing();
  }
  await page.waitForTimeout(4000);
  await navigateInApp(page, threadUrl(workspaceId, conversation, null));
  await page.waitForTimeout(800);
  const reopened = await measure(page, thread, "2 reopen, same tab", run, () =>
    navigateInApp(page, threadUrl(workspaceId, conversation, thread))
  );
  const scroll = await scrollThreadToTop(page, `${thread.tag} reply 1`);
  log(
    `${thread.kind} run ${run} scroll to top: ${scroll.topMs.toFixed(0)} ms, max frame ${scroll.maxFrameMs.toFixed(0)} ms, ${scroll.slowFrames} slow frames`
  );
  samples.push({ ...reopened, scroll });
  await shut(first);
  if (!FRESH) {
    return samples;
  }
  log(`${thread.kind} run ${run} relaunching`);
  const fresh = await launch(cookies);
  ({ browser, page } = fresh);
  await openChannel(fresh, workspaceId, thread);
  await page.waitForTimeout(2500);
  samples.push(
    await measure(page, thread, "3 new browser, server warm", run, () =>
      navigateInApp(page, threadUrl(workspaceId, conversation, thread))
    )
  );
  samples.push(
    await measure(
      page,
      thread,
      "4 page reload on thread URL",
      run,
      () => page.reload({ waitUntil: "commit" }),
      true
    )
  );
  await shut(fresh);
  return samples;
};

const median = (values: readonly number[]) => {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) {
    return Number.NaN;
  }
  return sorted.length % 2
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
};

const cell = (values: readonly (number | null)[]) => {
  const present = values.filter((value): value is number => value !== null);
  return present.length === 0
    ? "-"
    : `${median(present).toFixed(0)} (${Math.min(...present).toFixed(0)}-${Math.max(...present).toFixed(0)})`;
};

const summarize = (samples: readonly Sample[]) => {
  const phases = [...new Set(samples.map((sample) => sample.phase))].toSorted();
  const rows = [
    "| thread | phase | root ms | all replies ms | images ms | GET /replies | slack replies calls |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const kind of KINDS) {
    for (const phase of phases) {
      const group = samples.filter(
        (sample) => sample.kind === kind && sample.phase === phase
      );
      if (group.length === 0) {
        continue;
      }
      rows.push(
        `| ${kind} | ${phase} | ${cell(group.map((s) => s.milestones.root))} | ${cell(group.map((s) => s.milestones.replies))} | ${cell(group.map((s) => s.milestones.images))} | ${median(group.map((s) => s.repliesRequests.length))} | ${median(group.map((s) => s.slack.replies))} |`
      );
    }
  }
  const scrolls = samples.flatMap((sample) =>
    sample.scroll === undefined ? [] : [{ kind: sample.kind, ...sample.scroll }]
  );
  rows.push(
    "",
    "| thread | scroll to top ms | max frame ms | slow frames (>34 ms) |",
    "|---|---|---|---|"
  );
  for (const kind of KINDS) {
    const group = scrolls.filter((scroll) => scroll.kind === kind);
    if (group.length > 0) {
      rows.push(
        `| ${kind} | ${cell(group.map((s) => s.topMs))} | ${cell(group.map((s) => s.maxFrameMs))} | ${cell(group.map((s) => s.slowFrames))} |`
      );
    }
  }
  return rows.join("\n");
};

const main = async () => {
  requireControl();
  mkdirSync(OUT, { recursive: true });
  await control("/latency", { apiMs: SLACK_API_MS, fileMs: SLACK_FILE_MS });
  const threads = await seed();
  log(`seeded ${threads.length} threads`);
  const browser = await chromium.launch();
  const setup = await browser.newContext({ baseURL: BASE });
  const workspaceId = await signIn(setup, SIGN_IN_IMAGE);
  const { cookies } = await setup.storageState();
  await setup.close();
  await browser.close();
  const recent = KINDS.includes("recent") ? await seedRecent(RUNS) : [];
  log("signed in; waiting for history import to settle");
  await new Promise((resolve) =>
    setTimeout(resolve, Number(process.env.PERF_IMPORT_WAIT_MS ?? 20_000))
  );
  const samples: Sample[] = [];
  const ordered = [
    ...recent.map((spec, run) => ({ spec, run })),
    ...threads.map((spec) => ({
      spec,
      run: Number(spec.tag.split("-").at(-1)),
    })),
  ];
  for (const { spec: thread, run } of ordered) {
    const traceDir = run === 0 ? OUT : null;
    const attempt = () =>
      within(
        runThread(thread, run, workspaceId, cookies, traceDir),
        WAIT_MS * 3 + STEP_MS * 3
      );
    let result = await attempt();
    if (result === undefined) {
      closeAbandoned();
      log(`${thread.kind} run ${run} timed out, retrying`);
      result = await attempt();
    }
    if (result === undefined) {
      log(`${thread.kind} run ${run} timed out`);
      closeAbandoned();
    }
    samples.push(...(result ?? []));
    writeFileSync(join(OUT, "samples.json"), JSON.stringify(samples, null, 2));
  }
  console.log(
    `\nSlack API ${SLACK_API_MS} ms, files ${SLACK_FILE_MS} ms, ${clientConditions}, ${RUNS} runs. Median (min-max) ms from navigation.\n`
  );
  console.log(summarize(samples));
  console.log(`\nraw: ${OUT}/samples.json`);
};

await main();
process.exit(0);
