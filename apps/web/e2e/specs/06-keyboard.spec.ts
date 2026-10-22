import { expect, test } from "@playwright/test";
import { openTab } from "../support";

const ANY_THREAD = /thread=/;

const rows = (page: import("@playwright/test").Page) =>
  page.locator("[data-thread]");

test("j and k move the list cursor without opening a thread", async ({
  page,
}) => {
  await openTab(page, "other");
  await page.keyboard.press("j");
  await expect(rows(page).nth(0)).toHaveAttribute("data-focused", "true");
  await page.keyboard.press("j");
  await expect(rows(page).nth(1)).toHaveAttribute("data-focused", "true");
  await page.keyboard.press("k");
  await expect(rows(page).nth(0)).toHaveAttribute("data-focused", "true");
  await expect(page).not.toHaveURL(ANY_THREAD);
});

test("Enter opens the focused thread and j/k then walk open threads", async ({
  page,
}) => {
  await openTab(page, "other");
  const [first, second] = await rows(page).evaluateAll((elements) =>
    elements.slice(0, 2).map((element) => element.getAttribute("data-thread"))
  );
  await page.keyboard.press("j");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`thread=${first}`));
  await expect(page.locator("article h1")).toBeVisible();
  await page.keyboard.press("j");
  await expect(page).toHaveURL(new RegExp(`thread=${second}`));
  await page.keyboard.press("k");
  await expect(page).toHaveURL(new RegExp(`thread=${first}`));
});

test("e archives the open thread and it leaves the list", async ({ page }) => {
  await openTab(page, "updates");
  const target = rows(page).filter({ hasText: "Deployment ready for avazal" });
  await target.click();
  await expect(page.locator("article h1")).toContainText(
    "Deployment ready for avazal"
  );
  await page.keyboard.press("e");
  await expect(
    page
      .locator("article h1")
      .filter({ hasText: "Deployment ready for avazal" })
  ).toHaveCount(0);
  await openTab(page, "updates");
  await expect(
    rows(page).filter({ hasText: "Deployment ready for avazal" })
  ).toHaveCount(0);
});
