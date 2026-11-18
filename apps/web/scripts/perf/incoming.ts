import { existsSync, readFileSync } from "node:fs";
import { chromium, type Page } from "@playwright/test";
import {
  BASE,
  clientConditions,
  control,
  log,
  STEP_MS,
  throttle,
} from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 12);
const GAP_MS = Number(process.env.PERF_GAP_MS ?? 1500);
const TRACE_FILE = process.env.PERF_TRACE_FILE;
const SLACK_API_MS = Number(process.env.PERF_SLACK_API_MS ?? 150);
const SENDER = "U0BOB";
const GENERAL = "C0GENERAL";
const RUN = Date.now().toString(36);

interface Span {
  readonly durationMs: number;
  readonly name: string;
  readonly startMs: number;
}

interface Sample {
  readonly paintMs: number;
  readonly requests: readonly string[];
  readonly spans: readonly Span[];
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

const readSpans = (from: number, to: number): readonly Span[] =>
  TRACE_FILE === undefined || !existsSync(TRACE_FILE)
    ? []
    : readFileSync(TRACE_FILE, "utf8")
        .split("\n")
        .filter((line) => line !== "")
        .map((line) => JSON.parse(line) as Span)
        .filter((span) => span.startMs >= from && span.startMs <= to)
        .map((span) => ({ ...span, startMs: span.startMs - from }));

const signIn = async (page: Page) => {
  await page.goto("/", { timeout: STEP_MS });
  await page.evaluate(() => fetch("/api/dev/sign-in", { method: "POST" }));
  await page.goto("/", { timeout: STEP_MS });
  const { url } = await page.evaluate(async () => {
    const response = await fetch("/api/auth/oauth2/link", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "slack", callbackURL: "/chat" }),
    });
    return (await response.json()) as { readonly url: string };
  });
  const consent = await fetch(url, { redirect: "manual" });
  await page.goto(consent.headers.get("location") ?? "");
  let workspaceId = "";
  const deadline = Date.now() + STEP_MS;
  while (workspaceId === "" && Date.now() < deadline) {
    await page.waitForTimeout(500);
    workspaceId =
      (await page.evaluate(async () => {
        const rows = (await (
          await fetch("/v1/chat/workspaces")
        ).json()) as readonly { workspace: { id: string; provider: string } }[];
        return rows.find((row) => row.workspace.provider === "slack")?.workspace
          .id;
      })) ?? "";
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
  return workspaceId;
};

const watchFor = (page: Page, text: string) =>
  page.evaluate(
    (wanted) =>
      new Promise<number>((resolve) => {
        const found = () =>
          [
            ...document.querySelectorAll("[data-message-id], li, article, p"),
          ].some((node) => node.textContent?.includes(wanted));
        const done = () =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(Date.now()))
          );
        if (found()) {
          done();
          return;
        }
        const observer = new MutationObserver(() => {
          if (found()) {
            observer.disconnect();
            done();
          }
        });
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          characterData: true,
        });
      }),
    text
  );

const requestsSince = (page: Page, since: number) =>
  page.evaluate(
    (from) =>
      performance
        .getEntriesByType("resource")
        .filter(
          (entry) =>
            performance.timeOrigin + entry.startTime >= from &&
            entry.name.includes("/v1/")
        )
        .map(
          (entry) =>
            `${new URL(entry.name).pathname} +${Math.round(performance.timeOrigin + entry.startTime - from)}ms ${Math.round(entry.duration)}ms`
        ),
    since
  );

const measure = async (page: Page, index: number): Promise<Sample> => {
  const text = `incoming-${RUN}-${index}`;
  const painted = watchFor(page, text);
  const postedAt = Date.now();
  await control("/post", { channel: GENERAL, user: SENDER, text });
  const paintMs = (await painted) - postedAt;
  await page.waitForTimeout(GAP_MS);
  const sample = {
    paintMs,
    requests: await requestsSince(page, postedAt),
    spans: readSpans(postedAt, postedAt + paintMs + 200),
  };
  log(`incoming ${index}: painted ${paintMs} ms`);
  return sample;
};

const stageTable = (samples: readonly Sample[]) => {
  const names = new Map<string, { starts: number[]; durations: number[] }>();
  for (const sample of samples) {
    for (const span of sample.spans) {
      const entry = names.get(span.name) ?? { starts: [], durations: [] };
      entry.starts.push(span.startMs);
      entry.durations.push(span.durationMs);
      names.set(span.name, entry);
    }
  }
  return [...names]
    .map(([name, { starts, durations }]) => ({
      name,
      count: starts.length / samples.length,
      startMs: median(starts),
      durationMs: median(durations),
    }))
    .sort((a, b) => a.startMs - b.startMs)
    .map(
      (row) =>
        `| ${row.name} | ${row.count.toFixed(1)} | +${row.startMs.toFixed(0)} | ${row.durationMs.toFixed(1)} |`
    );
};

const main = async () => {
  await control("/latency", { apiMs: SLACK_API_MS, fileMs: 80 });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const workspaceId = await signIn(page);
  await control("/post", { channel: GENERAL, user: SENDER, text: "seed" });
  await page.goto(`/chat?workspace=${workspaceId}`);
  await page
    .locator("[data-design=chat-sidebar]")
    .getByText("general", { exact: true })
    .click({ timeout: STEP_MS });
  await watchFor(page, "seed");
  await page.waitForTimeout(3000);
  await throttle(await context.newCDPSession(page));
  await measure(page, -1);
  const samples: Sample[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    samples.push(await measure(page, index));
  }
  const paints = samples.map((sample) => sample.paintMs);
  console.log(
    `\nSlack post → painted in open channel (${clientConditions}, Slack API ${SLACK_API_MS} ms, ${RUNS} runs)`
  );
  console.log(
    `median ${median(paints)} ms, min ${Math.min(...paints)} ms, max ${Math.max(...paints)} ms`
  );
  console.log("\n| span | per message | start (median) | ms (median) |");
  console.log("|---|---|---|---|");
  console.log(stageTable(samples).join("\n"));
  console.log("\nbrowser requests, last run:");
  console.log(samples.at(-1)?.requests.join("\n"));
  await browser.close();
};

await main();
