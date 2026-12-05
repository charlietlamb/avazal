import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { textSection } from "@avazal/schema/chat/messages/rich-text";
import { chromium, type Page, type Request } from "@playwright/test";
import { median, percentile } from "./chat-bench";
import {
  BASE,
  control,
  requireControl,
  STEP_MS,
  signInSlack,
} from "./media-session";

const RUNS = Number(process.env.PERF_RUNS ?? 3);
const SLACK_MS = Number(process.env.PERF_SLACK_API_MS ?? 250);
const CHANNELS = Number(process.env.PERF_CHANNELS ?? 32);
const HISTORY = Number(process.env.PERF_HISTORY ?? 150);
const ITEMS = Number(process.env.PERF_ITEMS ?? 60);
const HISTORY_CHANNELS = Math.max(RUNS, 3);
const QUIET_MS = 1500;
const CONNECT_QUIET_MS = 20_000;
const CONNECT_LIMIT_MS = 20 * 60_000;
const ALICE = "U0ALICE";
const BOB = "U0BOB";
const GENERAL = "C0GENERAL";
const ID = /[A-Za-z0-9]*\d[A-Za-z0-9_.:-]{5,}/gu;

interface Hit {
  readonly app: number;
  readonly key: string;
  readonly ms: number;
  readonly slackCalls: number;
}

interface Sample {
  readonly hits: readonly Hit[];
  readonly slack: readonly string[];
  readonly totalMs: number;
}

interface Action {
  readonly name: string;
  readonly run: (page: Page, index: number) => Promise<unknown>;
}

const TAB_SWITCHER = /^Conversation tab:/u;
const SERVER_TIMING = /app;dur=([\d.]+).*desc="(\d+) calls"/u;

const fetchesApi = (request: Request) =>
  ["fetch", "xhr"].includes(request.resourceType()) &&
  new URL(request.url()).pathname.startsWith("/v1/");

const keyOf = (request: Request) =>
  `${request.method()} ${new URL(request.url()).pathname.replace(ID, ":id")}`;

const record = (page: Page) => {
  const pending = new Set<Request>();
  const hits: Hit[] = [];
  let lastChange = Date.now();
  const settle = (request: Request) => {
    pending.delete(request);
    lastChange = Date.now();
  };
  page.on("request", (request) => {
    if (fetchesApi(request)) {
      pending.add(request);
      lastChange = Date.now();
    }
  });
  page.on("requestfailed", settle);
  page.on("requestfinished", async (request) => {
    if (!fetchesApi(request)) {
      return;
    }
    const timing = await request
      .response()
      .then((response) => response?.headerValue("server-timing"));
    const [, app = "0", calls = "0"] = SERVER_TIMING.exec(timing ?? "") ?? [];
    hits.push({
      key: keyOf(request),
      ms: request.timing().responseEnd,
      app: Number(app),
      slackCalls: Number(calls),
    });
    settle(request);
  });
  const idle = async () => {
    while (pending.size > 0 || Date.now() - lastChange < QUIET_MS) {
      await page.waitForTimeout(100);
    }
    return lastChange;
  };
  return { hits, idle };
};

const slackSince = async (from: number, to: number) => {
  const response = await fetch(`${requireControl()}/requests`);
  if (!response.ok) {
    throw new Error(`Slack request log failed: ${response.status}`);
  }
  const calls = (await response.json()) as readonly {
    at: number;
    method: string;
  }[];
  return calls
    .filter((call) => call.at >= from && call.at <= to)
    .map((call) => call.method);
};

const slackQuiet = async () => {
  const deadline = Date.now() + CONNECT_LIMIT_MS;
  let seen = -1;
  let changedAt = Date.now();
  while (Date.now() < deadline) {
    const calls = (await slackSince(0, Number.POSITIVE_INFINITY)).length;
    if (calls === seen) {
      return changedAt;
    }
    seen = calls;
    changedAt = Date.now();
    await new Promise((resolve) => setTimeout(resolve, CONNECT_QUIET_MS));
  }
  return Date.now();
};

