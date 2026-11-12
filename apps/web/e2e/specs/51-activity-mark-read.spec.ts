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

test("the mark all read icon clears the list", async ({ page }) => {
  await openChat(page);
  await expect(page.getByText("You're all caught up")).toHaveCount(0);
  await markAllRead(page).click();
  await expect(page.getByText("You're all caught up")).toBeVisible();
});
