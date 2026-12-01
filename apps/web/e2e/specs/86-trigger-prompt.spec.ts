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
  readonly when: {
    readonly _tag: string;
    readonly conditions?: readonly {
      readonly fieldId: string;
      readonly op: { readonly _tag: string; readonly values?: string[] };
    }[];
    readonly reads?: readonly string[];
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
  eng: "C0ENG",
  support: "C0SUPPORT",
  incidents: "C0INCIDENTS",
  leadership: "C0LEADERSHIP",
} as const;
type Channel = keyof typeof CHANNELS;

const LABELLER_TRIGGER_CACHE_MS = 31_000;
const SETTLE_MS = 5000;
const SHOTS = join(import.meta.dirname, "../test-results/trigger-composer");
const TRIGGERS_PATH = "/v1/triggers";
const NEW_URL = /\/settings\/triggers\/new\?draft=/;
const CREATE = /^Create/;
const DRAFTS_IN_THREAD = /^Drafts in the thread/;
const DELIVERED_TO_ME = /"route":"Me"[^}]*"ok":true/;
const BUG = "the export button is broken, throws an error";
const CHATTER = "morning all, coffee anyone";

const ids: Record<Channel, string> = {
  shipped: "",
  eng: "",
  support: "",
  incidents: "",
  leadership: "",
};
let fakeConnection = "";

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 300_000 });

const composer = (page: Page) =>
  page.locator('[data-design="trigger-composer"]');

const input = (page: Page) =>
  page.getByRole("textbox", { name: "Describe a trigger" });

const chip = (page: Page, name: "When" | "Agent" | "Send to") =>
  composer(page).getByRole("button", { name, exact: true });

const token = (page: Page, label: string) =>
  input(page).locator(`[data-kind="channel"][data-label="${label}"]`);

const channelPick = async (page: Page, before: string, channel: Channel) => {
  await input(page).click();
  await input(page).pressSequentially(`${before}#${channel.slice(0, 3)}`);
  const option = page
    .getByRole("listbox")
    .getByRole("option")
    .filter({ hasText: channel })
    .first();
  await expect(option).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  return option;
};

const compose = async (
  page: Page,
  parts: readonly (string | { readonly channel: Channel })[]
) => {
  for (const part of parts) {
    if (typeof part === "string") {
      await input(page).pressSequentially(part);
      continue;
    }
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

const whereOf = (trigger: StoredTrigger) =>
  trigger.when.conditions?.find(({ fieldId }) => fieldId === "where")?.op
    .values;

const judges = (trigger: StoredTrigger) =>
  trigger.when.conditions?.some(({ fieldId }) => fieldId === "prompt") ?? false;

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
  return page.screenshot({ path: join(SHOTS, `${name}-${theme}.png`) });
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
  await expect(chip(page, "When")).toHaveText("New messages in #shipped");
  await expect(chip(page, "Send to")).toHaveText("Messages you");
  await expect(chip(page, "Agent")).toContainText("Scripted");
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
  await expect
    .poll(async () => JSON.stringify((await runsOf(id))[0]?.deliveries), {
      timeout: SYNC_TIMEOUT_MS * 2,
    })
    .toMatch(DELIVERED_TO_ME);
});

test("a weekday schedule reads both picked channels and fires on its slot", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "Every weekday at 5 PM, message me what went out in ",
    { channel: "shipped" },
    " and ",
    { channel: "eng" },
  ]);
  await expect(chip(page, "When")).toContainText("Weekdays");
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  expect(saved.prompt).toBe(
    "Every weekday at 5 PM, message me what went out in #shipped and #eng"
  );
  expect(saved.when._tag).toBe("Schedule");
  expect(saved.when.reads).toEqual([ids.shipped, ids.eng]);
  expect(saved.refs?.map(({ id: ref }) => ref)).toEqual([ids.shipped, ids.eng]);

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
  await expect(chip(page, "When")).toHaveText(
    "Matching messages in #support · Standard"
  );
  const id = await create(page);

  const saved = await storedTrigger(page, id);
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
    { channel: "leadership" },
  ]);
  await expect(chip(page, "When")).toHaveText("New messages in #incidents");
  const id = await create(page);

  const saved = await storedTrigger(page, id);
  expect(whereOf(saved)).toEqual([ids.incidents]);
  expect(judges(saved)).toBe(false);
  expect(saved.routes).toEqual([
    { _tag: "Channel", conversationId: ids.leadership, mode: "post" },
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

test("a pinned Send to chip wins over the words and unpins back", async ({
  page,
}) => {
  await fresh(page);
  await compose(page, [
    "Message me a summary of everything new in ",
    { channel: "shipped" },
  ]);
  await expect(chip(page, "Send to")).toHaveText("Messages you");
  await chip(page, "Send to").click();
  const popover = page.locator('[data-design="send-popover"]');
  await popover.getByText("+ route").click();
  await page.getByRole("menuitem", { name: DRAFTS_IN_THREAD }).click();
  await expect(chip(page, "Send to")).toHaveAttribute("data-pinned", "");
  await expect(chip(page, "Send to")).toContainText("Messages you");
  await page.keyboard.press("Escape");
  const id = await create(page);
  const saved = await storedTrigger(page, id);
  expect(saved.prompt).toBe(
    "Message me a summary of everything new in #shipped"
  );
  expect(saved.routes.map(({ _tag }) => _tag)).toContain("Thread");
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
        _tag: "Message",
        conditions: [
          { fieldId: "where", op: { _tag: "Is", values: [ids.shipped] } },
          { fieldId: "type", op: { _tag: "Is", values: ["bug"] } },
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
    await expect(chip(page, "When")).toHaveText("New messages in #shipped");
    await shot(page, "filled", theme);
    await chip(page, "When").click();
    await shot(page, "when-popover", theme);
    await page.keyboard.press("Escape");
    await create(page);
    await expect(triggerRow(page, "Message me a summary")).toBeVisible();
    await shot(page, "list-row", theme);

    await compose(page, [
      "When someone posts in ",
      { channel: "shipped" },
      ", email the CEO",
    ]);
    await expect(
      composer(page).getByText("Can’t email the CEO yet.")
    ).toBeVisible();
    await shot(page, "cant-do-yet", theme);

    await composer(page)
      .getByRole("button", { name: "Open the detailed editor" })
      .click();
    await expect(page).toHaveURL(NEW_URL);
    await expect(page.locator('[data-design="trigger-editor"]')).toBeVisible();
    await shot(page, "editor", theme);
  });
}
