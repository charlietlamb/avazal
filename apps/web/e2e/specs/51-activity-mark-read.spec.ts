import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, openChat, prepareChat } from "../chat";

test.use({ storageState: CHAT_STATE });

test.beforeAll(async ({ browser }) => {
  await prepareChat(browser);
});

const markRead = (page: Page) =>
  page.getByRole("button", { exact: true, name: "Mark read" });
const markAllRead = (page: Page) =>
  page.getByRole("button", { exact: true, name: "Mark all read" });

const expectTooltip = async (page: Page, label: string, key: string) => {
  const tooltip = page.locator("[data-open]").filter({ hasText: label }).last();
  await expect(tooltip).toContainText(label);
  await expect(tooltip.locator("kbd")).toHaveText(key);
};

for (const colorScheme of ["light", "dark"] as const) {
  test(`mark read controls are icons with shortcut tooltips (${colorScheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme });
    await openChat(page);
    await expect(markAllRead(page)).toBeVisible();
    await expect(page.getByText("Mark all read", { exact: true })).toHaveCount(
      0
    );

    await markAllRead(page).hover();
    await expectTooltip(page, "Mark all read", "⇧E");
    await page.screenshot({
      path: test.info().outputPath(`mark-all-read-${colorScheme}.png`),
    });

    await markRead(page).hover();
    await expectTooltip(page, "Mark read", "E");
    await page.screenshot({
      path: test.info().outputPath(`mark-read-${colorScheme}.png`),
    });
  });
}

const openNotifications = async (page: Page, tab?: string) => {
  await openChat(page);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: /^Notifications/ })
    .click();
  if (tab !== undefined) {
    await page
      .getByRole("navigation", { name: "Notifications" })
      .getByRole("link", { name: new RegExp(`^${tab}`) })
      .click();
  }
};

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("a read row collapses out of the list", async ({ page }) => {
    await openNotifications(page);
    const rows = page
      .getByRole("navigation", { name: "Notifications conversations" })
      .getByRole("link");
    await expect(rows.nth(1)).toBeVisible();
    const href = await rows.first().getAttribute("href");
    const row = page.locator(`a[href="${href}"]`);
    await rows.first().click();
    await page.keyboard.press("e");
    await expect(page.locator("[inert]").filter({ has: row })).toHaveCount(1);
    await page.screenshot({ path: test.info().outputPath("row-leaving.png") });
    await expect(row).toHaveCount(0);
    await page.screenshot({ path: test.info().outputPath("row-left.png") });
  });

  test("a followed thread opens in the one thread pane", async ({ page }) => {
    await openNotifications(page, "Threads");
    const threads = page
      .getByRole("navigation", { name: "Followed threads" })
      .getByRole("link");
    await expect(threads.first()).toBeVisible();
    await threads.first().click();
    await expect(page.getByText("Thread", { exact: true })).toHaveCount(1);
    await expect(threads.first()).toBeFocused();
    await page.screenshot({ path: test.info().outputPath("thread-pane.png") });
  });
});

test("the mark all read icon clears the list", async ({ page }) => {
  await openChat(page);
  await expect(page.getByText("You're all caught up")).toHaveCount(0);
  await markAllRead(page).click();
  await expect(page.getByText("You're all caught up")).toBeVisible();
});
