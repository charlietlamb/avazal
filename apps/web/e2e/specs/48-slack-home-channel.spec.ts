import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, composer, prepareChat } from "../chat";

const CONVERSATION_URL = /\/w\/chat\?.*conversation=chcv_/;
const NOTIFICATIONS_URL = /\/w\/chat$/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const chooseHome = async (page: Page, search: string, shown: string) => {
  await page.goto("/w/settings/slack");
  const trigger = page.getByRole("button", { name: "Open Slack to" });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await page.getByRole("textbox", { name: "Find a channel" }).fill(search);
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText(shown);
};

const go = async (page: Page, key: string, landing: RegExp) => {
  await page.goto("/w/settings/keyboard");
  await expect(
    page.getByRole("heading", { level: 1, name: "Keyboard shortcuts" })
  ).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("g");
    await page.keyboard.press(key);
    await expect(page).toHaveURL(landing, { timeout: 1000 });
  }).toPass();
};

test("g s opens the channel chosen in settings, or the first channel; g n opens Notifications", async ({
  page,
}) => {
  await chooseHome(page, "desi", "#design");
  await go(page, "s", CONVERSATION_URL);
  await expect(composer(page, "Message #design")).toBeVisible();

  await chooseHome(page, "First", "First channel");
  await go(page, "s", CONVERSATION_URL);
  await go(page, "n", NOTIFICATIONS_URL);
});
