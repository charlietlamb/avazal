import { expect, type Page, test } from "@playwright/test";
import {
  CHAT_STATE,
  composer,
  prepareChat,
  sidebarLink,
  threadPane,
} from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackWorkspaceId,
} from "../slack";

const CHANNEL_NOT_JOINED = "C0NOTJOINED";
const OPEN_ATTEMPT_MS = 10_000;
const SHOWS_WITHIN_MS = 5000;
const STATUS = "[data-design=agent-status]";
const WORKING = "Reading the thread";

let workspaceId = "";

const statusSeen = (page: Page, body: Record<string, unknown>) =>
  page.evaluate(
    async (payload) =>
      (
        await fetch("/v1/realtime/slack-agent-status", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...payload, eventAt: Date.now() }),
        })
      ).status,
    {
      workspaceId,
      channelId: SLACK.general,
      memberId: SLACK.bob,
      loadingMessages: [WORKING],
      status: "is thinking...",
      session: false,
      ...body,
    }
  );

const openGeneral = async (page: Page) => {
  await expect(async () => {
    await page.goto(`/chat?workspace=${workspaceId}`);
    await expect(sidebarLink(page, "general")).toBeVisible({
      timeout: OPEN_ATTEMPT_MS,
    });
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  await sidebarLink(page, "general").click();
  await expect(page.locator("[data-skeleton]")).toHaveCount(0);
};

const sendRoot = async (page: Page, text: string) => {
  const box = composer(page, "Message #general");
  await box.pressSequentially(text);
  await box.press("Enter");
  await expect(page.getByText(text)).toBeVisible();
  const conversation = new URL(page.url()).searchParams.get("conversation");
  let rootId = "";
  await expect(async () => {
    const listed = await page.evaluate(
      async (id) =>
        (await fetch(`/v1/chat/conversations/${id}/messages`)).json(),
      conversation
    );
    const found = (
      listed as {
        readonly messages: readonly {
          readonly id: string;
          readonly content: unknown;
        }[];
      }
    ).messages.find((message) =>
      JSON.stringify(message.content).includes(text)
    );
    expect(found).toBeDefined();
    rootId = found?.id ?? "";
  }).toPass({ timeout: SYNC_TIMEOUT_MS });
  return rootId;
};

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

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
  const imported = await page.evaluate(
    async (id) =>
      (
        await fetch(`/v1/chat/workspaces/${id}/import`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ mode: "all" }),
        })
      ).status,
    workspaceId
  );
  expect(imported).toBe(204);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("an agent's status shows in the root's reply bar and goes when it clears, without moving the composer", async ({
  page,
}) => {
  await openGeneral(page);
  const threadRootId = await sendRoot(page, `Agent status root ${Date.now()}`);
  const box = composer(page, "Message #general");
  const before = (await box.boundingBox())?.y;

  expect(await statusSeen(page, { threadRootId })).toBe(204);
  await expect(page.locator(STATUS)).toContainText(WORKING, {
    timeout: SHOWS_WITHIN_MS,
  });
  expect((await box.boundingBox())?.y).toBe(before);

  expect(await statusSeen(page, { threadRootId, status: "" })).toBe(204);
  await expect(page.locator(STATUS)).toHaveCount(0, {
    timeout: SHOWS_WITHIN_MS,
  });
  expect((await box.boundingBox())?.y).toBe(before);
});

test("a channel you are not in is refused", async ({ page }) => {
  await openGeneral(page);
  expect(
    await statusSeen(page, {
      channelId: CHANNEL_NOT_JOINED,
      threadRootId: "1700000000.000100",
    })
  ).toBe(404);
});

test("the reply bar opens the thread, and a reply takes the status's place in the same bar", async ({
  page,
}) => {
  await openGeneral(page);
  const rootText = `Agent reply root ${Date.now()}`;
  const threadRootId = await sendRoot(page, rootText);
  expect(await statusSeen(page, { threadRootId })).toBe(204);
  const bar = page
    .locator("[data-message]")
    .filter({ hasText: rootText })
    .locator("a", { has: page.getByText("View thread") });
  await expect(bar.locator(STATUS)).toContainText(WORKING, {
    timeout: SHOWS_WITHIN_MS,
  });
  const working = await bar.boundingBox();
  await bar.click();

  const pane = threadPane(page);
  await expect(pane.locator(STATUS)).toContainText(WORKING);
  const reply = composer(page, "Reply…");
  await reply.pressSequentially("Done");
  await reply.press("Enter");
  await expect(pane.getByText("Done")).toBeVisible();
  await expect(page.locator(STATUS)).toHaveCount(0, {
    timeout: SYNC_TIMEOUT_MS,
  });
  await expect(bar).toContainText("1 reply");
  const replied = await bar.boundingBox();
  expect(replied?.y).toBe(working?.y);
  expect(replied?.height).toBe(working?.height);
});
