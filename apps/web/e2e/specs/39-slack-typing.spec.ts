import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, composer, prepareChat, sidebarLink } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackWorkspaceId,
} from "../slack";

const CHANNEL_NOT_JOINED = "C0NOTJOINED";
const BOB_TYPING = /^Bob.* is typing…$/;
const ANYONE_TYPING = /is typing…$/;
const SHOWS_WITHIN_MS = 5000;
const OPEN_ATTEMPT_MS = 10_000;
const QUIET_MS = 1500;
const FADES_WITHIN_MS = 8000;

let workspaceId = "";

const typingSeen = (page: Page, body: Record<string, string>) =>
  page.evaluate(
    async (payload) =>
      (
        await fetch("/v1/realtime/slack-typing", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).status,
    { workspaceId, ...body }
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
  return composer(page, "Message #general");
};

const top = async (page: Page, name: string) =>
  (await composer(page, name).boundingBox())?.y ?? -1;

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

test("someone typing in Slack shows under the composer without moving it, then fades out", async ({
  page,
}) => {
  await openGeneral(page);
  const before = await top(page, "Message #general");

  expect(
    await typingSeen(page, { channelId: SLACK.general, memberId: SLACK.bob })
  ).toBe(204);
  await expect(page.getByText(BOB_TYPING)).toBeVisible({
    timeout: SHOWS_WITHIN_MS,
  });
  expect(await top(page, "Message #general")).toBe(before);

  await expect(page.getByText(ANYONE_TYPING)).toHaveCount(0, {
    timeout: FADES_WITHIN_MS,
  });
  expect(await top(page, "Message #general")).toBe(before);
});

test("typing in a channel you are not in, in a thread, or your own echoed back, never shows in the channel", async ({
  page,
}) => {
  await openGeneral(page);
  const typing = page.getByText(ANYONE_TYPING);
  expect(
    await typingSeen(page, {
      channelId: CHANNEL_NOT_JOINED,
      memberId: SLACK.bob,
    })
  ).toBe(404);
  expect(
    await typingSeen(page, {
      channelId: SLACK.general,
      threadRootId: "1700000000.000100",
      memberId: SLACK.bob,
    })
  ).toBe(204);
  expect(
    await typingSeen(page, { channelId: SLACK.general, memberId: SLACK.alice })
  ).toBe(204);
  await page.waitForTimeout(QUIET_MS);
  await expect(typing).toHaveCount(0);

  expect(
    await typingSeen(page, { channelId: SLACK.general, memberId: SLACK.bob })
  ).toBe(204);
  await expect(page.getByText(BOB_TYPING)).toBeVisible({
    timeout: SHOWS_WITHIN_MS,
  });
});
