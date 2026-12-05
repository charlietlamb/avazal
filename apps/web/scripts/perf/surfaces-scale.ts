import { chromium, type Page } from "@playwright/test";
import { median } from "./chat-bench";
import { BASE, control, STEP_MS, signInSlack } from "./media-session";
import {
  ALICE,
  BOB,
  GENERAL,
  itemFields,
  richText,
  SCHEMA,
  words,
} from "./surfaces-fixture";

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const PAGES = Number(process.env.PERF_CANVAS_PAGES ?? 60);
const ITEMS = Number(process.env.PERF_LIST_ITEMS ?? 5000);
const SLACK_API = process.env.SLACK_API_URL ?? "";
const SHOTS = process.env.PERF_SHOTS;
const GIVE_UP_MS = Number(process.env.PERF_GIVE_UP_MS ?? 30_000);
const CANVAS_TITLE = "Scale handbook";
const LIST_TITLE = "Scale tracker";
const LAST_SECTION = `Section ${PAGES}`;
const TAB = "nav[aria-label='Conversation tabs'] a";
const TABLE_SCROLL = "[data-design=todo-scroll] table";
const TASK_TITLE = /Task \d+/;

const canvasPage = (page: number) =>
  [
    `## Section ${page}`,
    `${words(page, 90)}.`,
    `${words(page + 1, 90)}.`,
    ...Array.from({ length: 5 }, (_, item) => `- ${words(page + item, 9)}`),
    ...Array.from(
      { length: 3 },
      (_, item) => `- [${item === 0 ? "x" : " "}] ${words(page * item, 6)}`
    ),
    "| Owner | Credits | Date |\n| --- | --- | --- |\n| Maya | 400 | 3 Nov |\n| Priya | 1200 | 9 Nov |",
    `> ${words(page + 3, 24)}`,
    `${words(page + 2, 90)}.`,
  ].join("\n\n");

const canvasMarkdown = () =>
  [
    `# ${CANVAS_TITLE}`,
    ...Array.from({ length: PAGES }, (_, index) => canvasPage(index + 1)),
  ].join("\n\n");

const seed = async () => {
  const canvasId = (
    await control<{ readonly id: string }>("/canvas", {
      title: CANVAS_TITLE,
      html: `<h1>${CANVAS_TITLE}</h1>`,
      markdown: canvasMarkdown(),
      user: ALICE,
    })
  ).id;
  const list = await control<{
    readonly id: string;
    readonly itemIds: readonly string[];
  }>("/list", {
    title: LIST_TITLE,
    user: ALICE,
    schema: SCHEMA,
    items: Array.from({ length: ITEMS }, (_, index) => ({
      fields: itemFields(index),
    })),
  });
  for (const [type, fileId, label] of [
    ["canvas", canvasId, ""],
    ["list", list.id, LIST_TITLE],
  ] as const) {
    await control("/tab", { channel: GENERAL, type, fileId, label });
  }
  const token = await control<string>("/token", { user: BOB });
  return { canvasId, list, token };
};

const watchLongTasks = (page: Page) =>
  page.addInitScript(() => {
    const scope = window as unknown as { __long: number };
    scope.__long = 0;
    new PerformanceObserver((entries) => {
      for (const entry of entries.getEntries()) {
        scope.__long += entry.duration;
      }
    }).observe({ type: "longtask", buffered: true });
  });

const longTaskMs = (page: Page) =>
  page.evaluate(() => (window as unknown as { __long: number }).__long);

interface Timed {
  readonly longMs: number;
  readonly ms: number;
}

const untilShown = (
  page: Page,
  selector: string,
  text: string,
  started: number
) =>
  page.evaluate(
    ({ selector, text, started, giveUp }) =>
      new Promise<number>((resolve) => {
        const check = () => {
          const shown = [...document.querySelectorAll(selector)].some(
            (node) =>
              (node.textContent ?? "").includes(text) && node.checkVisibility()
          );
          const elapsed = performance.now() - started;
          if (shown || elapsed > giveUp) {
            resolve(shown ? elapsed : Number.POSITIVE_INFINITY);
            return;
          }
          requestAnimationFrame(check);
        };
        check();
      }),
    { selector, text, started, giveUp: GIVE_UP_MS }
  );

