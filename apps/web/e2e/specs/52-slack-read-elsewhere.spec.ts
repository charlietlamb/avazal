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

const GENERAL = /^general\b/;
const GENERAL_UNREAD = /^general \d+/;
const GENERAL_READ = /^general( (Command|Control) J)?$/;
const OPEN_ATTEMPT_MS = 10_000;

let workspaceId = "";

const generalRow = (page: Page, name: RegExp) =>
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

for (const colorScheme of ["light", "dark"] as const) {
  test(`reading a channel in Slack clears its unread in the sidebar live (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await expect(async () => {
      await page.goto(`/chat?workspace=${workspaceId}&tab=all`);
      await expect(
        chatSidebar(page).getByRole("link", { name: GENERAL })
      ).toBeVisible({ timeout: OPEN_ATTEMPT_MS });
    }).toPass({ timeout: SYNC_TIMEOUT_MS });

    const { ts } = await slackControl<{ readonly ts: string }>("/post", {
      channel: SLACK.general,
      user: SLACK.bob,
      text: `read me on my phone (${colorScheme})`,
    });
    await expect(generalRow(page, GENERAL_UNREAD)).toBeVisible({
      timeout: SYNC_TIMEOUT_MS,
    });
    await chatSidebar(page).screenshot({
      path: test.info().outputPath(`sidebar-unread-${colorScheme}.png`),
    });

    const mark = await slackControl("/mark", {
      channel: SLACK.general,
      user: SLACK.alice,
      ts,
    });
    expect(await relay(page, mark)).toBe(204);
    await expect(generalRow(page, GENERAL_READ)).toBeVisible();
    await expect(generalRow(page, GENERAL_UNREAD)).toHaveCount(0);
    await chatSidebar(page).screenshot({
      path: test.info().outputPath(`sidebar-read-${colorScheme}.png`),
    });
  });
}
