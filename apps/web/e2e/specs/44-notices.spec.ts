import { expect, test } from "@playwright/test";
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

const DM = "D0ALICEBOB";
const SHOWN_WITHIN_MS = 5000;
const STREAM_OPEN_MS = 1000;

interface ShownWindow {
  __shown?: { readonly body: string; readonly title: string }[];
}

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
  const workspaceId = await slackWorkspaceId(page);
  expect(
    await page.evaluate(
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
    )
  ).toBe(204);
  await expect
    .poll(
      async () => {
        const response = await page.request.get(
          `/v1/chat/sidebar?workspaceId=${workspaceId}&scope=imported`
        );
        return response.ok() && (await response.text()).includes(DM);
      },
      { timeout: SYNC_TIMEOUT_MS }
    )
    .toBe(true);
  await context.close();
});

test.afterAll(async ({ browser }) => {
  if (SLACK_CONTROL !== undefined) {
    await disconnectSlack(browser);
  }
});

test("a Slack DM shows one browser notification while you are on Email", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const store = window as ShownWindow;
    store.__shown = [];
    class Recorded extends window.Notification {
      static override get permission(): NotificationPermission {
        return "granted";
      }
      constructor(title: string, options?: NotificationOptions) {
        super(title, options);
        store.__shown?.push({ title, body: options?.body ?? "" });
      }
    }
    Object.defineProperty(window, "Notification", { value: Recorded });
  });
  await page.goto("/");
  await expect(page.locator("[data-design=sidebar]")).toBeVisible();
  await page.waitForTimeout(STREAM_OPEN_MS);
  const text = `notice check ${Date.now()}`;
  await slackControl("/post", { channel: DM, user: SLACK.bob, text });
  const bodies = () =>
    page.evaluate(() =>
      ((window as ShownWindow).__shown ?? []).map((shown) => shown.body)
    );
  await expect.poll(bodies, { timeout: SHOWN_WITHIN_MS }).toContain(text);
  await page.waitForTimeout(STREAM_OPEN_MS);
  expect((await bodies()).filter((body) => body === text)).toHaveLength(1);
});
