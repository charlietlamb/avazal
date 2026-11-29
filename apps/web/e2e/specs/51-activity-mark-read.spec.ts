import { expect, type Locator, type Page, test } from "@playwright/test";
import { CHAT_STATE, openNotifications, prepareChat } from "../chat";
import { FULL_MOTION } from "../motion";

test.use({ storageState: CHAT_STATE });

test.beforeEach(async ({ browser }) => {
  await prepareChat(browser);
});

const UNREAD_COUNT = / \d+$/;

const markRead = (page: Page) =>
  page.getByRole("button", { exact: true, name: "Mark read" });
const markAllRead = (page: Page) =>
  page.getByRole("button", { exact: true, name: "Mark all read" });

const expectTooltip = async (page: Page, label: string, key: string) => {
  const tooltip = page.locator("[data-open]").filter({ hasText: label }).last();
  await expect(tooltip).toContainText(label);
  await expect(tooltip.locator("kbd")).toHaveText(key);
};

const activity = (page: Page) =>
  page.getByRole("navigation", { name: "Notifications", exact: true });

const unopened = (scope: Locator, page: Page) =>
  scope
    .getByRole("link", { name: UNREAD_COUNT })
    .and(page.locator("a:not([data-active])"));

const loneGroup = async (page: Page) => {
  const groups = activity(page).locator("section[data-group]");
  await expect(groups.first()).toBeVisible();
  for (const group of await groups.all()) {
    if (
      (await group.getByRole("link").count()) === 1 &&
      (await unopened(group, page).count()) === 1
    ) {
      const kind = await group.getAttribute("data-group");
      return activity(page).locator(`section[data-group="${kind}"]`);
    }
  }
  throw new Error("No activity group holds a single unread row");
};

const expectCollapsesOut = async (
  page: Page,
  unread: Locator,
  name: string
) => {
  await expect(unread).toBeVisible();
  const href = await unread.getAttribute("href");
  const row = page.locator(`a[href="${href}"]`);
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
  await row.click();
  await page.keyboard.press("e");
  await page.waitForTimeout(80);
  await page.screenshot({
    path: test.info().outputPath(`${name}-leaving.png`),
  });
  await expect(row).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { leaving: { inert: boolean } }).leaving
    )
  ).toEqual({ inert: true });
  await page.screenshot({ path: test.info().outputPath(`${name}-left.png`) });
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
  test.use(FULL_MOTION);

  for (const colorScheme of ["light", "dark"] as const) {
    test(`a read row collapses out of the list (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openNotifications(page);
      await expectCollapsesOut(
        page,
        unopened(activity(page), page).last(),
        `row-${colorScheme}`
      );
    });

    test(`a group's only row collapses out with its group (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      await openNotifications(page);
      const group = await loneGroup(page);
      await expectCollapsesOut(
        page,
        unopened(group, page),
        `lone-row-${colorScheme}`
      );
      await expect(group).toHaveCount(0);
    });
  }

  test("a followed thread opens in the one thread pane", async ({ page }) => {
    await openNotifications(page);
    const threads = page
      .getByRole("navigation", { exact: true, name: "Notifications" })
      .getByRole("list", { name: "Threads" })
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
    .getByRole("navigation", { name: "Notifications", exact: true })
    .getByRole("link", { name: UNREAD_COUNT });
  await expect(counted.first()).toBeVisible();
  await markAllRead(page).click();
  await expect(counted).toHaveCount(0);
});
