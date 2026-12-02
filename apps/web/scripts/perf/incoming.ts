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
const SENDER = "U0BOB";
const RUN = Date.now().toString(36);

interface Sample {
  readonly paintMs: number;
  readonly spans: readonly Span[];
}

const measure = async (page: Page, index: number): Promise<Sample> => {
  const text = `incoming-${RUN}-${index}`;
  const painted = shownAt(page, text);
  const postedAt = Date.now();
  await control("/post", { channel: GENERAL, user: SENDER, text });
  const paintMs = (await painted) - postedAt;
  await page.waitForTimeout(GAP_MS);
  log(`incoming ${index}: painted ${paintMs} ms`);
  return { paintMs, spans: readSpans(postedAt, postedAt + paintMs + 200) };
};

const main = async () => {
  await control("/latency", { apiMs: SLACK_API_MS, fileMs: 80 });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  const workspaceId = await signInSlack(page);
  await control("/post", { channel: GENERAL, user: SENDER, text: "seed" });
  await openGeneral(page, workspaceId);
  await shownAt(page, "seed");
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
    `median ${median(paints)} ms, min ${Math.min(...paints)} ms, max ${Math.max(...paints)} ms\n`
  );
  console.log(stageTable(samples.map((sample) => sample.spans)));
  await browser.close();
};

await main();