const timed = async (
  page: Page,
  act: () => Promise<unknown>,
  shown: (started: number) => Promise<number>
): Promise<Timed> => {
  const { before, started } = await page.evaluate(() => ({
    before: (window as unknown as { __long: number }).__long,
    started: performance.now(),
  }));
  const [ms] = await Promise.all([shown(started), act()]);
  await page.waitForTimeout(300);
  const result = { ms, longMs: (await longTaskMs(page)) - before };
  console.log("[surfaces] step", JSON.stringify(result));
  if (SHOTS !== undefined) {
    await page.screenshot({ path: `${SHOTS}/missed-${Date.now()}.png` });
  }
  return result;
};

const clickTab = (page: Page, name: string) =>
  page.locator(TAB, { hasText: name }).last().click();

const scrollThrough = (page: Page, selector: string) =>
  page.evaluate(
    (selector) =>
      new Promise<{ frames: number; p95: number; worst: number }>((resolve) => {
        const node = document.querySelector<HTMLElement>(selector);
        if (node === null) {
          resolve({ frames: 0, p95: Number.NaN, worst: Number.NaN });
          return;
        }
        const gaps: number[] = [];
        let last = performance.now();
        const step = () => {
          const now = performance.now();
          gaps.push(now - last);
          last = now;
          node.scrollTop += 600;
          const bottom =
            node.scrollTop + node.clientHeight >= node.scrollHeight - 2;
          if (bottom || gaps.length > 2000) {
            const sorted = [...gaps].sort((a, b) => a - b);
            resolve({
              frames: gaps.length,
              p95: sorted[Math.floor(sorted.length * 0.95)] ?? 0,
              worst: sorted.at(-1) ?? 0,
            });
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    selector
  );

const liveUpdate = (
  listId: string,
  itemId: string,
  token: string,
  text: string
) =>
  fetch(`${SLACK_API}/slackLists.items.update`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      list_id: listId,
      cells: [{ row_id: itemId, column_id: "Col0", rich_text: richText(text) }],
    }),
  });

const setLayout = (page: Page, listId: string, layout: string) =>
  page.evaluate(
    ({ listId, layout }) =>
      localStorage.setItem(
        "avazal:todo-layouts:v1",
        JSON.stringify({ [listId]: layout })
      ),
    { listId, layout }
  );

const run = async (
  page: Page,
  url: string,
  seeded: Awaited<ReturnType<typeof seed>>,
  index: number
) => {
  const { list, token } = seeded;
  await page.goto(url);
  await setLayout(page, list.id, "table");
  await page.reload();
  await page
    .locator(TAB, { hasText: LIST_TITLE })
    .waitFor({ timeout: STEP_MS });
  await page.waitForTimeout(1500);
  const canvasOpen = await timed(
    page,
    () => clickTab(page, CANVAS_TITLE),
    (started) =>
      untilShown(
        page,
        "[data-document-layout=canvas] [contenteditable]",
        LAST_SECTION,
        started
      )
  );
  const canvasScroll = await scrollThrough(page, "[data-canvas-scroll]");
  const tableOpen = await timed(
    page,
    () => clickTab(page, LIST_TITLE),
    (started) => untilShown(page, "[data-design=todo-row]", "Task 1", started)
  );
  const tableScroll = await scrollThrough(page, TABLE_SCROLL);
  await page.locator(TABLE_SCROLL).evaluate((node) => {
    node.scrollTop = 0;
  });
  const text = `Live edit ${index} ${Date.now()}`;
  if (process.env.PERF_TRACE !== undefined) {
    const started = Date.now();
    page.on("request", (request) =>
      console.log(
        `[trace] +${Date.now() - started} start ${request.method()} ${request.url()}`
      )
    );
    page.on("requestfinished", (request) =>
      console.log(`[trace] +${Date.now() - started} done ${request.url()}`)
    );
  }
  const tableLive = await timed(
    page,
    () => liveUpdate(list.id, list.itemIds[1] ?? "", token, text),
    (started) => untilShown(page, "[data-design=todo-row]", text, started)
  );
  await page.getByRole("button", { name: "Display" }).click();
  const boardOpen = await timed(
    page,
    () => page.getByRole("button", { name: "Board", exact: true }).click(),
    (started) => untilShown(page, "[data-design=board-card]", "Task 2", started)
  );
  await page.keyboard.press("Escape");
  const boardScroll = await scrollThrough(page, "[data-design=todo-scroll]");
  const lanes = page.locator("[data-design=board-lane]");
  const from = lanes
    .filter({ has: page.locator("[data-design=board-card]") })
    .first();
  const fromLabel = (await from.getAttribute("aria-label")) ?? "";
  const target = page
    .locator(`[data-design=board-lane]:not([aria-label="${fromLabel}"])`)
    .first();
  const card = from.locator("[data-design=board-card]").first();
  const moved = ((await card.textContent()) ?? "").match(TASK_TITLE)?.[0] ?? "";
  const before = await longTaskMs(page);
  const dragStarted = Date.now();
  await card.dragTo(target.locator("header"));
  await target
    .locator("[data-design=board-card]", {
      hasText: new RegExp(`${moved}(?!\\d)`),
    })
    .first()
    .waitFor({ timeout: STEP_MS });
  const drag = {
    ms: Date.now() - dragStarted,
    longMs: (await longTaskMs(page)) - before,
  };
  return {
    canvasOpen,
    canvasScroll,
    tableOpen,
    tableScroll,
    tableLive,
    boardOpen,
    boardScroll,
    drag,
  };
};

const summarize = (samples: readonly Awaited<ReturnType<typeof run>>[]) => {
  const first = samples[0];
  if (first === undefined) {
    return {};
  }
  return Object.fromEntries(
    Object.keys(first).map((key) => {
      const values = samples.map(
        (sample) =>
          sample[key as keyof typeof first] as unknown as Record<string, number>
      );
      return [
        key,
        Object.fromEntries(
          Object.keys(values[0] ?? {}).map((metric) => [
            metric,
            Math.round(
              median(values.map((value) => value[metric] ?? Number.NaN))
            ),
          ])
        ),
      ];
    })
  );
};

const main = async () => {
  const seeded = await seed();
  const browser = await chromium.launch({
    args: ["--disable-gpu", "--disable-webgl", "--disable-3d-apis"],
  });
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: 1440, height: 1000 },
  });
  const page = await context.newPage();
  await watchLongTasks(page);
  const workspaceId = await signInSlack(page);
  const conversations = await page.evaluate(async (id) => {
    const response = await fetch(
      `/v1/chat/sidebar?workspaceId=${id}&scope=imported`
    );
    if (!response.ok) {
      throw new Error(`Chat sidebar lookup failed: ${response.status}`);
    }
    return (await response.json()) as {
      readonly rows: readonly {
        readonly conversation: {
          readonly externalId: string;
          readonly id: string;
        };
      }[];
    };
  }, workspaceId);
  const general = conversations.rows.find(
    (row) => row.conversation.externalId === GENERAL
  )?.conversation.id;
  const url = `/w/chat?workspace=${workspaceId}&conversation=${general}`;
  const samples: Awaited<ReturnType<typeof run>>[] = [];
  for (let index = 0; index < RUNS; index += 1) {
    samples.push(await run(page, url, seeded, index));
    console.log(`[surfaces] run ${index + 1}`, JSON.stringify(samples.at(-1)));
  }
  console.log(
    `[surfaces] ${PAGES}-page canvas, ${ITEMS}-item list, median of ${RUNS}:`,
    JSON.stringify(summarize(samples), null, 2)
  );
  await browser.close();
};

await main();
