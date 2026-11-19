import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, composer, prepareChat } from "../chat";

const CONVERSATION_URL = /\/chat\?.*conversation=chcv_/;
const ACTIVITY_URL = /\/chat$/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const chooseHome = async (page: Page, search: string, shown: string) => {
  await page.goto("/settings/slack");
  const trigger = page.getByRole("button", { name: "Open Slack to" });
  await expect(trigger).toBeEnabled();
  await trigger.click();
  await page.getByRole("textbox", { name: "Find a channel" }).fill(search);
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText(shown);
};

const goToSlack = async (page: Page, landing: RegExp) => {
  await page.goto("/settings/keyboard");
  await expect(
    page.getByRole("heading", { level: 1, name: "Keyboard shortcuts" })
  ).toBeVisible();
  await expect(async () => {
    await page.keyboard.press("g");
    await page.keyboard.press("s");
    await expect(page).toHaveURL(landing, { timeout: 1000 });
  }).toPass();
};

test("g s opens the channel chosen in settings, or Notifications by default", async ({
  page,
}) => {
  await chooseHome(page, "desi", "#design");
  await goToSlack(page, CONVERSATION_URL);
  await expect(composer(page, "Message #design")).toBeVisible();

  await chooseHome(page, "Notifications", "Notifications");
  await goToSlack(page, ACTIVITY_URL);
});
