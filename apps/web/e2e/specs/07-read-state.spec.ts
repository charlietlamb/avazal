import { expect, type Page, test } from "@playwright/test";
import { openTab, sidebarCount, unreadDots } from "../support";

const rows = (page: Page) => page.locator("[data-thread]");
const row = (page: Page, id: string) => page.locator(`[data-thread="${id}"]`);

const unreadIds = (page: Page) =>
  rows(page).evaluateAll((elements) =>
    elements
      .filter((element) => element.querySelector(".bg-unread") !== null)
      .map((element) => element.getAttribute("data-thread") ?? "")
  );

test("Enter marks the thread read at once and the sidebar count drops", async ({
  page,
}) => {
  await openTab(page, "needs_reply");
  const [target] = await unreadIds(page);
  expect(target).toBeDefined();
  const before = await sidebarCount(page, "Needs reply");
  await row(page, target ?? "").focus();
  await page.keyboard.press("Enter");
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(0, {
    timeout: 400,
  });
  await expect.poll(() => sidebarCount(page, "Needs reply")).toBe(before - 1);
});

test("Shift+U brings the unread dot back and the count recovers", async ({
  page,
}) => {
  await openTab(page, "needs_reply");
  const before = await sidebarCount(page, "Needs reply");
  const target = await rows(page).first().getAttribute("data-thread");
  await rows(page).first().click();
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(0);
  const afterRead = await sidebarCount(page, "Needs reply");
  await page.keyboard.press("Shift+U");
  await expect(unreadDots(row(page, target ?? ""))).toHaveCount(1);
  await expect
    .poll(() => sidebarCount(page, "Needs reply"))
    .toBe(afterRead + 1);
  expect(afterRead + 1).toBeGreaterThanOrEqual(before);
  await page.waitForTimeout(1500);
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
    await expect(unreadDots(row(page, id))).toHaveCount(0);
    await page.keyboard.press("Shift+U");
    await expect(unreadDots(row(page, id))).toHaveCount(1);
  }
  await row(page, start ?? "").click();
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`thread=${skimmed}`));
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`thread=${landed}`));
  await expect(unreadDots(row(page, landed ?? ""))).toHaveCount(1, {
    timeout: 300,
  });
  await expect(unreadDots(row(page, landed ?? ""))).toHaveCount(0, {
    timeout: 2000,
  });
  await page.waitForTimeout(1200);
  await expect(unreadDots(row(page, skimmed ?? ""))).toHaveCount(1);
});
