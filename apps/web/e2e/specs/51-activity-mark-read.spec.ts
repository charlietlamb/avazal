import { expect, type Locator, type Page, test } from "@playwright/test";
import { CHAT_STATE, openChat, openNotifications, prepareChat } from "../chat";
import { FULL_MOTION } from "../motion";
import { stackQuery } from "../support";

test.use({ storageState: CHAT_STATE });

test.beforeEach(async ({ browser }) => {
  await prepareChat(browser);
});

const UNREAD_COUNT = / \d+$/;
const DANIEL_DM = /Daniel Ortiz/;
const READ_ALL = "**/v1/realtime/read-all";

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

const filter = (page: Page, current: string) =>
  page.getByRole("button", { name: `Show ${current}`, exact: true });

for (const action of ["button", "shortcut"] as const) {
  test(`mark all read with the ${action} clears hidden channels and threads`, async ({
    page,
  }) => {
    await openNotifications(page);
    const counted = activity(page).getByRole("link", { name: UNREAD_COUNT });
    const threads = activity(page).getByRole("list", { name: "Threads" });
    await expect(threads.getByRole("link").first()).toBeVisible();
    await expect(
      activity(page)
        .locator('section[data-group="channels"]')
        .getByRole("link", { name: UNREAD_COUNT })
        .first()
    ).toBeVisible();
    await filter(page, "unread").click();
    await page.getByRole("menuitem", { name: "Direct messages" }).click();
    await expect(filter(page, "direct messages")).toBeVisible();
    await expect(threads).toHaveCount(0);
    const written = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/v1/realtime/read-all"
    );
    if (action === "button") {
      await markAllRead(page).click();
    } else {
      await page.keyboard.press("Shift+E");
    }
    expect((await written).ok()).toBe(true);
    await filter(page, "direct messages").click();
    await page.getByRole("menuitem", { name: "Unread" }).click();
    await expect(counted).toHaveCount(0);
    await expect(threads.locator("a:not([data-active])")).toHaveCount(0);
  });
}

const seedUnreadDm = (muted = false) =>
  stackQuery(`UPDATE chat_memberships AS membership
    SET last_read_at = '2000-01-01', last_read_message_id = NULL, muted = ${muted}
    FROM chat_conversations AS conversation
    WHERE membership.conversation_id = conversation.id
      AND conversation.external_id = 'D0DANIEL'`);

const openDirectMessagesWithMaya = async (page: Page) => {
  const [maya] = await stackQuery<{ id: string }>(
    "SELECT id FROM chat_conversations WHERE external_id = 'D0MAYA'"
  );
  if (!maya) {
    throw new Error("Missing Maya's fixture conversation");
  }
  await openChat(page, `/w/chat?tab=dms&open=${maya.id}`);
  await expect(filter(page, "direct messages")).toBeVisible();
  const dm = activity(page)
    .getByRole("link", { name: DANIEL_DM })
    .and(page.locator("a:not([data-active])"));
  await expect(dm).toHaveAccessibleName(UNREAD_COUNT);
  return dm;
};

for (const action of ["button", "shortcut"] as const) {
  test(`mark all read with the ${action} falls back to loaded items in the current filter on an older API`, async ({
    page,
  }) => {
    await seedUnreadDm(true);
    await openNotifications(page);
    const threads = activity(page).getByRole("list", { name: "Threads" });
    const channel = unopened(
      activity(page).locator('section[data-group="channels"]'),
      page
    ).first();
    await expect(threads.getByRole("link").first()).toBeVisible();
    await expect(channel).toBeVisible();
    const channelHref = await channel.getAttribute("href");
    const dm = await openDirectMessagesWithMaya(page);
    await page.route(READ_ALL, async (route) => {
      const url = new URL(route.request().url());
      url.pathname = "/v1/realtime/missing-read-all";
      const missing = await route.fetch({ url: url.href });
      expect(missing.status()).toBe(404);
      expect(await missing.text()).toBe("");
      await route.fulfill({ response: missing });
    });

    if (action === "button") {
      await markAllRead(page).click();
    } else {
      await markAllRead(page).focus();
      await page.keyboard.press("Shift+E");
    }
    await expect(
      page.getByText("Marking only loaded items in this filter as read")
    ).toBeVisible();
    await expect(dm).not.toHaveAccessibleName(UNREAD_COUNT);
    await page.screenshot({
      path: test.info().outputPath("loaded-filter-fallback.png"),
    });
    await filter(page, "direct messages").click();
    await page.getByRole("menuitem", { name: "Unread" }).click();
    await expect(
      activity(page).locator(`a[href="${channelHref}"]`)
    ).toHaveAccessibleName(UNREAD_COUNT);
    await expect(threads.locator("a:not([data-active])").first()).toBeVisible();
  });
}

for (const failure of [
  "partial",
  "unauthorized",
  "network",
  "workspace-invalid",
] as const) {
  test(`mark all read does not fall back on a ${failure} failure`, async ({
    page,
  }) => {
    await seedUnreadDm();
    const dm = await openDirectMessagesWithMaya(page);
    await page.route(READ_ALL, async (route) => {
      switch (failure) {
        case "partial":
          return route.fulfill({
            json: { conversationsFailed: true, threads: [] },
          });
        case "unauthorized":
          return route.fulfill({ status: 401 });
        case "network":
          return route.abort("failed");
        case "workspace-invalid": {
          const missing = await route.fetch({
            postData: { workspaceId: "chws_missing" },
          });
          expect(missing.status()).toBe(404);
          expect(await missing.json()).toEqual({
            _tag: "ReadAllWorkspaceNotFound",
          });
          return route.fulfill({ response: missing });
        }
        default:
          return failure satisfies never;
      }
    });
    const singleReads: unknown[] = [];
    await page.route("**/v1/realtime/read", (route) => {
      singleReads.push(route.request().postDataJSON());
      return route.continue();
    });
    await markAllRead(page).click();
    await expect(
      page.getByText(
        failure === "partial"
          ? "Some conversations are still unread"
          : "Couldn’t mark all as read"
      )
    ).toBeVisible();
    await expect(dm).toHaveAccessibleName(UNREAD_COUNT);
    expect(singleReads).toEqual([]);
  });
}
