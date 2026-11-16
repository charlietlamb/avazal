import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, composer, prepareChat } from "../chat";

const CONVERSATION_URL = /\/chat\?.*conversation=chcv_/;
const ACTIVITY_URL = /\/chat$/;

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const chooseHome = async (page: Page, option: string) => {
  await page.goto("/settings/appearance");
  const select = page.getByRole("combobox", { name: "Open Slack to" });
  await expect(select).toBeEnabled();
  await select.click();
  await page.getByRole("option", { name: option, exact: true }).click();
  await expect(select).toContainText(option);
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

test("g s opens the channel chosen in settings, or Activity by default", async ({
  page,
}) => {
  await chooseHome(page, "#design");
  await goToSlack(page, CONVERSATION_URL);
  await expect(composer(page, "Message #design")).toBeVisible();

  await chooseHome(page, "Activity");
  await goToSlack(page, ACTIVITY_URL);
});
