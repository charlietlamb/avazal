import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, chatSidebar, prepareChat } from "../chat";

const MESSAGE_CHANNEL = /^Message #/;
const NOTIFICATIONS = /^Notifications/;

test.use({ storageState: CHAT_STATE });
test.beforeEach(async ({ browser, page }) => {
  await prepareChat(browser);
  await page.route("**/v1/realtime/read", (route) => route.abort());
});

const conversationOf = (page: Page) =>
  new URL(page.url()).searchParams.get("conversation");

const saveHomeChannel = (page: Page, homeChannel: string) =>
  page.route("**/v1/chat/preferences", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), homeChannel },
    });
  });

test("launching chat opens the first channel instead of Notifications", async ({
  page,
}) => {
  await page.goto("/w/chat");
  await expect.poll(() => conversationOf(page)).not.toBeNull();
  await expect(
    page.getByRole("textbox", { name: MESSAGE_CHANNEL })
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("launch-first.png") });
});

test("launching chat opens the channel chosen in Open Slack to", async ({
  page,
}) => {
  await saveHomeChannel(page, "#design");
  await page.goto("/w/chat");
  await expect(
    page.getByRole("textbox", { name: "Message #design", exact: true })
  ).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("launch-design.png") });
});

test("the Notifications tile still opens Notifications", async ({ page }) => {
  await page.goto("/w/chat");
  await expect(chatSidebar(page)).toBeVisible();
  await expect.poll(() => conversationOf(page)).not.toBeNull();
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: NOTIFICATIONS })
    .click();
  await expect.poll(() => conversationOf(page)).toBeNull();
  await expect(page).toHaveURL((url) => url.pathname === "/w/chat");
  await page.screenshot({ path: test.info().outputPath("notifications.png") });
});