const seed = async () => {
  await control("/channels", { count: CHANNELS });
  const bulk = Array.from(
    { length: HISTORY_CHANNELS },
    (_, index) => `C0BULK${index + 1}`
  );
  for (const channel of [GENERAL, ...bulk]) {
    for (let index = 0; index < HISTORY; index += 1) {
      await control("/post", {
        channel,
        user: index % 2 === 0 ? ALICE : BOB,
        text: `history ${channel} ${index}`,
      });
    }
  }
  for (let thread = 0; thread < RUNS; thread += 1) {
    const root = await control<{ ts: string }>("/post", {
      channel: GENERAL,
      user: BOB,
      text: `bench thread ${thread}`,
    });
    for (let reply = 0; reply < 30; reply += 1) {
      await control("/post", {
        channel: GENERAL,
        user: reply % 2 === 0 ? ALICE : BOB,
        text: `bench thread ${thread} reply ${reply}`,
        threadTs: root.ts,
      });
    }
  }
  const list = await control<{ id: string }>("/list", {
    title: "Todo",
    user: BOB,
    schema: [
      { id: "Col0", name: "Todo", type: "text", is_primary_column: true },
      { id: "Col1", name: "Done", type: "todo_completed" },
      { id: "Col2", name: "Assignee", type: "todo_assignee" },
    ],
    items: Array.from({ length: ITEMS }, (_, index) => ({
      fields: {
        Col0: { text: `Bench item ${index}` },
        Col1: { checkbox: false },
        Col2: { user: [ALICE] },
      },
      comments: Array.from({ length: 20 }, (_, comment) => ({
        user: BOB,
        text: `Item ${index} comment ${comment}`,
      })),
    })),
  });
  await control("/tab", {
    channel: GENERAL,
    type: "list",
    fileId: list.id,
    label: "Todo",
  });
  return list;
};

const sidebar = (page: Page, name: string) =>
  page.locator("[data-design=chat-sidebar]").getByRole("link", {
    name: new RegExp(`^${name}(\\s|$)`, "u"),
  });

const lastMessageId = (page: Page) =>
  page
    .locator("main [data-message]")
    .last()
    .getAttribute("data-message")
    .then((id) => id ?? "");

const api = (page: Page, method: string, path: string, body?: unknown) =>
  page.evaluate(
    ({ method, path, body }) =>
      fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }).then((response) => response.status),
    { method, path, body }
  );

const catchUp = async (page: Page, conversationIds: readonly string[]) => {
  for (const conversationId of conversationIds) {
    const { messages } = (await (
      await page.request.get(
        `/v1/chat/conversations/${conversationId}/messages`
      )
    ).json()) as { messages: { id: string; sentAt: string }[] };
    const newest = messages.toSorted((a, b) =>
      b.sentAt.localeCompare(a.sentAt)
    )[0];
    if (newest !== undefined) {
      await api(page, "POST", "/v1/realtime/read", {
        conversationId,
        messageId: newest.id,
      });
    }
  }
};

const conversationOf = (page: Page) =>
  new URL(page.url()).searchParams.get("conversation") ?? "";

const itemPane = (page: Page) =>
  page.getByRole("complementary", { name: "Item details" });

const todoRow = (page: Page, index: number) =>
  page.locator('[data-design="todo-row"]').filter({
    has: page.getByText(`Bench item ${index + 10}`, { exact: true }),
  });

const openItem = async (page: Page, index: number) => {
  await todoRow(page, index)
    .locator('[data-design="todo-title"] button[data-cell]')
    .first()
    .click();
  await itemPane(page)
    .getByText(`Item ${index + 10} comment 19`, { exact: true })
    .waitFor({ timeout: STEP_MS });
};

