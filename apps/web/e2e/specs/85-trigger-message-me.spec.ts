import { writeFileSync } from "node:fs";
import { RUN_HEADER } from "@avazal/schema/public/agent-authentication";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey, mintKey } from "../agents";
import { CHAT_STATE, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { stackQuery } from "../support";
import { clearTriggers, pickWhen } from "../trigger-seed";

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

interface SlackRequest {
  readonly method: string;
  readonly params: Readonly<Record<string, unknown>>;
}

interface HistoryRow {
  readonly text: string;
  readonly ts: string;
  readonly user: string;
}

interface RunRow extends Record<string, unknown> {
  readonly deliveries: readonly { readonly route: string }[] | null;
  readonly id: string;
  readonly state: string;
}

const SHIPPED = "C0SHIPPED";
const HOOK_BOT = "U0SHIPBOT";
const OPEN_MENU = '[role="menu"]:not([data-closed])';
const LABELLER_TRIGGER_CACHE_MS = 31_000;
const SETTLED = ["review", "done"];
const STARTED = /needs_input|review|done/;
const MESSAGE_ME = /^Message me/;
const WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday"];
const PROMPT =
  "Summarise what shipped in one line. Anything I should follow up on?";

const SHIPS = [
  {
    text: "Billing v2 is live for every workspace 🎉",
    summary: "Billing v2 shipped to every workspace.",
  },
  {
    text: "Shipped the new onboarding checklist, rolling out to 100%",
    summary: "The onboarding checklist is at 100% rollout.",
  },
  {
    text: "Deployed avazal-web to Production: main@4f2c1a9",
    summary: "Vercel deployed avazal-web main@4f2c1a9 to production.",
    bot: true,
  },
] as const;
const REPLY = {
  text: "Follow-up: the mobile release notes are out too",
  summary: "Mobile release notes went out.",
};
const DIGEST =
  "Today in #shipped: billing v2, the onboarding checklist at 100%, a web deploy and mobile release notes.";

let workspaceId = "";
let shippedId = "";
let connectionId = "";
let releaseTs = "";
let perMessageId = "";

const editor = (page: Page) => page.locator('[data-design="trigger-editor"]');

const settleMenu = (page: Page) =>
  page
    .locator(OPEN_MENU)
    .last()
    .evaluate((element) =>
      Promise.allSettled(
        element.getAnimations().map(({ finished }) => finished)
      )
    );

const post = (text: string, extra: Record<string, unknown> = {}) =>
  slackControl<{ readonly ts: string }>("/post", {
    channel: SHIPPED,
    text,
    user: SLACK.bob,
    ...extra,
  });

const botPost = (text: string) =>
  post(text, {
    user: HOOK_BOT,
    extra: {
      subtype: "bot_message",
      bot_id: "B0VERCEL",
      app_id: "A0VERCEL",
      username: "Vercel",
      bot_profile: {
        id: "B0VERCEL",
        app_id: "A0VERCEL",
        name: "Vercel",
        icons: {},
      },
    },
  });

const runsOf = (triggerId: string) =>
  stackQuery<RunRow>(
    "SELECT id, state, deliveries FROM agent_runs WHERE trigger_id = $1 ORDER BY created_at",
    [triggerId]
  );

const dmPosts = async () => {
  const requests = await slackControl<readonly SlackRequest[]>("/requests");
  return requests.filter(
    ({ method, params }) =>
      method === "chat.postMessage" && String(params.channel).startsWith("D")
  );
};

const reportDms = async () =>
  (await dmPosts()).filter(({ params }) =>
    String(params.text).includes(" finished · ")
  );

const carrying = async (summary: string) =>
  (await reportDms()).filter(({ params }) =>
    JSON.stringify(params.blocks).includes(summary)
  );

const dmChannel = async () => String((await dmPosts())[0]?.params.channel);

const dmHistory = async () =>
  slackControl<readonly HistoryRow[]>(`/history?channel=${await dmChannel()}`);

const createTrigger = async (page: Page, body: Record<string, unknown>) => {
  const created = await page.request.post("/v1/triggers", {
    data: {
      scope: "personal",
      agent: { _tag: "Connected", connectionId, targetId: "demo" },
      prompt: PROMPT,
      routes: [{ _tag: "Me" }],
      ...body,
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  return ((await created.json()) as { readonly id: string }).id;
};

const finishRun = async (page: Page, runId: string, summary: string) => {
  await expect
    .poll(
      async () =>
        (
          await stackQuery<RunRow>(
            "SELECT state FROM agent_runs WHERE id = $1",
            [runId]
          )
        )[0]?.state,
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe("needs_input");
  const secret = await mintKey(page, ["tasks:read"]);
  const reported = await page.request.post("/workspace/v1/runs.update", {
    headers: { "x-api-key": secret, [RUN_HEADER]: runId },
    data: { summary, status: "done", outcomes: [] },
  });
  expect(reported.status(), await reported.text()).toBe(200);
  const answered = await page.request.post(`/v1/agents/runs/${runId}/answers`, {
    data: { questionId: "q0", answer: "No" },
  });
  expect(answered.status()).toBeLessThan(300);
};

const finishAll = async (
  page: Page,
  triggerId: string,
  summaries: readonly string[]
) => {
  await expect
    .poll(async () => (await runsOf(triggerId)).length, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe(summaries.length);
  const runs = await runsOf(triggerId);
  for (const [index, run] of runs.entries()) {
    await finishRun(page, run.id, summaries[index] ?? "");
  }
  await expect
    .poll(
      async () =>
        (await runsOf(triggerId)).filter(
          ({ deliveries, state }) =>
            SETTLED.includes(state) &&
            (deliveries ?? []).some(({ route }) => route === "Me")
        ).length,
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe(summaries.length);
};

const shots = async (page: Page, dir: string, name: string) => {
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
  }
};

test.use({ storageState: CHAT_STATE, video: "on" });
test.describe.configure({ mode: "serial", timeout: 300_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/conversation", {
    id: SHIPPED,
    kind: "public_channel",
    name: "shipped",
    members: [SLACK.alice, SLACK.bob, HOOK_BOT],
  });
  releaseTs = (await post("Release train for this week is rolling")).ts;
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  await linkSlack(page, "slack-connect");
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.status()).toBeLessThan(300);
  await expect(async () => {
    const response = await page.request.get(
      `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
    );
    const sidebar: SidebarPage = await response.json();
    shippedId =
      sidebar.rows.find(
        ({ conversation }) => conversation.externalId === SHIPPED
      )?.conversation.id ?? "";
    expect(shippedId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await clearTriggers(page);
  await ensureFakeKey(page);
  const keys = (await (
    await page.request.get("/v1/agents/connections")
  ).json()) as readonly { readonly harness: string; readonly id: string }[];
  connectionId = keys.find(({ harness }) => harness === "fake")?.id ?? "";
  expect(connectionId).not.toBe("");
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("the route menu offers Message me and the pill says who gets it", async ({
  page,
}, info) => {
  await page.goto("/w/settings/triggers/new");
  const form = editor(page);
  await form.getByLabel("Name").fill("Everything in #shipped");
  await form.getByLabel("Prompt").fill(PROMPT);
  await pickWhen(page, ["Slack", "Messages", "Any message"], form);
  await form.getByText("+ route").click();
  await settleMenu(page);
  const item = page
    .locator(OPEN_MENU)
    .getByRole("menuitem", { name: MESSAGE_ME });
  await expect(item).toContainText("Slack DM from Avazal");
  await shots(page, info.outputDir, "route-menu");
  await item.click();
  await page.keyboard.press("Escape");
  await expect(
    form.getByRole("button", { name: "Remove Messages you" })
  ).toBeVisible();
  await shots(page, info.outputDir, "editor-new");
});

test("every message in #shipped, bot posts and replies included, lands as one Avazal DM each", async ({
  page,
}, info) => {
  await page.goto("/w/settings/triggers");
  perMessageId = await createTrigger(page, {
    name: "Everything in #shipped",
    when: {
      sources: [
        {
          _tag: "Message",
          conditions: [
            { fieldId: "where", op: { _tag: "Is", values: [shippedId] } },
          ],
        },
      ],
    },
  });
  await page.goto(`/w/settings/triggers/${perMessageId}?detailed=true`);
  await expect(
    editor(page).getByRole("button", { name: "Remove Messages you" })
  ).toBeVisible();
  await shots(page, info.outputDir, "editor-shipped");
  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);

  for (const ship of SHIPS) {
    await ("bot" in ship ? botPost(ship.text) : post(ship.text));
  }
  await post(REPLY.text, { threadTs: releaseTs });
  await finishAll(page, perMessageId, [
    ...SHIPS.map(({ summary }) => summary),
    REPLY.summary,
  ]);

  await expect
    .poll(async () => (await reportDms()).length, { timeout: SYNC_TIMEOUT_MS })
    .toBe(4);
  const history = await dmHistory();
  for (const { summary } of [...SHIPS, REPLY]) {
    expect(await carrying(summary)).toHaveLength(1);
  }
  writeFileSync(
    `${info.outputDir}/slack-fake-dms.json`,
    JSON.stringify({ posts: await dmPosts(), history }, null, 2)
  );

  await page.waitForTimeout(5000);
  expect(await reportDms()).toHaveLength(4);

  const channel = await dmChannel();
  const [dm] = await stackQuery<{ readonly id: string }>(
    "SELECT id FROM chat_conversations WHERE external_id = $1",
    [channel]
  );
  if (dm !== undefined) {
    await page.goto(`/w/chat?workspace=${workspaceId}&conversation=${dm.id}`);
    const latest = page.getByText(REPLY.summary).last();
    await expect(latest).toBeAttached({ timeout: SYNC_TIMEOUT_MS });
    await latest.scrollIntoViewIfNeeded();
    await shots(page, info.outputDir, "avazal-dm");
  }
  writeFileSync(
    `${info.outputDir}/dm-view.txt`,
    dm === undefined ? `not imported: ${channel}` : `imported: ${dm.id}`
  );

  await page.goto("/w/settings/triggers?view=runs");
  await expect(page.locator('[data-design="run-dm"]')).toHaveCount(4, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(page.locator('[data-design="run-dm"]').first()).toContainText(
    "Sent as a Slack DM"
  );
  await shots(page, info.outputDir, "history");
});

test("Try it runs the #shipped trigger but sends nothing", async ({ page }) => {
  await page.goto("/w/settings/triggers");
  const before = (await reportDms()).length;
  const runs = (await runsOf(perMessageId)).length;
  const tried = await page.request.post(`/v1/triggers/${perMessageId}/run`);
  expect(tried.status(), await tried.text()).toBeLessThan(300);
  await expect
    .poll(async () => (await runsOf(perMessageId)).length, {
      timeout: SYNC_TIMEOUT_MS,
    })
    .toBe(runs + 1);
  const run = (await runsOf(perMessageId)).at(-1);
  await expect
    .poll(
      async () =>
        (
          await stackQuery<RunRow>(
            "SELECT state FROM agent_runs WHERE id = $1",
            [run?.id]
          )
        )[0]?.state,
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toMatch(STARTED);
  const [state] = await stackQuery<RunRow>(
    "SELECT state, routes FROM agent_runs WHERE id = $1",
    [run?.id]
  );
  expect(state?.routes).toEqual([]);
  if (state?.state === "needs_input") {
    await finishRun(page, run?.id ?? "", "A Try-it summary");
  }
  await page.waitForTimeout(5000);
  expect(await reportDms()).toHaveLength(before);
});

test("Every weekday at 5 PM, a #shipped digest arrives as one DM", async ({
  page,
}, info) => {
  test.skip(
    process.env.E2E_LOCAL_SCHEDULES !== "true",
    "needs the trigger ticker: run with E2E_LOCAL_SCHEDULES=true"
  );
  await page.goto("/w/settings/triggers");
  const before = (await reportDms()).length;
  const digestId = await createTrigger(page, {
    name: "Daily #shipped digest",
    when: {
      sources: [
        { _tag: "Schedule", days: WEEKDAYS, at: "17:00", reads: [shippedId] },
      ],
    },
  });
  await page.goto(`/w/settings/triggers/${digestId}?detailed=true`);
  await expect(
    editor(page).getByRole("button", { name: "Remove Messages you" })
  ).toBeVisible();
  await shots(page, info.outputDir, "editor-digest");
  await stackQuery(
    "UPDATE triggers SET next_run_at = now() - interval '1 minute' WHERE id = $1",
    [digestId]
  );
  await finishAll(page, digestId, [DIGEST]);
  await expect
    .poll(async () => (await reportDms()).length, { timeout: SYNC_TIMEOUT_MS })
    .toBe(before + 1);
  expect(await carrying(DIGEST)).toHaveLength(1);
  writeFileSync(
    `${info.outputDir}/slack-fake-digest.json`,
    JSON.stringify((await reportDms()).at(-1), null, 2)
  );
  await page.goto("/w/settings/triggers?view=runs");
  await expect(page.getByText("Daily #shipped digest").first()).toBeVisible();
  await shots(page, info.outputDir, "history-digest");
});
