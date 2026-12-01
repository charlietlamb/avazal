import { expect, type Page, test } from "@playwright/test";
import { openTab, unreadDots } from "../support";

const rows = (page: Page) => page.locator("[data-thread]");
const row = (page: Page, id: string) => page.locator(`[data-thread="${id}"]`);

const unreadIds = (page: Page) =>
  rows(page).evaluateAll((elements) =>
    elements
      .filter((element) => element.hasAttribute("data-unread"))
      .map((element) => element.getAttribute("data-thread") ?? "")
  );

test("Enter marks the thread read at once", async ({ page }) => {
  await openTab(page, "needs_reply");
  const [target] = await unreadIds(page);
  expect(target).toBeDefined();
  await row(page, target ?? "").focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`thread=${target}`));
  await page.keyboard.press("Escape");
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(0);
});

test("Shift+U brings the unread mark back and it stays", async ({ page }) => {
  await openTab(page, "needs_reply");
  const target = await rows(page).first().getAttribute("data-thread");
  await rows(page).first().click();
  await expect(page).toHaveURL(new RegExp(`thread=${target}`));
  await page.keyboard.press("Shift+U");
  await page.waitForTimeout(1500);
  await page.keyboard.press("Escape");
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(1);
});

test("a j/k skim leaves threads unread and a one second stop marks read", async ({
  page,
}) => {
  await openTab(page, "other");
  const [start, skimmed, landed] = await rows(page).evaluateAll((elements) =>
    elements
      .slice(0, 3)
      .map((element) => element.getAttribute("data-thread") ?? "")
  );
  for (const id of [skimmed ?? "", landed ?? ""]) {
    await row(page, id).click();
    await expect(page).toHaveURL(new RegExp(`thread=${id}`));
    await page.keyboard.press("Shift+U");
    await page.keyboard.press("Escape");
    await expect(unreadDots(row(page, id))).toHaveCount(1);
  }
  await row(page, start ?? "").click();
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`thread=${skimmed}`));
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`thread=${landed}`));
  await page.waitForTimeout(1200);
  await page.keyboard.press("Escape");
  await expect(unreadDots(row(page, landed ?? ""))).toHaveCount(0);
  await expect(unreadDots(row(page, skimmed ?? ""))).toHaveCount(1);
});

const DIGITS = /\d+/;

const inboxCount = async (page: Page) =>
  Number(
    (await page.locator('[data-design="nav-inbox"]').innerText()).match(
      DIGITS
    )?.[0] ?? 0
  );

test("reading an unread thread stays read and leaves the needs-reply count alone", async ({
  page,
}) => {
  await openTab(page, "needs_reply");
  const [target] = await unreadIds(page);
  expect(target).toBeDefined();
  await expect.poll(() => inboxCount(page)).toBeGreaterThan(0);
  const before = await inboxCount(page);
  await row(page, target ?? "").click();
  await expect(page).toHaveURL(new RegExp(`thread=${target}`));
  await page.waitForTimeout(1200);
  await page.keyboard.press("Escape");
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(0);
  await page.reload();
  await expect(row(page, target ?? "")).toBeVisible();
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(0);
  await expect.poll(() => inboxCount(page)).toBe(before);
});
