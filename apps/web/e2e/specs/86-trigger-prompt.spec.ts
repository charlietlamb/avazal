import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { expect, type Page, test } from "@playwright/test";
import { ensureFakeKey } from "../agents";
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
import { clearTriggers, triggerRow } from "../trigger-seed";
import { tickTriggers } from "../trigger-tick";

interface SidebarPage {
  readonly rows: readonly {
    readonly conversation: { readonly externalId: string; readonly id: string };
  }[];
}

interface StoredTrigger {
  readonly agent: { readonly _tag: string; readonly connectionId?: string };
  readonly id: string;
  readonly name: string;
  readonly prompt: string;
  readonly refs?: readonly {
    readonly id: string;
    readonly kind: string;
    readonly label: string;
  }[];
  readonly routes: readonly {
    readonly _tag: string;
    readonly conversationId?: string;
    readonly mode?: string;
  }[];
  readonly sensitivity: string;
  readonly when: {
    readonly fitsPrompt: boolean;
    readonly sources: readonly {
      readonly _tag: string;
      readonly conditions?: readonly {
        readonly fieldId: string;
        readonly op: { readonly _tag: string; readonly values?: string[] };
      }[];
      readonly reads?: readonly string[];
    }[];
  };
}

interface TriggerRun extends Record<string, unknown> {
  readonly deliveries: unknown;
  readonly id: string;
  readonly state: string;
  readonly trigger_cause: string;
}

const CHANNELS = {
  shipped: "C0SHIPPED",
  launches: "C0LAUNCHES",
  support: "C0SUPPORT",
  incidents: "C0INCIDENTS",
  execs: "C0EXECS",
} as const;
type Channel = keyof typeof CHANNELS;

const LABELLER_TRIGGER_CACHE_MS = 31_000;
const SETTLE_MS = 5000;
const SHOTS = join(import.meta.dirname, "../test-results/trigger-composer");
const TRIGGERS_PATH = "/v1/triggers";
const CREATE = /^Create/;
const BUG = "the export button is broken, throws an error";
const CHATTER = "morning all, coffee anyone";
const LEVEL_ROWS = [
  /^Strict\s*Only runs on unmistakable matches$/,
  /^Standard\s*Runs on clear matches$/,
  /^Relaxed\s*Runs on looser matches and posts them as drafts$/,
];

const ids: Record<Channel, string> = {
  shipped: "",
  launches: "",
  support: "",
  incidents: "",
  execs: "",
};
let fakeConnection = "";

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 300_000 });

const composer = (page: Page) =>
  page.locator('[data-design="trigger-composer"]');

const input = (page: Page) =>
  page.getByRole("textbox", { name: "Describe a trigger" });

const agentChip = (page: Page) =>
  composer(page).getByRole("button", { name: "Agent", exact: true });

const sensitivityChip = (page: Page) =>
  composer(page).getByRole("button", { name: "Sensitivity" });

const timeToken = (page: Page) => input(page).locator('[data-token="Time"]');

const token = (page: Page, label: string) =>
  input(page).locator(`[data-kind="channel"][data-label="${label}"]`);

const channelPick = async (page: Page, before: string, channel: Channel) => {
  await input(page).click();
  await input(page).press("ControlOrMeta+End");
  await input(page).pressSequentially(`${before}#${channel.slice(0, 3)}`);
  const option = page
    .getByRole("listbox")
    .getByRole("option")
    .filter({ has: page.getByText(channel, { exact: true }) })
    .first();
  await expect(option).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  return option;
};

const compose = async (
  page: Page,
  parts: readonly (string | { readonly channel: Channel })[]
) => {
  let afterRef = false;
  for (const part of parts) {
    if (typeof part === "string") {
      if (afterRef && !part.startsWith(" ")) {
        await input(page).press("Backspace");
      }
      await input(page).pressSequentially(afterRef ? part.trimStart() : part);
      afterRef = false;
      continue;
    }
    afterRef = true;
    await (await channelPick(page, "", part.channel)).click();
    await expect(token(page, part.channel)).toBeVisible();
  }
};

const create = async (page: Page) => {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      new URL(response.url()).pathname === TRIGGERS_PATH
  );
  await composer(page).getByRole("button", { name: CREATE }).click();
  const response = await saved;
  expect(response.status(), await response.text()).toBe(201);
  await expect(input(page)).toHaveText("");
  return ((await response.json()) as { readonly id: string }).id;
};