const actions: readonly Action[] = [
  {
    name: "switch channel (first visit)",
    run: async (page, index) => {
      const channel = `team-${index + HISTORY_CHANNELS + 1}`;
      await sidebar(page, channel).click();
      await page
        .getByRole("textbox", { name: `Message #${channel}` })
        .waitFor();
    },
  },
  {
    name: "switch channel (long history)",
    run: async (page, index) => {
      await sidebar(page, `team-${index + 1}`).click();
      await page
        .getByText(`history C0BULK${index + 1} ${HISTORY - 1}`)
        .waitFor({ timeout: STEP_MS });
    },
  },
  {
    name: "open thread",
    run: async (page, index) => {
      await sidebar(page, "general").click();
      await page
        .getByRole("article")
        .filter({ hasText: `bench thread ${index}` })
        .first()
        .locator('a[href*="thread="]')
        .first()
        .click();
      await page
        .getByText(`bench thread ${index} reply 29`)
        .waitFor({ timeout: STEP_MS });
    },
  },
  {
    name: "send message",
    run: async (page, index) => {
      const box = page.getByRole("textbox", { name: "Message #general" });
      await box.click();
      await box.fill(`bench send ${index}`);
      await page.keyboard.press("Enter");
      await page.getByText(`bench send ${index}`).waitFor({ timeout: STEP_MS });
    },
  },
  {
    name: "edit message",
    run: async (page, index) => {
      const id = await lastMessageId(page);
      await api(
        page,
        "PATCH",
        `/v1/chat/conversations/${conversationOf(page)}/messages/${encodeURIComponent(id)}`,
        { content: textSection(`bench edited ${index}`) }
      );
      await page
        .getByText(`bench edited ${index}`)
        .waitFor({ timeout: STEP_MS });
    },
  },
  {
    name: "react",
    run: async (page, index) => {
      const id = await lastMessageId(page);
      const emoji = ["tada", "eyes", "rocket", "fire", "100"][index % 5];
      await api(
        page,
        "PUT",
        `/v1/chat/conversations/${conversationOf(page)}/messages/${encodeURIComponent(id)}/reactions/${emoji}`
      );
    },
  },
  {
    name: "open todo list",
    run: async (page) => {
      await sidebar(page, "general").click();
      const switcher = page.getByRole("button", {
        name: TAB_SWITCHER,
      });
      if (await switcher.isVisible()) {
        await switcher.click();
        await page.getByRole("menuitemcheckbox", { name: "Todo" }).click();
      } else {
        await page
          .locator("nav[aria-label='Conversation tabs'] a")
          .filter({ hasText: "Todo" })
          .click();
      }
      await page
        .locator('[data-design="todo-row"]')
        .first()
        .waitFor({ timeout: STEP_MS });
    },
  },
  {
    name: "open todo item + comments",
    run: openItem,
  },
  {
    name: "update todo item",
    run: async (page, index) => {
      const pane = itemPane(page);
      const done = pane
        .locator('[data-design="todo-pane-title"]')
        .getByRole("button", { name: "Mark done" });
      await done.click();
      await pane
        .getByText("Completed", { exact: true })
        .waitFor({ timeout: STEP_MS });
      await todoRow(page, index).waitFor({
        state: "detached",
        timeout: STEP_MS,
      });
    },
  },
  {
    name: "search",
    run: async (page, index) => {
      await page
        .locator("[data-design=chat-sidebar]")
        .getByRole("button", { name: "Search" })
        .click();
      const box = page.getByRole("textbox", { name: "Search" });
      await box.fill(`history C0BULK1 ${index + 40}`);
      await page.keyboard.press("Enter");
      await page
        .locator("[data-list-row]")
        .first()
        .waitFor({ timeout: STEP_MS });
      await page.keyboard.press("Escape");
    },
  },
];

