import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, composer, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  openGeneral,
  SLACK,
  SLACK_CONTROL,
  slackWorkspaceId,
} from "../slack";

const CHANNEL_NOT_JOINED = "C0NOTJOINED";
const BOB_TYPING = /^Bob is typing$/;
const STATUS = "[data-typing-line] [aria-live]";
const HEADER = "[data-typing-line] > div";
const SHOWS_WITHIN_MS = 5000;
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

test("someone typing in Slack shows above the composer without moving it, then fades out", async ({
  page,
}) => {
  await openGeneral(page, workspaceId);
  const before = await top(page, "Message #general");

  expect(
    await typingSeen(page, { channelId: SLACK.general, memberId: SLACK.bob })
  ).toBe(204);
  await expect(page.locator(STATUS)).toHaveText(BOB_TYPING, {
    timeout: SHOWS_WITHIN_MS,
  });
  await expect(page.locator(HEADER)).toHaveCSS("opacity", "1");
  expect(await top(page, "Message #general")).toBe(before);

  await expect(page.locator(STATUS)).toBeEmpty({
    timeout: FADES_WITHIN_MS,
  });
  await expect(page.locator(HEADER)).toHaveCSS("opacity", "0");
  expect(await top(page, "Message #general")).toBe(before);
});

test("typing in a channel you are not in, in a thread, or your own echoed back, never shows in the channel", async ({
  page,
}) => {
  await openGeneral(page, workspaceId);
  const typing = page.locator(STATUS);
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
  await expect(typing).toBeEmpty();

  expect(
    await typingSeen(page, { channelId: SLACK.general, memberId: SLACK.bob })
  ).toBe(204);
  await expect(page.locator(STATUS)).toHaveText(BOB_TYPING, {
    timeout: SHOWS_WITHIN_MS,
  });
});
