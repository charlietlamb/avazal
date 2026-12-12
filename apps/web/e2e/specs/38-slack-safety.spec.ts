import type { SidebarPage } from "@avazal/schema/chat/api/read";
import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  prepareChat,
  sidebarLink,
} from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";
import { toasts } from "../support";

const SETTLE_MS = 1500;
const SLASH_TOAST = "Slash commands aren't supported in Avazal yet";
const BROADCAST_TITLE = /^Send @channel/;
const LOCKED_TOOLTIP = "Open in Slack to change this";
const SCHEDULED_SUMMARY = /^1 message scheduled for /;
const THUMBS_UP = /^👍 \d+$/;
const CHANNEL_OPTION = /channel/i;
const EVERYONE_OPTION = /everyone/i;

interface FakeRequest {
  readonly method: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly tokenUserId?: string;
}

const slackRequests = () => slackControl<readonly FakeRequest[]>("/requests");

const slackCallsSince = async (mark: number, method: string) =>
  (await slackRequests()).slice(mark).filter((call) => call.method === method);

const markSlack = async () => (await slackRequests()).length;

const members = (channel: string) =>
  slackControl<readonly string[]>(`/members?channel=${channel}`);

const settle = (page: Page) => page.waitForTimeout(SETTLE_MS);

let workspaceId = "";

let generalId = "";

const openSlackGeneral = async (page: Page) => {
  await page.goto(
    `/w/chat?workspace=${workspaceId}&conversation=${generalId}&tab=all`
  );
  await expect(generalComposer(page)).toBeVisible();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
};

const generalComposer = (page: Page) => composer(page, "Message #general");

