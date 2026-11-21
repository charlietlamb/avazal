import { expect, type Page, test } from "@playwright/test";
import { CHAT_STATE, openChat, prepareChat } from "../chat";

test.use({ storageState: CHAT_STATE });

test.beforeEach(async ({ browser }) => {
  await prepareChat(browser);
});

const NOTIFICATIONS = /^Notifications/;
const UNREAD_COUNT = / \d+$/;

const markRead = (page: Page) =>
  page.getByRole("button", { exact: true, name: "Mark read" });
const markAllRead = (page: Page) =>
  page.getByRole("button", { exact: true, name: "Mark all read" });

const openNotifications = async (page: Page, tab?: string) => {
  await openChat(page);
  await page
    .getByRole("navigation", { name: "Apps" })
    .getByRole("link", { name: NOTIFICATIONS })
    .click();
  if (tab !== undefined) {
    await page
      .getByRole("navigation", { name: "Notifications" })
      .getByRole("link", { name: new RegExp(`^${tab}`) })
      .click();
  }
};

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
    await openNotifications(page);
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

test.describe("with motion", () => {
  test.use({ reducedMotion: "no-preference" });

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a read row collapses out of the list (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openNotifications(page);
      const unread = page
        .getByRole("navigation", { name: "Notifications conversations" })
        .getByRole("link", { name: UNREAD_COUNT })
        .first();
      await expect(unread).toBeVisible();
      const href = await unread.getAttribute("href");
      const row = page.locator(`a[href="${href}"]`);
      await unread.click();
      await page.evaluate((selector) => {
        const seen = { inert: false };
        Object.assign(window, { leaving: seen });
        new MutationObserver(() => {
          seen.inert ||= document.querySelector(`[inert] ${selector}`) !== null;
        }).observe(document.body, {
          attributeFilter: ["inert"],
          subtree: true,
        });
      }, `a[href="${href}"]`);
      await page.keyboard.press("e");
      await page.waitForTimeout(80);
      await page.screenshot({
        path: test.info().outputPath(`row-leaving-${colorScheme}.png`),
      });
      await expect(row).toHaveCount(0);
      expect(
        await page.evaluate(
          () => (window as unknown as { leaving: { inert: boolean } }).leaving
        )
      ).toEqual({ inert: true });
      await page.screenshot({
        path: test.info().outputPath(`row-left-${colorScheme}.png`),
      });
    });
  }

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

test("the mark all read icon clears every unread conversation", async ({
  page,
}) => {
  await openNotifications(page);
  const counted = page
    .getByRole("navigation", { name: "Notifications conversations" })
    .getByRole("link", { name: UNREAD_COUNT });
  await expect(counted.first()).toBeVisible();
  await markAllRead(page).click();
  await expect(counted).toHaveCount(0);
});
