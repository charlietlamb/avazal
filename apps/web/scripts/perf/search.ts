import { chromium, type Page } from "@playwright/test";
import { median } from "./chat-bench";
import {
  BASE,
  clientConditions,
  control,
  STEP_MS,
  signInSlack,
  throttle,
} from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 5);
const LOCAL_ANSWER = process.env.PERF_LOCAL_ANSWER !== "0";
const SLACK_MS = Number(process.env.PERF_SLACK_API_MS ?? 250);
const HISTORY = Number(process.env.PERF_HISTORY ?? 200);
const DEPTH = Number(process.env.PERF_DEPTH ?? 150);
const GENERAL = "C0GENERAL";
const UNOPENED = "C0BULK7";
const SEARCH_ROW = '[aria-label="Search results"] [data-list-row]';
const WORDS = [
  "roadmap",
  "invoice",
  "standup",
  "deploy",
  "retro",
  "onboarding",
  "pricing",
  "migration",
];

interface Case {
  readonly name: string;
  readonly query: (run: number) => string;
  readonly shows: (run: number) => string;
}

const relic = (run: number) => `relic${run}`;

const CASES: readonly Case[] = [
  {
    name: "loaded message",
    query: (run) => `note ${HISTORY - 1 - run}`,
    shows: (run) => `note ${HISTORY - 1 - run} about`,
  },
  {
    name: "mixed history",
    query: (run) => `${WORDS[run % WORDS.length]} week ${run % 13}`,
    shows: (run) => `week ${run % 13}`,
  },
  {
    name: "unopened channel",
    query: relic,
    shows: relic,
  },
];

interface Sample {
  readonly local: number | null;
  readonly paint: number;
  readonly response: number | null;
}

interface HistoryPage {
  readonly hasOlder: boolean;
  readonly messages: readonly { readonly id: string }[];
}

const seed = async () => {
  await control("/channels", { count: 32 });
  for (let index = 0; index < HISTORY; index += 1) {
    await control("/post", {
      channel: GENERAL,
      user: index % 2 === 0 ? "U0ALICE" : "U0BOB",
      text: `note ${index} about the ${WORDS[index % WORDS.length]} for week ${index % 13}`,
    });
  }
  for (let index = 0; index < RUNS + DEPTH; index += 1) {
    await control("/post", {
      channel: UNOPENED,
      user: "U0BOB",
      text: index < RUNS ? `${relic(index)} ledger` : `filler ${index}`,
    });
  }
};

const storedHistory = async (page: Page, conversationId: string) => {
  const path = `/v1/chat/conversations/${conversationId}/messages`;
  let text = "";
  let before: string | undefined;
  for (;;) {
    const response = await page.request.get(
      before === undefined ? path : `${path}?before=${before}&limit=100`
    );
    const history = (await response.json()) as HistoryPage;
    text += JSON.stringify(history.messages);
    if (!history.hasOlder || history.messages[0] === undefined) {
      return text;
    }
    before = history.messages[0].id;
  }
};

const imported = async (page: Page, workspaceId: string) => {
  const deadline = Date.now() + STEP_MS * 3;
  while (Date.now() < deadline) {
    const ids = await conversationIds(page, workspaceId);
    const unopened = ids.get(UNOPENED);
    if (
      ids.has(GENERAL) &&
      unopened !== undefined &&
      (await storedHistory(page, unopened)).includes(`${relic(0)} ledger`)
    ) {
      return ids;
    }
    await page.waitForTimeout(2000);
  }
  throw new Error("buried history never imported");
};