const readThrough = async (page: Page, conversationId: string) => {
  const { messages } = (await (
    await page.request.get(`/v1/chat/conversations/${conversationId}/messages`)
  ).json()) as { messages: readonly { id: string }[] };
  const newest = messages
    .map((message) => message.id)
    .sort((a, b) => Number(b) - Number(a))[0];
  const response = await page.request.post("/v1/realtime/read", {
    data: { conversationId, messageId: newest },
  });
  if (!response.ok()) {
    throw new Error(`[actions] could not mark ${conversationId} read`);
  }
};

const measure = async (
  page: Page,
  recorder: ReturnType<typeof record>,
  action: Action,
  index: number
): Promise<Sample> => {
  await recorder.idle();
  recorder.hits.length = 0;
  const start = Date.now();
  await action.run(page, index);
  const end = await recorder.idle();
  return {
    hits: [...recorder.hits],
    slack: await slackSince(start, end),
    totalMs: end - start - QUIET_MS,
  };
};

const count = (keys: readonly string[]) =>
  [
    ...keys.reduce(
      (map, key) => map.set(key, (map.get(key) ?? 0) + 1),
      new Map<string, number>()
    ),
  ]
    .sort((a, b) => b[1] - a[1])
    .map(([key, n]) => `${key}×${n}`)
    .join(", ");

const ROUTE_ROWS = 20;

const routeRows = (samples: readonly Sample[]) =>
  [
    ...Map.groupBy(
      samples.flatMap((sample) => sample.hits),
      (hit) => hit.key
    ),
  ]
    .map(([key, hits]) => {
      const server = hits.map((hit) => hit.app);
      const client = hits.map((hit) => hit.ms);
      return {
        key,
        n: hits.length,
        server: [percentile(server, 50), percentile(server, 95)],
        client: [percentile(client, 50), percentile(client, 95)],
        slack: Math.max(...hits.map((hit) => hit.slackCalls)),
      };
    })
    .sort((a, b) => (b.server[1] ?? 0) - (a.server[1] ?? 0))
    .slice(0, ROUTE_ROWS);

const pair = (values: readonly (number | undefined)[]) =>
  values.map((value) => (value ?? Number.NaN).toFixed(0)).join(" / ");

const report = (name: string, samples: readonly Sample[]) => {
  const requests = median(samples.map((sample) => sample.hits.length));
  const slack = median(samples.map((sample) => sample.slack.length));
  const serverMs = median(
    samples.map((sample) => sample.hits.reduce((sum, hit) => sum + hit.app, 0))
  );
  const slowestHits = samples.flatMap((sample) =>
    sample.hits.toSorted((a, b) => b.app - a.app).slice(0, 1)
  );
  const slowests = samples.map((sample) =>
    Math.max(0, ...sample.hits.map((hit) => hit.app))
  );
  const last = samples.at(-1);
  return {
    name,
    requests,
    slack,
    serverMs,
    slowest: median(slowests),
    slowestP95: percentile(slowests, 95),
    slowestRoutes: count(slowestHits.map((hit) => hit.key)),
    runs: samples.length,
    detail:
      last === undefined
        ? ""
        : count(
            last.hits.map((hit) =>
              hit.slackCalls > 0
                ? `${hit.key} [slack ${hit.slackCalls}]`
                : hit.key
            )
          ),
    slackDetail: last === undefined ? "" : count(last.slack),
  };
};

const SEEDED = `${tmpdir()}/perf-actions-list.json`;

const seeded = async (): Promise<{ id: string }> => {
  const members = await fetch(`${requireControl()}/members?channel=C0BULK1`);
  if (!members.ok) {
    throw new Error(`Slack member check failed: ${members.status}`);
  }
  if ((await members.json()) !== null && existsSync(SEEDED)) {
    return JSON.parse(readFileSync(SEEDED, "utf8")) as { id: string };
  }
  const list = await seed();
  writeFileSync(SEEDED, JSON.stringify(list));
  return list;
};