const storedTrigger = async (page: Page, id: string) => {
  const response = await page.request.get(TRIGGERS_PATH);
  const all = (await response.json()) as readonly StoredTrigger[];
  const found = all.find((trigger) => trigger.id === id);
  expect(found, `trigger ${id} in GET ${TRIGGERS_PATH}`).toBeDefined();
  return found as StoredTrigger;
};

const conditionsOf = (trigger: StoredTrigger) =>
  trigger.when.sources.find(({ _tag }) => _tag === "Message")?.conditions;

const whereOf = (trigger: StoredTrigger) =>
  conditionsOf(trigger)?.find(({ fieldId }) => fieldId === "where")?.op.values;

const judges = (trigger: StoredTrigger) => trigger.when.fitsPrompt;

const runsOf = (triggerId: string) =>
  stackQuery<TriggerRun>(
    "SELECT id, state, trigger_cause, deliveries FROM agent_runs WHERE trigger_id = $1 ORDER BY created_at",
    [triggerId]
  );

const firesOnce = async (id: string) => {
  await expect
    .poll(async () => (await runsOf(id)).length, { timeout: SYNC_TIMEOUT_MS })
    .toBe(1);
  await new Promise((resolve) => setTimeout(resolve, SETTLE_MS));
  expect(await runsOf(id)).toHaveLength(1);
};

const post = (channel: Channel, text: string) =>
  slackControl("/post", { channel: CHANNELS[channel], text, user: SLACK.bob });

const shot = (page: Page, name: string, theme: string) => {
  mkdirSync(SHOTS, { recursive: true });
  return page.screenshot({
    animations: "disabled",
    path: join(SHOTS, `${name}-${theme}.png`),
  });
};

const fresh = async (page: Page) => {
  await page.goto("/settings/triggers");
  await clearTriggers(page);
  await page.reload();
  await expect(input(page)).toBeVisible();
};

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  for (const [name, id] of Object.entries(CHANNELS)) {
    await slackControl("/conversation", {
      id,
      kind: "public_channel",
      name,
      members: [SLACK.alice, SLACK.bob],
    });
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  const workspaceId = await slackWorkspaceId(page);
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
    for (const [name, externalId] of Object.entries(CHANNELS)) {
      ids[name as Channel] =
        sidebar.rows.find(
          ({ conversation }) => conversation.externalId === externalId
        )?.conversation.id ?? "";
    }
    expect(Object.values(ids)).not.toContain("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await clearTriggers(page);
  await ensureFakeKey(page);
  const connections = await page.request.get("/v1/agents/connections");
  const keys: { id: string; harness: string; mine: boolean }[] =
    await connections.json();
  fakeConnection =
    keys.find(({ harness, mine }) => harness === "fake" && mine)?.id ?? "";
  expect(fakeConnection).not.toBe("");
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("everything new in a picked channel is saved verbatim, fires once and messages me", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "Message me a summary of everything new in ",
    { channel: "shipped" },
  ]);
  await expect(
    composer(page).getByRole("button", { name: CREATE })
  ).toBeEnabled();
  await expect(agentChip(page)).toContainText("Scripted");
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  const words = "Message me a summary of everything new in #shipped";
  expect(saved.prompt).toBe(words);
  expect(saved.refs).toEqual([
    { kind: "channel", id: ids.shipped, label: "shipped", start: 42, end: 50 },
  ]);
  expect(whereOf(saved)).toEqual([ids.shipped]);
  expect(judges(saved)).toBe(false);
  expect(saved.routes).toEqual([{ _tag: "Me" }]);
  await expect(triggerRow(page, words)).toBeVisible();

  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);
  await post("shipped", "Release 4.2 is out, changelog in the doc");
  await firesOnce(id);
});

