import { expect, test } from "@playwright/test";

const CALENDAR = /\/w\/calendar/;
const TABS = ["drafts", "scheduled", "calendar"];

test.beforeEach(async ({ page }) => {
  await page.goto("/w");
  await page.evaluate((ids) => {
    localStorage.setItem(
      "avazal:tabs:v1",
      JSON.stringify(ids.map((id) => ({ id, kind: "section" })))
    );
  }, TABS);
  await page.goto("/w/calendar");
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-desktop", "")
  );
});

test("desktop tabs keep the path from the label to close outside the window drag region", async ({
  page,
}) => {
  const tab = page.locator('[data-tab-id="drafts"]');
  await expect(tab).toBeVisible();
  await expect(tab).toHaveCSS("-webkit-app-region", "no-drag");
  await tab.getByRole("link").hover();
  const close = tab.getByRole("button", { name: "Close Drafts", exact: true });
  await expect(close).toBeVisible();
  await close.click();
  await expect(tab).toHaveCount(0);
  await expect(page).toHaveURL(CALENDAR);
  await page.reload();
  await expect(tab).toHaveCount(0);
});

test("closing adjacent inactive tabs and the last active tab opens a new tab", async ({
  page,
}) => {
  for (const id of ["drafts", "scheduled", "calendar"]) {
    const tab = page.locator(`[data-tab-id="${id}"]`);
    await tab.hover();
    await tab.locator("[data-tab-close]").click();
    await expect(tab).toHaveCount(0);
  }
  await expect(page.locator("[data-tab-id]")).toHaveCount(1);
  await expect(
    page.locator('[data-tab-id^="blank:"] [aria-current="page"]')
  ).toBeVisible();
  await expect(page.locator('[data-design="new-tab"]')).toBeVisible();
});
