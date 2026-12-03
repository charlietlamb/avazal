import { chromium, type Page } from "@playwright/test";
import {
  GENERAL,
  median,
  openGeneral,
  readSpans,
  type Span,
  shownAt,
  stageTable,
} from "./chat-bench";
import {
  BASE,
  clientConditions,
  control,
  log,
  signInSlack,
  throttle,
} from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 12);
const GAP_MS = Number(process.env.PERF_GAP_MS ?? 1500);
const SLACK_API_MS = Number(process.env.PERF_SLACK_API_MS ?? 150);
const SHOT_DIR = process.env.PERF_SHOT_DIR;
const RUN = Date.now().toString(36);

interface Sample {
  readonly settledMs: number;
  readonly shownMs: number;
  readonly spans: readonly Span[];
}

const pendingOpacity = (page: Page) =>
  page.evaluate(() => {
    const pending = document.querySelector("[data-outbox]");
    if (pending === null) {
      return null;
    }
    return Math.min(
      ...[pending, ...pending.querySelectorAll("*")].map((node) =>
        Number(getComputedStyle(node).opacity)
      )
    );
  });

const capturePending = async (page: Page, sentAt: number) => {
  for (const atMs of [400, 1800]) {
    await page.waitForTimeout(Math.max(0, sentAt + atMs - Date.now()));
    await page.screenshot({ path: `${SHOT_DIR}/pending-${atMs}ms.png` });
    log(`pending at ${atMs} ms: opacity ${await pendingOpacity(page)}`);
  }
};

const measure = async (page: Page, index: number): Promise<Sample> => {
  const text = `outgoing-${RUN}-${index}`;
  const box = page.locator("[data-composer]").getByRole("textbox").first();
  await box.click();
  await box.fill(text);
  const shown = shownAt(page, text);
  const settled = shownAt(page, text, true);
  const sentAt = Date.now();
  await box.press("Enter");
  if (SHOT_DIR !== undefined && index === 0) {
    await capturePending(page, sentAt);
  }
  const shownMs = (await shown) - sentAt;
  const settledMs = (await settled) - sentAt;
  await page.waitForTimeout(GAP_MS);
  log(`outgoing ${index}: shown ${shownMs} ms, settled ${settledMs} ms`);
  return {
    shownMs,
    settledMs,
    spans: readSpans(sentAt, sentAt + settledMs + 200),
  };
};

const summary = (label: string, values: readonly number[]) =>
  `${label}: median ${median(values)} ms, min ${Math.min(...values)} ms, max ${Math.max(...values)} ms`;

const main = async () => {
  await control("/latency", { apiMs: SLACK_API_MS, fileMs: 80 });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const workspaceId = await signInSlack(page);
  await control("/post", { channel: GENERAL, user: "U0BOB", text: "seed" });
  await openGeneral(page, workspaceId);
  await shownAt(page, "seed");
  await page.waitForTimeout(3000);
  await throttle(await context.newCDPSession(page));
  await measure(page, -1);
  const samples: Sample[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    samples.push(await measure(page, index));
  }
  console.log(
    `\nEnter → own message in open channel (${clientConditions}, Slack API ${SLACK_API_MS} ms, ${RUNS} runs)`
  );
  console.log(
    summary(
      "shown",
      samples.map((sample) => sample.shownMs)
    )
  );
  console.log(
    `${summary(
      "settled",
      samples.map((sample) => sample.settledMs)
    )}\n`
  );
  console.log(stageTable(samples.map((sample) => sample.spans)));
  await browser.close();
};

await main();