const main = async () => {
  await seeded();
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ baseURL: BASE })).newPage();
  page.on("crash", () => console.log("[actions] page crashed"));
  page.on("close", () => console.log("[actions] page closed"));
  page.on("pageerror", (error) =>
    console.log(`[actions] page error ${error.message}`)
  );
  const connectStart = Date.now();
  const workspaceId = await signInSlack(page);
  const connectEnd = await slackQuiet();
  const connect = await slackSince(connectStart, connectEnd);
  console.log(
    `\nconnect: ${connect.length} Slack calls, settled in ${((connectEnd - connectStart) / 1000).toFixed(0)} s\n  slack: ${count(connect)}`
  );
  const sidebarRows = (await (
    await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    )
  ).json()) as {
    rows: {
      conversation: { externalId: string; id: string };
      unread: number;
    }[];
  };
  await catchUp(
    page,
    sidebarRows.rows
      .filter((row) => row.unread > 0)
      .map((row) => row.conversation.id)
  );
  const general = sidebarRows.rows.find(
    (row) => row.conversation.externalId === GENERAL
  )?.conversation.id;
  await readThrough(page, general ?? "");
  await page.goto(`/w/chat?workspace=${workspaceId}&conversation=${general}`);
  await page.waitForTimeout(20_000);
  await control("/latency", { apiMs: SLACK_MS, fileMs: 0 });
  const recorder = record(page);
  const rows: ReturnType<typeof report>[] = [];
  const only = new RegExp(process.env.PERF_ONLY ?? "", "u");
  const plan = actions.filter((action) => only.test(action.name));
  const samples = new Map<string, Sample[]>(plan.map((a) => [a.name, []]));
  let failures = 0;
  for (let index = 0; index < RUNS; index += 1) {
    for (const action of plan) {
      const sample = await measure(page, recorder, action, index).catch(
        async (error: unknown) => {
          failures += 1;
          console.log(
            `[actions] ${action.name} #${index} failed: ${String(error).split("\n")[0]}`
          );
          await page
            .screenshot({
              path: `${tmpdir()}/perf-actions-${action.name.replace(/\W+/gu, "-")}-${index}.png`,
            })
            .catch(() => undefined);
          return;
        }
      );
      if (sample !== undefined) {
        samples.get(action.name)?.push(sample);
      }
    }
  }
  for (const [name, taken] of samples) {
    rows.push(report(name, taken));
  }
  console.log(`\nSlack latency ${SLACK_MS} ms, ${RUNS} runs, medians\n`);
  console.log(
    "| action | runs | API requests | Slack calls | server ms (sum) | slowest request ms | slowest p95 ms | slowest route |"
  );
  console.log("|---|---|---|---|---|---|---|---|");
  for (const row of rows) {
    console.log(
      `| ${row.name} | ${row.runs} | ${row.requests} | ${row.slack} | ${row.serverMs.toFixed(0)} | ${row.slowest.toFixed(0)} | ${row.slowestP95.toFixed(0)} | ${row.slowestRoutes} |`
    );
  }
  console.log(
    "\n| route | n | server p50 / p95 ms | client p50 / p95 ms | Slack calls (max) |"
  );
  console.log("|---|---|---|---|---|");
  for (const route of routeRows([...samples.values()].flat())) {
    console.log(
      `| ${route.key} | ${route.n} | ${pair(route.server)} | ${pair(route.client)} | ${route.slack} |`
    );
  }
  for (const row of rows) {
    console.log(
      `\n${row.name}\n  api: ${row.detail}\n  slack: ${row.slackDetail}`
    );
  }
  if (process.env.PERF_OUT) {
    writeFileSync(
      process.env.PERF_OUT,
      JSON.stringify(Object.fromEntries(samples), null, 2)
    );
  }
  await browser.close();
  if (failures > 0) {
    console.log(`\n[actions] ${failures} step runs failed`);
    process.exitCode = 1;
  }
};

await main();