test("a weekday schedule reads both picked channels and fires on its slot", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "Every weekday at 5 PM, message me what went out in ",
    { channel: "shipped" },
    " and ",
    { channel: "launches" },
  ]);
  await expect(timeToken(page)).toHaveText("Every weekday at 5 PM");
  await expect(
    composer(page).getByRole("button", { name: CREATE })
  ).toBeEnabled();
  await expect(sensitivityChip(page)).toHaveCount(0);
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  expect(saved.prompt).toBe(
    "Every weekday at 5 PM, message me what went out in #shipped and #launches"
  );
  expect(saved.when.sources.map(({ _tag }) => _tag)).toEqual(["Schedule"]);
  expect(saved.when.sources[0]?.reads).toEqual([ids.shipped, ids.launches]);
  expect(saved.refs?.map(({ id: ref }) => ref)).toEqual([
    ids.shipped,
    ids.launches,
  ]);

  await stackQuery(
    "UPDATE triggers SET next_run_at = now() - interval '2 minutes' WHERE id = $1",
    [id]
  );
  await tickTriggers();
  await expect
    .poll(async () => (await runsOf(id)).map((run) => run.trigger_cause), {
      timeout: SYNC_TIMEOUT_MS * 2,
    })
    .toEqual(["schedule"]);
});

test("a rule in the owner's words judges each message and drafts in the thread", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "When a customer in ",
    { channel: "support" },
    " reports a bug, draft a fix and reply in the thread",
  ]);
  await expect(
    composer(page).getByRole("button", { name: CREATE })
  ).toBeEnabled();
  await expect(sensitivityChip(page)).toHaveText("Standard");
  await sensitivityChip(page).click();
  await page.getByRole("slider").press("ArrowLeft");
  await expect(sensitivityChip(page)).toHaveText("Strict");
  await page.keyboard.press("Escape");
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  expect(saved.sensitivity).toBe("strict");
  expect(saved.prompt).toBe(
    "When a customer in #support reports a bug, draft a fix and reply in the thread"
  );
  expect(whereOf(saved)).toEqual([ids.support]);
  expect(judges(saved)).toBe(true);
  expect(saved.routes).toEqual([{ _tag: "Thread", mode: "draft" }]);

  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);
  await post("support", CHATTER);
  await post("support", BUG);
  await firesOnce(id);
});

test("anything posted in one channel is summarised to another", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "When anyone posts in ",
    { channel: "incidents" },
    ", post a two-line summary to ",
    { channel: "execs" },
  ]);
  await expect(
    composer(page).getByRole("button", { name: CREATE })
  ).toBeEnabled();
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  expect(whereOf(saved)).toEqual([ids.incidents]);
  expect(judges(saved)).toBe(false);
  expect(saved.routes).toEqual([
    { _tag: "Channel", conversationId: ids.execs, mode: "post" },
  ]);

  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);
  await post("incidents", "API latency is up on us-east-2");
  await firesOnce(id);
});

test("an ask no route can do shows as a can't-do-yet callout", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "When someone posts in ",
    { channel: "shipped" },
    ", email the CEO",
  ]);
  const gap = composer(page)
    .locator('[data-design="compose-notes"]')
    .getByRole("status")
    .filter({ hasText: "Can’t email the CEO yet." });
  await expect(gap).toBeVisible();
  await gap.getByRole("button", { name: "Got it" }).click();
  await expect(gap).toHaveCount(0);
});

test("a plain prompt naming no channel or time creates", async ({ page }) => {
  await fresh(page);
  await compose(page, ["DM me a short summary of what shipped"]);
  await expect(
    composer(page).getByRole("button", { name: CREATE })
  ).toBeEnabled();
  await expect(sensitivityChip(page)).toBeVisible();
  await create(page);
  await expect(triggerRow(page, "DM me a short summary")).toBeVisible();
});

test("picking a time in the token's picker rewrites the words", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "Every weekday at 5 PM, message me what went out in ",
    { channel: "shipped" },
  ]);
  await timeToken(page).click();
  const picker = page.locator('[data-design="time-picker"]');
  await picker.getByRole("button", { name: "Friday" }).click();
  await expect(timeToken(page)).toHaveText(
    "Mondays, Tuesdays, Wednesdays and Thursdays at 5 PM"
  );
  await page.keyboard.press("Escape");
  const id = await create(page);
  expect((await storedTrigger(page, id)).prompt).toBe(
    "Mondays, Tuesdays, Wednesdays and Thursdays at 5 PM, message me what went out in #shipped"
  );
});