const clearComposer = async (page: Page) => {
  const box = generalComposer(page);
  await box.click();
  await box.press("ControlOrMeta+a");
  await box.press("Backspace");
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial" });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await linkSlack(page);
  workspaceId = await slackWorkspaceId(page);
  const imported = await page.request.put(
    `/v1/chat/workspaces/${workspaceId}/import`,
    { data: { mode: "all" } }
  );
  expect(imported.ok()).toBe(true);
  await expect(async () => {
    const response = await page.request.get("/v1/chat/sidebar", {
      params: { workspaceId, scope: "imported" },
    });
    expect(response.ok()).toBe(true);
    const { rows }: SidebarPage = await response.json();
    generalId =
      rows.find(({ conversation }) => conversation.externalId === SLACK.general)
        ?.conversation.id ?? "";
    expect(generalId).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("sending posts once as the member and Slack message events do not repost", async ({
  page,
}) => {
  await openSlackGeneral(page);
  const mark = await markSlack();
  const outgoing = "Sent once from Avazal";
  const box = generalComposer(page);
  await box.fill(outgoing);
  await box.press("Enter");
  await expect(message(page, outgoing)).toBeVisible();

  for (const [user, incoming] of [
    [SLACK.alice, "Sent by me from Slack"],
    [SLACK.bob, "Sent by a teammate from Slack"],
  ] as const) {
    await slackControl("/post", {
      channel: SLACK.general,
      user,
      text: incoming,
    });
    await expect(message(page, incoming)).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
  }

  const posts = await slackCallsSince(mark, "chat.postMessage");
  expect(posts).toHaveLength(1);
  expect(posts[0]).toMatchObject({
    tokenUserId: SLACK.alice,
    params: { channel: SLACK.general, text: outgoing },
  });
  expect(posts[0]?.params).not.toHaveProperty("username");
  expect(posts[0]?.params).not.toHaveProperty("icon_url");
  expect(posts[0]?.params).not.toHaveProperty("metadata");
  const history = await slackControl<
    readonly { readonly ts: string; readonly text: string }[]
  >(`/history?channel=${SLACK.general}`);
  const sent = history.filter(({ text }) => text === outgoing);
  expect(sent).toHaveLength(1);
  const posted = await slackControl(
    `/message?channel=${SLACK.general}&ts=${sent[0]?.ts}`
  );
  expect(posted).toMatchObject({ user: SLACK.alice, text: outgoing });
  expect(posted).not.toHaveProperty("app_id");
  expect(posted).not.toHaveProperty("bot_id");
});

test("e with nothing under the pointer reacts to nothing in Slack", async ({
  page,
}) => {
  await openSlackGeneral(page);
  await expect(message(page, "Morning all! Standup in 10.")).toBeVisible();
  const mark = await markSlack();
  await page.mouse.move(2, 2);
  await page.evaluate(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
  });
  await page.keyboard.press("e");
  await expect(page.getByRole("textbox", { name: "Search emoji" })).toHaveCount(
    0
  );
  await page.keyboard.type("ok");
  await page.keyboard.press("Enter");
  await settle(page);
  expect(await slackCallsSince(mark, "reactions.add")).toHaveLength(0);
  expect(await slackCallsSince(mark, "chat.postMessage")).toHaveLength(0);

  const hovered = message(page, "On my way");
  await hovered.hover();
  await page.keyboard.press("e");
  const search = page.getByRole("textbox", { name: "Search emoji" });
  await expect(search).toBeFocused();
  await search.press("Enter");
  await settle(page);
  expect(await slackCallsSince(mark, "reactions.add")).toHaveLength(0);
  await search.fill("thumbsup");
  await search.press("Enter");
  await expect
    .poll(async () =>
      (await slackCallsSince(mark, "reactions.add")).map(
        (call) => call.params.name
      )
    )
    .toEqual(["+1"]);
});

test("picking an emoji you already reacted with keeps the reaction", async ({
  page,
}) => {
  await openSlackGeneral(page);
  const target = message(page, "On my way");
  const pill = target.getByRole("button", { name: THUMBS_UP });
  await expect(pill).toHaveAttribute("aria-pressed", "true");
  const mark = await markSlack();
  await target.hover();
  await page
    .locator("[data-hover-bar]")
    .getByRole("button", { name: "Add reaction" })
    .click();
  const search = page.getByRole("textbox", { name: "Search emoji" });
  await search.fill("thumbsup");
  await search.press("Enter");
  await settle(page);
  expect(await slackCallsSince(mark, "reactions.remove")).toHaveLength(0);
  await expect(pill).toHaveAttribute("aria-pressed", "true");
});

test("a slash command is refused and keeps the draft, a leading space sends it as text", async ({
  page,
}) => {
  await openSlackGeneral(page);
  const box = generalComposer(page);
  const mark = await markSlack();
  await box.click();
  await page.keyboard.insertText("/remind me test");
  await box.press("Enter");
  await expect(toasts(page).filter({ hasText: SLASH_TOAST })).toBeVisible();
  await expect(box).toContainText("/remind me test");
  await settle(page);
  expect(await slackCallsSince(mark, "chat.postMessage")).toHaveLength(0);
  expect(await slackCallsSince(mark, "chat.command")).toHaveLength(0);

  await clearComposer(page);
  await page.keyboard.insertText(" /shrug");
  await box.press("Enter");
  await expect
    .poll(async () => (await slackCallsSince(mark, "chat.postMessage")).length)
    .toBe(1);
  const [posted] = await slackCallsSince(mark, "chat.postMessage");
  expect(JSON.stringify(posted?.params)).toContain("/shrug");
  await expect(box).not.toContainText("/shrug");
  await settle(page);
});

test("@channel is only offered in full and asks before notifying everyone", async ({
  page,
}) => {
  await openSlackGeneral(page);
  const box = generalComposer(page);
  await clearComposer(page);
  const list = page.getByRole("listbox");
  await box.pressSequentially("@everyone");
  await expect(
    list.getByRole("option").filter({ hasText: EVERYONE_OPTION })
  ).toBeVisible();
  await clearComposer(page);
  await box.pressSequentially("@ch");
  await expect(box).toContainText("@ch");
  const broadcastOption = list
    .getByRole("option")
    .filter({ hasText: CHANNEL_OPTION });
  await settle(page);
  await expect(broadcastOption).toHaveCount(0);
  await box.pressSequentially("annel");
  await expect(broadcastOption).toBeVisible();
  await box.press("Enter");
  await expect(list).toHaveCount(0);
  await box.pressSequentially("hi");
  await expect(box).toContainText("hi");

  const mark = await markSlack();
  await box.press("Enter");
  const confirm = page.getByRole("dialog").filter({ hasText: BROADCAST_TITLE });
  await expect(confirm).toBeVisible();
  await expect(
    confirm.getByText(
      "Muted conversations and notification pauses still apply."
    )
  ).toBeVisible();
  await confirm.screenshot({
    path: test.info().outputPath("broadcast-confirm.png"),
  });
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(confirm).toHaveCount(0);
  await settle(page);
  expect(await slackCallsSince(mark, "chat.postMessage")).toHaveLength(0);
  await expect(box).toContainText("hi");

  await box.press("Enter");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "Send", exact: true }).click();
  await expect
    .poll(async () => (await slackCallsSince(mark, "chat.postMessage")).length)
    .toBe(1);
  await settle(page);
  const posted = await slackCallsSince(mark, "chat.postMessage");
  expect(posted).toHaveLength(1);
  expect(JSON.stringify(posted[0]?.params)).toContain("channel");
});

