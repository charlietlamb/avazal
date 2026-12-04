import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, openChat, prepareChat } from "../chat";

test.use({ storageState: CHAT_STATE });

test.beforeEach(async ({ browser }) => {
  await prepareChat(browser);
});

const NOTIFICATIONS = /^Notifications/;
const CHAT_URL = /\/w\/chat/;
const MAIL_TABS = [
  { id: "home:mail", kind: "home" },
  { id: "drafts", kind: "section" },
  { id: "scheduled", kind: "section" },
];
const MAIL_IDS = MAIL_TABS.map((tab) => tab.id);

const tabIds = (page: Page) =>
  page
    .locator("[data-tab-id]")
    .evaluateAll((tabs) => tabs.map((tab) => tab.getAttribute("data-tab-id")));

const openChatWithMailTabs = async (page: Page, gmail: boolean) => {
  await page.route("**/v1/features", (route) =>
    route.fulfill({
      json: { gmail, calendar: true, assistant: false, triggers: false },
    })
  );
  await page.goto("/w/chat");
  await page.evaluate(
    (tabs) => localStorage.setItem("avazal:tabs:v1", JSON.stringify(tabs)),
    MAIL_TABS
  );
  await openChat(page);
};

test("tabs for a switched-off app leave the bar so the rest stay usable", async ({
  page,
}) => {
  await openChatWithMailTabs(page, false);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: NOTIFICATIONS })
    .click();

  const notifications = page.locator('[data-tab-id="home:chat"]');
  await expect(notifications).toBeVisible();
  await expect
    .poll(async () =>
      (await tabIds(page)).filter((id) => MAIL_IDS.includes(id ?? ""))
    )
    .toEqual([]);
  await page.screenshot({ path: test.info().outputPath("tabs.png") });

  await notifications.locator("[data-tab-close]").click();
  await expect(notifications).toHaveCount(0);
  await expect(page.locator('[data-tab-id] [aria-current="page"]')).toHaveCount(
    1
  );
  await expect(page).toHaveURL(CHAT_URL);
  await page.screenshot({ path: test.info().outputPath("closed.png") });
});

test("app tabs stay while their app is on", async ({ page }) => {
  await openChatWithMailTabs(page, true);
  await expect
    .poll(() => tabIds(page))
    .toEqual(expect.arrayContaining(MAIL_IDS));
});
