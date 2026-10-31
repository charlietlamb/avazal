import { existsSync } from "node:fs";
import { type Browser, expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  message,
  prepareChat,
  sidebarLink,
} from "../chat";
import { toasts } from "../support";

const SLACK_CONTROL = process.env.E2E_SLACK_CONTROL_URL;
const SLACK = {
  alice: "U0ALICE",
  bob: "U0BOB",
  general: "C0GENERAL",
  random: "C0RANDOM",
} as const;
const SETTLE_MS = 1500;
const SYNC_TIMEOUT_MS = 60_000;
const SLASH_TOAST = "Slash commands aren't supported in Avazal yet";
const BROADCAST_TITLE = /^Send @channel to/;
const LOCKED_TOOLTIP = "Open in Slack to change this";
const SCHEDULED_SUMMARY = /scheduled/;
const THUMBS_UP = /^👍 \d+$/;
const BROADCAST_OPTION = /channel/i;

interface FakeRequest {
  readonly method: string;
  readonly params: Readonly<Record<string, unknown>>;
  readonly tokenUserId?: string;
}

interface WorkspaceRow {
  readonly account: { readonly id: string };
  readonly workspace: { readonly id: string; readonly provider: string };
}

const slackControl = async <A>(path: string, body?: unknown): Promise<A> => {
  const response = await fetch(`${SLACK_CONTROL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return response.json();
};

const slackRequests = () => slackControl<readonly FakeRequest[]>("/requests");

const slackCallsSince = async (mark: number, method: string) =>
  (await slackRequests()).slice(mark).filter((call) => call.method === method);

const markSlack = async () => (await slackRequests()).length;

const members = (channel: string) =>
  slackControl<readonly string[]>(`/members?channel=${channel}`);

const settle = (page: Page) => page.waitForTimeout(SETTLE_MS);

const linkSlack = async (page: Page) => {
  await page.goto("/");
  const started = await page.evaluate(async () => {
    const response = await fetch("/api/auth/oauth2/link", {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ providerId: "slack", callbackURL: "/chat" }),
    });
    return { status: response.status, body: await response.text() };
  });
  expect(started.status, started.body).toBe(200);
  const { url }: { readonly url: string } = JSON.parse(started.body);
  const consent = await fetch(url, { redirect: "manual" });
  const callback = consent.headers.get("location");
  expect(callback, "slack consent redirect").not.toBeNull();
  await page.goto(callback ?? "");
};

const slackConnections = async (page: Page) => {
  const response = await page.request.get("/v1/chat/workspaces");
  const rows: readonly WorkspaceRow[] = response.ok()
    ? await response.json()
    : [];
  return rows.filter((row) => row.workspace.provider === "slack");
};

const slackWorkspaceId = async (page: Page) => {
  let id = "";
  await expect(async () => {
    id = (await slackConnections(page))[0]?.workspace.id ?? "";
    expect(id).not.toBe("");
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  return id;
};

const disconnectSlack = async (browser: Browser) => {
  if (!existsSync(CHAT_STATE)) {
    return;
  }
  const context = await browser.newContext({ storageState: CHAT_STATE });
  const page = await context.newPage();
  await page.goto("/");
  for (const row of await slackConnections(page)) {
    await page.evaluate(async (accountId) => {
      await fetch(`/v1/chat/accounts/${accountId}`, {
        method: "DELETE",
        credentials: "include",
      });
    }, row.account.id);
  }
  await expect.poll(async () => (await slackConnections(page)).length).toBe(0);
  await context.close();
};

let workspaceId = "";

const openSlackChannel = async (page: Page, name: string) => {
  await expect(async () => {
    await page.goto(`/chat?workspace=${workspaceId}`);
    await expect(sidebarLink(page, name)).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await sidebarLink(page, name).click();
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
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("e with nothing under the pointer reacts to nothing in Slack", async ({
  page,
}) => {
  await openSlackChannel(page, "general");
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
  await openSlackChannel(page, "general");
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
  await openSlackChannel(page, "general");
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
  await openSlackChannel(page, "general");
  const box = generalComposer(page);
  await clearComposer(page);
  await box.pressSequentially("@ch");
  await expect(box).toContainText("@ch");
  const list = page.getByRole("listbox");
  const broadcastOption = list
    .getByRole("option")
    .filter({ hasText: BROADCAST_OPTION });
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
  await openSlackChannel(page, "general");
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

  await openSlackChannel(page, "general");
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