test("a legacy trigger without refs still fires on a bug message", async ({
  page,
}) => {
  await fresh(page);
  const created = await page.request.post(TRIGGERS_PATH, {
    data: {
      name: "Shipped bugs",
      prompt: "Find the cause and open a draft PR.",
      scope: "personal",
      agent: {
        _tag: "Connected",
        connectionId: fakeConnection,
        targetId: "demo",
      },
      routes: [],
      when: {
        sources: [
          {
            _tag: "Message",
            conditions: [
              { fieldId: "where", op: { _tag: "Is", values: [ids.shipped] } },
              { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
            ],
          },
        ],
      },
    },
  });
  expect(created.status(), await created.text()).toBe(201);
  const { id } = (await created.json()) as { readonly id: string };
  expect((await storedTrigger(page, id)).refs ?? []).toEqual([]);

  await page.waitForTimeout(LABELLER_TRIGGER_CACHE_MS);
  await post("shipped", CHATTER);
  await post("shipped", BUG);
  await firesOnce(id);
});

test("updating me in my own DM creates a rule that messages me", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "whenever something comes into ",
    { channel: "shipped" },
    " can u update me in ",
  ]);
  await input(page).pressSequentially("@Alic");
  await page
    .getByRole("listbox")
    .getByRole("option")
    .filter({ hasText: "Alice" })
    .first()
    .click();
  const me = input(page).locator('[data-kind="person"]');
  await expect(me).toBeVisible();
  await input(page).pressSequentially("dm");
  const button = composer(page).getByRole("button", { name: CREATE });
  await expect(button).toBeEnabled({ timeout: SYNC_TIMEOUT_MS });
  for (const theme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await shot(page, "self-mention", theme);
    await sensitivityChip(page).click();
    await expect(
      page.locator('[data-design="sensitivity-levels"] li')
    ).toHaveText(LEVEL_ROWS);
    await shot(page, "sensitivity-popover", theme);
    await page.keyboard.press("Escape");
  }
  const label = (await me.getAttribute("data-label")) ?? "";
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  expect(saved.prompt).toBe(
    `whenever something comes into #shipped can u update me in @${label} dm`
  );
  expect(saved.routes).toEqual([{ _tag: "Me" }]);
  expect(whereOf(saved)).toEqual([ids.shipped]);
  expect(
    conditionsOf(saved)?.filter(({ fieldId }) => fieldId === "from")
  ).toEqual([]);
});

for (const theme of ["light", "dark"] as const) {
  test(`composer states, list row and editor · ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme });
    await fresh(page);
    await shot(page, "empty", theme);

    const option = await channelPick(
      page,
      "Message me a summary of everything new in ",
      "shipped"
    );
    await shot(page, "menu", theme);
    await option.click();
    await expect(
      composer(page).getByRole("button", { name: CREATE })
    ).toBeEnabled();
    await shot(page, "filled", theme);
    await sensitivityChip(page).click();
    await expect(
      page.locator('[data-design="sensitivity-popover"]')
    ).toBeVisible();
    await shot(page, "sensitivity", theme);
    await page.keyboard.press("Escape");
    await create(page);
    const row = triggerRow(page, "Message me a summary");
    await expect(row).toBeVisible();
    await shot(page, "list-row", theme);

    await compose(page, ["Every weekday at 5 PM, message me what went out"]);
    await timeToken(page).click();
    await expect(page.locator('[data-design="time-picker"]')).toBeVisible();
    await shot(page, "time-picker", theme);
    await page.keyboard.press("Escape");
    await input(page).press("ControlOrMeta+a");
    await input(page).press("Backspace");

    await compose(page, ["DM me a short summary of what shipped"]);
    await expect(
      composer(page).getByRole("button", { name: CREATE })
    ).toBeEnabled();
    await expect(sensitivityChip(page)).toBeVisible();
    await shot(page, "plain-prompt", theme);
    await input(page).press("ControlOrMeta+a");
    await input(page).press("Backspace");

    await compose(page, [
      "When someone posts in ",
      { channel: "shipped" },
      ", email the CEO",
    ]);
    await expect(
      composer(page).getByText("Can’t email the CEO yet.")
    ).toBeVisible();
    await shot(page, "cant-do-yet", theme);

    const summary = "Message me a summary of everything new in #shipped";
    await row.getByRole("button", { name: `Open ${summary}` }).click();
    await page.getByRole("button", { name: `${summary} actions` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(input(page)).toContainText("Message me a summary");
    await shot(page, "edit", theme);
  });
}