const browseChannels = async (page: Page) => {
  await page.locator("[data-design=workspace-menu-trigger]").click();
  await page.getByRole("menuitem", { name: "Browse channels" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByPlaceholder("Browse channels")).toBeVisible();
  return dialog;
};

test("clicking or entering an unjoined channel never joins it, Join does", async ({
  page,
}) => {
  await openSlackGeneral(page);
  expect(await members(SLACK.random)).not.toContain(SLACK.alice);
  const mark = await markSlack();
  const dialog = await browseChannels(page);
  const row = dialog
    .locator("[data-design=browse-channel-row]")
    .filter({ hasText: "random" });
  await expect(row).toBeVisible();
  await row.click();
  await page.keyboard.press("Enter");
  await settle(page);
  await expect(dialog).toBeVisible();
  expect(await slackCallsSince(mark, "conversations.join")).toHaveLength(0);
  expect(await members(SLACK.random)).not.toContain(SLACK.alice);

  await row.getByRole("button", { name: "Join" }).click();
  await expect
    .poll(() => members(SLACK.random), { timeout: SYNC_TIMEOUT_MS })
    .toContain(SLACK.alice);
  expect(await slackCallsSince(mark, "conversations.join")).toHaveLength(1);
  await expect(sidebarLink(page, "random")).toBeVisible();
});

test("a message scheduled in Slack with an unknown thread can't be edited or sent from Avazal", async ({
  page,
}) => {
  const token = await slackControl<string>("/token", { user: SLACK.alice });
  const root = await slackControl<{ readonly ts: string }>("/post", {
    channel: SLACK.general,
    user: SLACK.bob,
    text: "Thread for the scheduled reply",
  });
  const scheduled = await fetch(
    `${process.env.SLACK_API_URL}/chat.scheduleMessage`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        channel: SLACK.general,
        text: "Scheduled natively in Slack",
        thread_ts: root.ts,
        post_at: Math.floor(Date.now() / 1000) + 86_400,
      }),
    }
  ).then((response) => response.json());
  expect(scheduled.ok, JSON.stringify(scheduled)).toBe(true);

  await openSlackGeneral(page);
  const summary = page.getByText(SCHEDULED_SUMMARY);
  await expect(summary).toBeVisible({ timeout: SYNC_TIMEOUT_MS });
  const edit = page.getByRole("button", { name: "Edit", exact: true });
  const sendNow = page.getByRole("button", { name: "Send now", exact: true });
  await expect(edit).toBeDisabled();
  await expect(sendNow).toBeDisabled();
  await edit.locator("..").hover();
  await expect(page.getByText(LOCKED_TOOLTIP)).toBeVisible();
  const mark = await markSlack();
  await edit.click({ force: true });
  await sendNow.click({ force: true });
  await settle(page);
  expect(
    await slackCallsSince(mark, "chat.deleteScheduledMessage")
  ).toHaveLength(0);
  expect(await slackCallsSince(mark, "chat.postMessage")).toHaveLength(0);
  expect(await slackControl<readonly unknown[]>("/scheduled")).not.toHaveLength(
    0
  );
});
