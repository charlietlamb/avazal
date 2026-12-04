import type { SidebarPage } from "@avazal/schema/chat/api/read";
import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";
import {
  disconnectSlack,
  linkSlack,
  SLACK,
  SLACK_CONTROL,
  SYNC_TIMEOUT_MS,
  slackControl,
  slackWorkspaceId,
} from "../slack";

const CHANNEL = "C0READPARITY";
const CHANNEL_NAME = "read-parity";
const UNREAD_ROW = /^read-parity 1\b/;
const READ_ROW = /^read-parity( (Command|Control) J)?$/;
const OPEN_ATTEMPT_MS = 10_000;

let workspaceId = "";

const channelRow = (page: Page, name: RegExp) =>
  chatSidebar(page).getByRole("link", { name });

const relay = (page: Page, event: unknown) =>
  page.evaluate(
    async (payload) =>
      (
        await fetch("/v1/realtime/slack-read-marked", {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      ).status,
    { workspaceId, event }
  );

const waitForImportedUnread = (page: Page) =>
  expect
    .poll(
      async () => {
        const response = await page.request.get(
          `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
        );
        if (!response.ok()) {
          return 0;
        }
        const sidebar: SidebarPage = await response.json();
        return (
          sidebar.rows.find(
            ({ conversation }) => conversation.externalId === CHANNEL
          )?.unread ?? 0
        );
      },
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBeGreaterThan(0);

test.use({ storageState: CHAT_STATE });
test.describe.configure({ mode: "serial", timeout: 180_000 });

test.beforeAll(async ({ browser }) => {
  test.skip(
    SLACK_CONTROL === undefined,
    "needs the Slack fake: run with E2E_SLACK_PORT set"
  );
  await disconnectSlack(browser);
  await prepareChat(browser);
  await slackControl("/conversation", {
    id: CHANNEL,
    kind: "private_channel",
    name: CHANNEL_NAME,
    members: [SLACK.alice, SLACK.bob],
  });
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

for (const colorScheme of ["light", "dark"] as const) {
  test(`reading a channel in Slack clears its unread in the sidebar live (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    const delayStream = colorScheme === "dark";
    const stream = Promise.withResolvers<void>();
    if (delayStream) {
      await page.route("**/v1/chat/events", async (route) => {
        await stream.promise;
        await route.continue();
      });
    }
    let ts: string;
    try {
      await expect(async () => {
        await page.goto(`/w/chat?workspace=${workspaceId}&tab=all`);
        await expect(channelRow(page, READ_ROW)).toBeVisible({
          timeout: OPEN_ATTEMPT_MS,
        });
      }).toPass({ timeout: SYNC_TIMEOUT_MS });
      const posted = await slackControl<{ readonly ts: string }>("/post", {
        channel: CHANNEL,
        user: SLACK.bob,
        text: `read me on my phone (${colorScheme})`,
      });
      if (delayStream) {
        await waitForImportedUnread(page);
        await expect(channelRow(page, READ_ROW)).toBeVisible();
      }
      ts = posted.ts;
    } finally {
      stream.resolve();
    }
    await expect(channelRow(page, UNREAD_ROW)).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await chatSidebar(page).screenshot({
      path: test.info().outputPath(`sidebar-unread-${colorScheme}.png`),
    });

    const mark = await slackControl("/mark", {
      channel: CHANNEL,
      user: SLACK.alice,
      ts,
    });
    expect(await relay(page, mark)).toBe(204);
    await expect(channelRow(page, READ_ROW)).toBeVisible();
    await expect(channelRow(page, UNREAD_ROW)).toHaveCount(0);
    await chatSidebar(page).screenshot({
      path: test.info().outputPath(`sidebar-read-${colorScheme}.png`),
    });
  });
}