const firstPaint = (page: Page, text: string) =>
  page.evaluate(
    ({ row, wanted }) =>
      new Promise<{ paint: number; pressed: number }>((resolve, reject) => {
        setTimeout(() => reject(new Error(`never painted ${wanted}`)), 30_000);
        let pressed = 0;
        document.querySelector('input[aria-label="Search"]')?.addEventListener(
          "keydown",
          (event) => {
            if ((event as KeyboardEvent).key === "Enter") {
              pressed = event.timeStamp;
            }
          },
          { capture: true }
        );
        const shown = () =>
          [...document.querySelectorAll(row)].some(
            (each) =>
              each.closest("[data-skeleton]") === null &&
              (each.textContent ?? "").includes(wanted)
          );
        const tick = () => {
          if (pressed > 0 && shown()) {
            requestAnimationFrame(() =>
              resolve({ paint: performance.now() - pressed, pressed })
            );
            return;
          }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    { row: SEARCH_ROW, wanted: text }
  );

const answeredAt = (page: Page, since: number) =>
  page.evaluate(
    (from) =>
      Object.fromEntries(
        performance
          .getEntriesByType("resource")
          .filter(
            (entry) =>
              entry.startTime >= from &&
              new URL(entry.name).pathname === "/v1/chat/search"
          )
          .map((entry) => [
            new URL(entry.name).searchParams.get("provider") ?? "full",
            (entry as PerformanceResourceTiming).responseEnd - from,
          ])
      ) as Partial<Record<string, number>>,
    since
  );

const conversationIds = async (page: Page, workspaceId: string) => {
  const { rows } = (await (
    await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    )
  ).json()) as {
    rows: { conversation: { externalId: string; id: string } }[];
  };
  return new Map(
    rows.map(({ conversation }) => [conversation.externalId, conversation.id])
  );
};

const ms = (value: number | null) => value?.toFixed(0) ?? "-";

const searchOnce = async (
  page: Page,
  url: string,
  test: Case,
  run: number
): Promise<Sample> => {
  await page.addInitScript(() =>
    performance.setResourceTimingBufferSize(10_000)
  );
  await page.goto(url, { timeout: STEP_MS });
  await page
    .getByRole("textbox", { name: "Message #general" })
    .waitFor({ timeout: STEP_MS });
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const box = page.getByRole("textbox", { name: "Search" });
  await box.waitFor({ timeout: STEP_MS });
  const painted = firstPaint(page, test.shows(run));
  await box.fill(test.query(run));
  await page.keyboard.press("Enter");
  const { paint, pressed } = await painted;
  await page.waitForTimeout(1000);
  const answers = await answeredAt(page, pressed);
  const sample = {
    paint,
    local: answers.never ?? null,
    response: answers.full ?? null,
  };
  console.log(
    `[search] ${test.name} #${run} "${test.query(run)}": paint ${ms(paint)} ms, local answer ${ms(sample.local)} ms, full response ${ms(sample.response)} ms`
  );
  return sample;
};

const summary = (name: string, samples: readonly Sample[]) => {
  const paints = samples.map((sample) => sample.paint);
  const answered = (key: "local" | "response") => {
    const values = samples.flatMap((sample) =>
      sample[key] === null ? [] : [sample[key]]
    );
    return values.length === 0 ? "-" : median(values).toFixed(0);
  };
  return `| ${name} | ${samples.length} | ${median(paints).toFixed(0)} | ${Math.max(...paints).toFixed(0)} | ${answered("local")} | ${answered("response")} |`;
};

const main = async () => {
  if (process.env.PERF_SEED !== "0") {
    await seed();
  }
  const browser = await chromium.launch();
  const setup = await (await browser.newContext({ baseURL: BASE })).newPage();
  const workspaceId = await signInSlack(setup);
  const ids = await imported(setup, workspaceId);
  const cookies = await setup.context().cookies();
  const url = `/w/chat?workspace=${workspaceId}&conversation=${ids.get(GENERAL)}`;
  await control("/latency", { apiMs: SLACK_MS, fileMs: 0 });
  const rows: string[] = [];
  const caseFilter = process.env.PERF_CASES;
  const selected =
    caseFilter === undefined ? null : new Set(caseFilter.split(","));
  for (const test of CASES) {
    if (selected !== null && !selected.has(test.name)) {
      continue;
    }
    const samples: Sample[] = [];
    for (let run = 0; run < RUNS; run += 1) {
      const context = await browser.newContext({
        baseURL: BASE,
        viewport: { width: 1440, height: 1000 },
      });
      await context.addCookies(cookies);
      const page = await context.newPage();
      await throttle(await context.newCDPSession(page));
      if (!LOCAL_ANSWER) {
        await page.route(
          (target) => target.searchParams.get("provider") === "never",
          (route) => route.abort()
        );
      }
      samples.push(await searchOnce(page, url, test, run));
      await context.close();
    }
    rows.push(summary(test.name, samples));
  }
  console.log(
    `\nSlack ${SLACK_MS} ms, ${clientConditions}, local answer ${LOCAL_ANSWER ? "on" : "blocked"}. Cold search, Enter → first matching result painted\n\n| query | runs | median ms | max ms | local answer median ms | full response median ms |\n|---|---|---|---|---|---|\n${rows.join("\n")}`
  );
  await browser.close();
};

await main();
process.exit(0);
